#!/usr/bin/env node
/* Builds assets/data/text-layouts.json: the studio's text layout library (Text panel, le-studio-textlayouts.js).
   Usage: node scripts/build-text-layouts.js [--check]

   Each layout is a typographic lockup drawn in a 1000-unit-wide box. Sizes, tracking (`ls`, in em), leading (`lh`) and
   positions are in box units; the studio scales the box to the page. Colours are roles, resolved against the page and the
   brand kit when the layout is inserted: ink, muted, accent, onaccent, soft, paper (or a literal #hex).
   Layers: { t: 'text', role, text, font, weight, italic, size, ls, lh, upper, align, x, y, w, c, bg, arc, shadow, op, u, strike }
           { t: 'rect' | 'pill' | 'ellipse', x, y, w, h, fill, stroke: { c, w, dash }, r, rot, op }
   Text never wraps by design: every line break is written, and the studio shrinks a line that would not fit its box. */
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, 'assets', 'data', 'text-layouts.json');
const IDX = JSON.parse(fs.readFileSync(path.join(ROOT, 'assets', 'data', 'fonts-index.json'), 'utf8'));
const FAM = {};
IDX.families.forEach((f) => { FAM[f.family] = f; });
/* JustEdit originals (assets/data/fonts-originals.json) are registered at run time, not in the library index. */
JSON.parse(fs.readFileSync(path.join(ROOT, 'assets', 'data', 'fonts-originals.json'), 'utf8')).families.forEach((f) => {
  if (!FAM[f.family]) FAM[f.family] = { family: f.family, weights: f.weights, italic: !!f.italic, scripts: ['latin'], cjk: false };
});

const W = 1000;
const GROUPS = [
  ['popular', 'Popular', 'Most used lockups'],
  ['headlines', 'Headlines + subheads', 'Clear hierarchy for any message'],
  ['luxury', 'Luxury serif lockups', 'Maison, hotel and fine goods wordmarks'],
  ['editorial', 'Editorial / magazine', 'Covers, features and pull quotes'],
  ['swiss', 'Minimal Swiss', 'Grid, left-aligned, quiet'],
  ['bold', 'Bold display / sale', 'Loud, short, impossible to miss'],
  ['price', 'Price tags & offers', 'Prices, savings and codes'],
  ['badges', 'Badges & seals', 'Typographic stamps and rings'],
  ['quotes', 'Quotes & testimonials', 'Voices, reviews and press'],
  ['stats', 'Stats & numbers', 'Big numbers with context'],
  ['event', 'Event & date lockups', 'Dates, venues and programmes'],
  ['wedding', 'Wedding & invitation', 'Names, dates and kind words'],
  ['monogram', 'Monograms & initials', 'Initials, crests and marks'],
  ['video', 'Titles for video & thumbnails', 'Thumbnails, episodes, lower thirds'],
  ['social', 'Social captions', 'Posts, carousels and announcements'],
  ['cta', 'Calls to action', 'Buttons, links and next steps'],
  ['lists', 'Lists & steps', 'Numbered steps, agendas, checklists'],
  ['menus', 'Menus & price lists', 'Restaurants, cafés, salons, spas'],
  ['signoffs', 'Signatures & sign-offs', 'Letters, cards and notes'],
  ['seasonal', 'Holiday & seasonal', 'Festive and seasonal greetings'],
  ['multilingual', 'Multilingual', 'Devanagari, Arabic, Hebrew, Thai and more'],
  ['poster', 'Poster & ad styles', 'Soda ads, neon, Bauhaus, varsity, vaporwave and more']
];

/* ---------- Builders ---------- */
const T = (text, font, size, o) => Object.assign({ k: 't', text, font, size }, o || {});
const R = (w, h, o) => Object.assign({ k: 'r', w, h }, o || {});
const G = (h) => ({ k: 'g', h });
const ROW = (items, o) => Object.assign({ k: 'row', items }, o || {});
const caps = (text, font, size, ls, o) => T(text, font, size, Object.assign({ upper: true, ls: ls == null ? 0.2 : ls, lh: 1.3 }, o || {}));

function textLayer(it, x, y, w, align) {
  const lh = it.lh || 1.2;
  return clean({
    t: 'text', role: it.role || null, text: it.text, font: it.font, weight: it.weight || 400, italic: it.italic || undefined,
    size: it.size, ls: it.ls || undefined, lh, upper: it.upper || undefined, align, x: r1(x), y: r1(y), w: r1(w), c: it.c || 'ink',
    bg: it.bg, shadow: it.shadow, op: it.op, u: it.u || undefined, strike: it.strike || undefined, stroke: it.stroke,
    h: it.h, fill: it.fill, tfx: it.tfx, rot: it.rot
  });
}
function heightOf(it) {
  if (it.k === 't' && it.h) return it.h;
  if (it.k === 't') return it.text.split('\n').length * it.size * (it.lh || 1.2);
  if (it.k === 'r') return it.h;
  if (it.k === 'g') return it.h;
  if (it.k === 'row') return Math.max.apply(null, it.items.map((s) => (s.dy || 0) + heightOf(s)));
  return 0;
}
function place(it, y, BW, defAlign, layers) {
  const align = it.align || defAlign;
  if (it.k === 't') {
    const w = it.w || BW;
    const x = it.x != null ? it.x : align === 'center' ? (BW - w) / 2 : align === 'right' ? BW - w : 0;
    layers.push(textLayer(it, x, y + (it.dy || 0), w, align));
  } else if (it.k === 'r') {
    const x = it.x != null ? it.x : align === 'center' ? (BW - it.w) / 2 : align === 'right' ? BW - it.w : 0;
    layers.push(clean({ t: it.shape || 'rect', x: r1(x), y: r1(y + (it.dy || 0)), w: it.w, h: it.h, fill: it.fill === undefined ? (it.stroke ? undefined : (it.c || 'accent')) : it.fill,
      stroke: it.stroke, r: it.r, op: it.op, rot: it.rot }));
  } else if (it.k === 'row') {
    it.items.forEach((s) => place(s, y, BW, defAlign, layers));
  }
}
function stack(items, o) {
  o = o || {};
  const px = o.padX || 0;
  const BW = (o.w || W) - px * 2;
  let y = o.pad || 0;
  const layers = [];
  items.forEach((it) => {
    if (it.k === 'g') { y += it.h; return; }
    y += it.gap || 0;
    place(it, y, BW, o.align || 'center', layers);
    y += heightOf(it);
  });
  y += o.pad || 0;
  if (px) layers.forEach((l) => { l.x = r1(l.x + px); });
  return { layers, h: y };
}

const LAYOUTS = [];
let GROUP = null;
function group(id) { GROUP = id; }
/* add(id, name, tags, items, opts): opts.w box width, align, pad, accent (#hex), frame {c, w, r, inset, dash}, block {c, r},
   before(box) / after(box) extra absolute layers, pop (in Popular), needs ('cjk') */
function add(id, name, tags, items, o) {
  o = o || {};
  const s = stack(items, o);
  const BW = o.w || W;
  const H = Math.round(o.h || s.h);
  const box = { w: BW, h: H };
  let pre = [];
  if (o.block) pre.push(clean({ t: o.block.r ? 'pill' : 'rect', x: 0, y: 0, w: BW, h: H, fill: o.block.c || 'accent', r: o.block.r }));
  if (o.frame) {
    const f = o.frame, i = f.inset || 0;
    pre.push(clean({ t: f.r ? 'pill' : 'rect', x: i, y: i, w: BW - i * 2, h: H - i * 2, stroke: { c: f.c || 'ink', w: f.w || 2, dash: f.dash }, r: f.r }));
    if (f.double) pre.push(clean({ t: 'rect', x: i + f.double, y: i + f.double, w: BW - (i + f.double) * 2, h: H - (i + f.double) * 2, stroke: { c: f.c || 'ink', w: f.w2 || 1 } }));
  }
  if (o.before) pre = pre.concat(o.before(box));
  const post = o.after ? o.after(box) : [];
  LAYOUTS.push(clean({ id, name, group: GROUP, tags, w: BW, h: H, accent: o.accent, ink: o.ink, popular: o.pop || undefined, needs: o.needs, layers: pre.concat(s.layers, post) }));
}
/* Absolute helpers for badges and rings. */
const ring = (cx, cy, r, o) => clean(Object.assign({ t: 'ellipse', x: r1(cx - r), y: r1(cy - r), w: r1(r * 2), h: r1(r * 2) }, o.fill ? { fill: o.fill } : {}, o.stroke ? { stroke: o.stroke } : {}, { op: o.op }));
const arcText = (text, font, size, cx, cy, r, dir, o) => clean(Object.assign({ t: 'text', role: o && o.role || 'arc', text, font, size, weight: 400, lh: 1.2, upper: true, align: 'center', c: 'ink',
  x: r1(cx - r), y: r1(cy - dir * r - r), w: r1(r * 2), arc: { cx: r1(cx), cy: r1(cy), r: r1(r), dir } }, o || {}));
const absT = (text, font, size, x, y, w, o) => textLayer(T(text, font, size, o), x, y, w, (o && o.align) || 'center');

function clean(o) { Object.keys(o).forEach((k) => { if (o[k] === undefined || o[k] === null) delete o[k]; }); return o; }
function r1(n) { return Math.round(n * 10) / 10; }

/* Shared type styles */
const MUTE = { c: 'muted' };
const kicker = (text, font, o) => caps(text, font || 'Inter', 24, 0.26, Object.assign({ weight: 600, c: 'muted', role: 'kicker' }, o || {}));
const meta = (text, font, o) => caps(text, font || 'Inter', 20, 0.24, Object.assign({ weight: 500, c: 'muted', role: 'meta' }, o || {}));

/* =====================================================================================================================
   Headlines + subheads
   ===================================================================================================================== */
group('headlines');
add('hl-classic', 'Classic hierarchy', ['headline', 'subhead', 'business', 'clean', 'corporate'], [
  kicker('Introducing the new collection'),
  T('Designed to\nlast a lifetime', 'Inter Tight', 112, { weight: 800, ls: -0.028, lh: 1.0, gap: 26, role: 'headline' }),
  T('Quiet materials, honest craft and a\nten-year promise on every piece.', 'Inter', 32, { lh: 1.4, gap: 34, c: 'muted', role: 'subhead' })
]);
add('hl-serif-sans', 'Serif + sans', ['headline', 'travel', 'editorial', 'elegant'], [
  T('The future\nof slow travel', 'Fraunces', 124, { weight: 500, ls: -0.025, lh: 1.0, role: 'headline' }),
  T('Twelve journeys by rail, river and road', 'Manrope', 32, { weight: 500, gap: 36, c: 'muted', role: 'subhead' })
]);
add('hl-left-rule', 'Left with accent rule', ['headline', 'business', 'left', 'tech', 'startup'], [
  R(84, 8, { c: 'accent' }),
  kicker('Annual report 2026', 'DM Sans', { gap: 30, ls: 0.22 }),
  T('Build what\nmatters next', 'DM Sans', 116, { weight: 700, ls: -0.035, lh: 1.0, gap: 18, role: 'headline' }),
  T('How a small team shipped twice as much\nby doing a third less.', 'DM Sans', 32, { lh: 1.4, gap: 30, c: 'muted', role: 'subhead' })
], { align: 'left', accent: '#2A5BD7' });
add('hl-weight-split', 'Weight contrast', ['headline', 'minimal', 'contrast', 'brand'], [
  T('Less noise.', 'Inter', 118, { weight: 300, ls: -0.04, lh: 1.02, role: 'headline' }),
  T('More signal.', 'Inter', 118, { weight: 800, ls: -0.04, lh: 1.02, role: 'headline2' }),
  meta('A newsletter for busy founders', 'Inter', { gap: 34 })
]);
add('hl-italic-accent', 'Italic accent word', ['headline', 'elegant', 'fashion', 'beauty'], [
  T('Made for the', 'Instrument Serif', 92, { lh: 1.0, role: 'headline' }),
  T('bold', 'Instrument Serif', 210, { italic: true, lh: 0.95, c: 'accent', role: 'accent' }),
  meta('Spring–summer 2026', 'Inter', { gap: 26, ls: 0.36 })
], { accent: '#B0413E' });
add('hl-numbered', 'Numbered section', ['headline', 'presentation', 'tech', 'report'], [
  T('01 | Introduction', 'JetBrains Mono', 24, { weight: 500, c: 'accent', role: 'kicker' }),
  T('A new standard\nfor clarity', 'Space Grotesk', 112, { weight: 700, ls: -0.03, lh: 1.0, gap: 24, role: 'headline' }),
  T('What we learned from 400 interviews with\nthe people who use our product every day.', 'Space Grotesk', 30, { lh: 1.4, gap: 30, c: 'muted', role: 'subhead' })
], { align: 'left', accent: '#2F7D5B' });
add('hl-condensed', 'Condensed caps', ['headline', 'sport', 'bold', 'poster'], [
  T('Stronger together', 'Oswald', 112, { weight: 600, upper: true, ls: 0.01, lh: 1.0, role: 'headline' }),
  T('The community run · Sunday 7 am · Riverside park', 'Inter', 30, { weight: 500, gap: 28, c: 'muted', role: 'subhead' })
]);
add('hl-sub-first', 'Lead-in line', ['headline', 'editorial', 'story'], [
  T('After ten years, a homecoming', 'Newsreader', 44, { italic: true, c: 'muted', role: 'subhead' }),
  T('The Lighthouse\nReopens', 'Playfair Display', 120, { weight: 800, lh: 1.0, ls: -0.015, gap: 18, role: 'headline' })
]);
add('hl-geometric', 'Geometric hello', ['headline', 'friendly', 'startup', 'tech'], [
  T('Hello, future.', 'Outfit', 136, { weight: 700, ls: -0.04, lh: 1.0, role: 'headline' }),
  T('The calm way to run your money', 'Outfit', 36, { weight: 300, gap: 26, c: 'muted', role: 'subhead' })
]);
add('hl-chip-kicker', 'Tag + headline', ['headline', 'news', 'announcement', 'product'], [
  caps('New feature', 'Sora', 22, 0.2, { weight: 600, c: 'onaccent', lh: 2.25, bg: { c: 'accent', r: 999, p: 22 }, role: 'tag', w: 400 }),
  T('Share in one\ntap, anywhere', 'Sora', 104, { weight: 700, ls: -0.035, lh: 1.02, gap: 26, role: 'headline' }),
  T('Available today on every plan', 'Sora', 30, { gap: 28, c: 'muted', role: 'subhead' })
], { accent: '#4B3FD1' });
add('hl-underline', 'Underlined word', ['headline', 'bold', 'marketing'], [
  T('Work that', 'Archivo', 120, { weight: 800, ls: -0.03, lh: 1.0, role: 'headline' }),
  T('works.', 'Archivo', 120, { weight: 800, ls: -0.03, lh: 1.0, role: 'headline2' }),
  R(330, 14, { c: 'accent', gap: 4 }),
  T('Strategy, design and engineering under one roof', 'Archivo', 30, { gap: 34, c: 'muted', role: 'subhead' })
], { accent: '#E0662F' });
add('hl-tight-display', 'Tight display', ['headline', 'modern', 'creative', 'agency'], [
  T('Ideas worth\nshipping', 'Bricolage Grotesque', 140, { weight: 800, ls: -0.035, lh: 0.94, role: 'headline' }),
  T('A field guide for product teams', 'Bricolage Grotesque', 34, { weight: 400, gap: 30, c: 'muted', role: 'subhead' })
]);
add('hl-right', 'Right-aligned serif', ['headline', 'editorial', 'elegant', 'right'], [
  kicker('Chapter two', 'Libre Caslon Text', { upper: true, ls: 0.3, weight: 400 }),
  T('What remains\nafter the rain', 'Libre Caslon Text', 100, { lh: 1.05, gap: 18, role: 'headline' }),
  T('A photo essay from the coast of Galicia', 'Libre Caslon Text', 32, { italic: true, gap: 26, c: 'muted', role: 'subhead' })
], { align: 'right' });

/* =====================================================================================================================
   Luxury serif lockups
   ===================================================================================================================== */
group('luxury');
add('lux-maison', 'Maison wordmark', ['luxury', 'fashion', 'wordmark', 'premium', 'elegant'], [
  T('Maison Ardent', 'Cormorant Garamond', 84, { weight: 500, upper: true, ls: 0.3, lh: 1.1, role: 'wordmark' }),
  R(120, 1.5, { c: 'ink', gap: 26 }),
  T('Paris · Est. 1924', 'Cormorant Garamond', 22, { weight: 600, upper: true, ls: 0.5, gap: 24, c: 'muted', role: 'meta' })
]);
add('lux-bodoni', 'Didone perfume', ['luxury', 'beauty', 'perfume', 'fashion'], [
  T('Solenne', 'Bodoni Moda', 210, { weight: 400, ls: -0.01, lh: 1.0, role: 'wordmark' }),
  T('Haute parfumerie', 'Montserrat', 20, { weight: 500, upper: true, ls: 0.62, gap: 18, role: 'meta' })
]);
add('lux-italiana', 'Fine jewellery', ['luxury', 'jewellery', 'elegant', 'boutique'], [
  T('Atelier Vey', 'Italiana', 124, { upper: true, ls: 0.16, lh: 1.05, role: 'wordmark' }),
  T('Fine jewellery since 1961', 'Cormorant Garamond', 40, { italic: true, gap: 16, c: 'muted', role: 'tagline' })
]);
add('lux-cinzel', 'Private banking', ['luxury', 'finance', 'corporate', 'trust'], [
  T('Orrin & Lake', 'Cinzel', 84, { weight: 500, ls: 0.14, lh: 1.1, role: 'wordmark' }),
  ROW([R(90, 1.5, { x: 205, c: 'accent', dy: 15 }), caps('Private banking', 'Inter', 18, 0.55, { weight: 500, w: 380, x: 310, c: 'muted' }), R(90, 1.5, { x: 705, c: 'accent', dy: 15 })], { gap: 26 })
], { accent: '#8C6A3F' });
add('lux-script-serif', 'Script over caps', ['luxury', 'fashion', 'script', 'boutique'], [
  T('Velluto', 'Pinyon Script', 190, { lh: 1.0, c: 'accent', role: 'script' }),
  T('Casa di moda', 'Cinzel', 30, { weight: 500, upper: true, ls: 0.5, gap: -6, role: 'wordmark' })
], { accent: '#7A2E3A' });
add('lux-frame', 'Framed reserve', ['luxury', 'whisky', 'wine', 'label', 'frame'], [
  T('The Grand\nReserve', 'Cormorant Garamond', 92, { weight: 600, upper: true, ls: 0.1, lh: 1.05, role: 'title' }),
  R(60, 1.5, { c: 'accent', gap: 30 }),
  T('Single estate · Aged eighteen years', 'Cormorant Garamond', 34, { italic: true, gap: 26, c: 'muted', role: 'meta' })
], { pad: 84, frame: { c: 'ink', w: 1.5, inset: 0, double: 14, w2: 0.75 }, accent: '#8C6A3F' });
add('lux-season', 'Season collection', ['luxury', 'fashion', 'season', 'collection'], [
  T('Collection', 'Playfair Display', 110, { italic: true, lh: 1.0, role: 'title' }),
  T('Automne–Hiver', 'Playfair Display', 110, { italic: true, lh: 1.0, role: 'title2' }),
  T('2026', 'Bodoni Moda', 34, { weight: 500, ls: 0.6, gap: 22, c: 'muted', role: 'year' })
]);
add('lux-hotel', 'Hotel residences', ['luxury', 'hotel', 'travel', 'hospitality'], [
  T('Lumen', 'Marcellus', 150, { upper: true, ls: 0.34, lh: 1.05, role: 'wordmark' }),
  T('Hotel & residences', 'Marcellus', 24, { upper: true, ls: 0.56, gap: 12, role: 'meta' }),
  T('Lisboa', 'Cormorant Garamond', 34, { italic: true, gap: 22, c: 'muted', role: 'place' })
]);
add('lux-prata', 'Capital partners', ['luxury', 'finance', 'corporate', 'law'], [
  T('Northwind', 'Prata', 140, { lh: 1.05, ls: -0.01, role: 'wordmark' }),
  R(560, 1, { c: 'ink', gap: 20, op: 0.5 }),
  T('Capital partners', 'Inter', 20, { weight: 500, upper: true, ls: 0.6, gap: 20, role: 'meta' })
]);
add('lux-didone-split', 'Limited edition', ['luxury', 'fashion', 'summer', 'french'], [
  T('L’Été', 'Bodoni Moda', 200, { weight: 700, ls: 0.02, lh: 1.0, role: 'title' }),
  T('édition limitée', 'Playfair Display', 46, { italic: true, gap: 4, c: 'accent', role: 'tagline' })
], { accent: '#9A5B2E' });
add('lux-gloock', 'Couture house', ['luxury', 'fashion', 'couture', 'dark'], [
  T('Ébène', 'Gloock', 180, { lh: 1.0, role: 'wordmark' }),
  T('Maison de couture', 'Inter', 20, { weight: 500, upper: true, ls: 0.55, gap: 20, c: 'muted', role: 'meta' })
]);
add('lux-garamond', 'Established house', ['luxury', 'heritage', 'tailor', 'classic'], [
  T('Halden & Vey', 'EB Garamond', 116, { italic: true, lh: 1.05, role: 'wordmark' }),
  ROW([R(70, 1, { x: 190, dy: 14 }), caps('Established mcmxxxii', 'EB Garamond', 22, 0.4, { weight: 500, w: 470, x: 265 }), R(70, 1, { x: 740, dy: 14 })], { gap: 20 })
], { accent: '#1F3A5F' });
add('lux-wide', 'Wide-set parfums', ['luxury', 'perfume', 'minimal', 'wide'], [
  T('Ardent', 'Cormorant Garamond', 150, { weight: 300, upper: true, ls: 0.42, lh: 1.05, role: 'wordmark' }),
  T('Parfums', 'Cormorant Garamond', 26, { weight: 600, upper: true, ls: 0.8, gap: 14, c: 'muted', role: 'meta' })
]);

/* =====================================================================================================================
   Editorial / magazine
   ===================================================================================================================== */
group('editorial');
add('ed-cover', 'Cover story', ['editorial', 'magazine', 'cover', 'serif'], [
  meta('Issue 07 · Spring 2026', 'Inter', { ls: 0.3 }),
  T('The\nQuiet\nIssue', 'Playfair Display', 150, { weight: 900, lh: 0.92, ls: -0.02, gap: 24, role: 'headline' }),
  T('Twelve stories about slowing down', 'Newsreader', 36, { italic: true, gap: 30, c: 'muted', role: 'deck' })
]);
add('ed-feature', 'Feature opener', ['editorial', 'magazine', 'feature', 'article'], [
  caps('Feature', 'Inter', 22, 0.3, { weight: 700, c: 'accent', role: 'kicker' }),
  T('How we learned to\nlove the long way', 'Newsreader', 92, { weight: 500, lh: 1.05, ls: -0.015, gap: 20, role: 'headline' }),
  meta('Words by Ana Ruiz · Photographs by Leo Brandt', 'Inter', { gap: 30, ls: 0.14, upper: false, size: 22 })
], { accent: '#B0413E' });
add('ed-chapter', 'Chapter title', ['editorial', 'book', 'chapter', 'story'], [
  caps('Chapter one', 'Fraunces', 24, 0.34, { weight: 500, c: 'muted' }),
  T('The house\non the hill', 'Fraunces', 130, { italic: true, weight: 300, lh: 1.0, ls: -0.02, gap: 22, role: 'headline' })
], { align: 'left' });
add('ed-masthead', 'Masthead', ['editorial', 'magazine', 'masthead', 'newspaper'], [
  T('Northern', 'Bodoni Moda', 190, { weight: 700, ls: -0.02, lh: 1.0, role: 'masthead' }),
  R(1000, 2, { c: 'ink', gap: 10 }),
  ROW([caps('Vol. 12', 'Inter', 18, 0.3, { weight: 600, x: 0, w: 200, align: 'left' }), caps('The design quarterly', 'Inter', 18, 0.3, { weight: 600, x: 250, w: 500 }), caps('€14', 'Inter', 18, 0.3, { weight: 600, x: 800, w: 200, align: 'right' })], { gap: 12 }),
  R(1000, 1, { c: 'ink', gap: 12 })
]);
add('ed-pull', 'Pull quote', ['editorial', 'quote', 'article', 'interview'], [
  T('“We built it for\nthe next hundred years.”', 'Fraunces', 76, { italic: true, weight: 400, lh: 1.12, ls: -0.01, role: 'quote' }),
  caps('Architect Mira Solberg', 'Inter', 20, 0.26, { weight: 600, gap: 30, c: 'muted', role: 'name' })
]);
add('ed-section', 'Section header', ['editorial', 'section', 'culture', 'magazine'], [
  T('Culture', 'Instrument Serif', 200, { lh: 1.0, role: 'headline' }),
  caps('Art · Books · Film · Music', 'Inter', 22, 0.32, { weight: 500, gap: 10, c: 'muted' })
]);
add('ed-deck', 'Headline + deck', ['editorial', 'news', 'article', 'left'], [
  T('The last ferry\nto Ilha Verde', 'Libre Caslon Text', 96, { weight: 700, lh: 1.05, ls: -0.01, role: 'headline' }),
  T('On a quiet island, a nine-minute crossing\nholds a whole village together.', 'Libre Caslon Text', 34, { italic: true, lh: 1.35, gap: 24, c: 'muted', role: 'deck' }),
  meta('By Tomás Pereira · 8 min read', 'Inter', { gap: 30, upper: false, ls: 0.06, size: 22 })
], { align: 'left' });
add('ed-issue-number', 'Issue number', ['editorial', 'magazine', 'interiors', 'number'], [
  T('numéro', 'Playfair Display', 52, { italic: true, lh: 1.1, c: 'muted', role: 'kicker' }),
  T('42', 'Bodoni Moda', 280, { weight: 400, lh: 1.0, role: 'number' }),
  caps('The interiors issue', 'Inter', 24, 0.42, { weight: 500, gap: 8 })
]);
add('ed-field-notes', 'Field notes', ['editorial', 'journal', 'left', 'columns'], [
  kicker('Journal', 'Inter', { c: 'accent' }),
  ROW([
    T('Field\nNotes', 'Fraunces', 170, { weight: 600, lh: 0.92, ls: -0.035, x: 0, w: 560, align: 'left', role: 'headline' }),
    T('Small observations from a\nyear spent walking the same\nforest path every morning.', 'Fraunces', 28, { lh: 1.45, x: 600, w: 400, align: 'left', dy: 18, c: 'muted', role: 'body' })
  ], { gap: 20 })
], { align: 'left', accent: '#2F7D5B' });
add('ed-cover-lines', 'Cover lines', ['editorial', 'magazine', 'cover', 'travel'], [
  T('Escape', 'DM Serif Display', 220, { lh: 1.0, role: 'headline' }),
  caps('48 hours in Marrakech', 'Inter', 22, 0.2, { weight: 700, gap: 14 }),
  caps('The new Nordic table', 'Inter', 22, 0.2, { weight: 700, gap: 10 }),
  caps('Where to stay in 2026', 'Inter', 22, 0.2, { weight: 700, gap: 10 })
]);
add('ed-review', 'Review verdict', ['editorial', 'review', 'press', 'critic'], [
  caps('Review', 'Inter', 20, 0.3, { weight: 700, c: 'onaccent', lh: 2.25, bg: { c: 'accent', r: 6, p: 18 }, w: 300 }),
  T('A triumph\nof restraint', 'EB Garamond', 104, { weight: 500, lh: 1.0, gap: 22, role: 'headline' }),
  T('The Morning Ledger', 'EB Garamond', 34, { italic: true, gap: 20, c: 'muted', role: 'source' })
], { accent: '#1F3A5F' });
add('ed-interview', 'Interview opener', ['editorial', 'interview', 'profile', 'portrait'], [
  T('In conversation with', 'Cormorant Garamond', 46, { italic: true, c: 'muted' }),
  T('Elena March', 'Montserrat', 104, { weight: 700, upper: true, ls: 0.06, lh: 1.05, gap: 8, role: 'headline' }),
  T('on light, silence and making things by hand', 'Cormorant Garamond', 38, { italic: true, gap: 16, c: 'muted', role: 'deck' })
]);

/* =====================================================================================================================
   Minimal Swiss
   ===================================================================================================================== */
group('swiss');
add('sw-grid', 'Grid exhibition', ['swiss', 'minimal', 'exhibition', 'grid', 'left'], [
  ROW([
    T('Form\nfollows\nfunction.', 'Inter', 124, { weight: 700, ls: -0.045, lh: 0.95, x: 0, w: 640, align: 'left', role: 'headline' }),
    T('Exhibition\n12.03–30.06.2026\nHall 4, Kunsthalle Nord', 'Inter', 22, { weight: 500, lh: 1.45, x: 680, w: 320, align: 'left', dy: 14, role: 'meta' })
  ])
], { align: 'left' });
add('sw-number-left', 'Big number + text', ['swiss', 'minimal', 'number', 'left'], [
  ROW([
    T('24', 'Inter Tight', 280, { weight: 800, ls: -0.06, lh: 0.9, x: 0, w: 420, align: 'left', role: 'number' }),
    T('Hours of design\nthinking, in one\nroom.', 'Inter', 42, { weight: 500, lh: 1.15, ls: -0.015, x: 440, w: 560, align: 'left', dy: 40, role: 'headline' })
  ])
], { align: 'left' });
add('sw-rule-top', 'Rule + programme', ['swiss', 'minimal', 'museum', 'left', 'rule'], [
  R(1000, 6, { c: 'ink' }),
  T('Kunsthalle Nord', 'Archivo', 80, { weight: 700, ls: -0.025, lh: 1.05, gap: 26, role: 'headline' }),
  T('Neue Arbeiten: Spring programme', 'Archivo', 34, { gap: 8, c: 'muted', role: 'subhead' })
], { align: 'left' });
add('sw-lowercase', 'Lowercase principle', ['swiss', 'minimal', 'lowercase', 'principle'], [
  T('less, but better', 'Inter', 112, { weight: 600, ls: -0.045, lh: 1.0, role: 'headline' }),
  T('design principles, no. 10', 'Inter', 28, { gap: 20, c: 'muted', role: 'subhead' })
], { align: 'left' });
add('sw-stacked-caps', 'Stacked caps + dot', ['swiss', 'poster', 'bold', 'left'], [
  T('Type\nin\nmotion', 'Archivo', 132, { weight: 900, upper: true, ls: -0.02, lh: 0.9, role: 'headline' }),
  meta('A season of film titles, 1955–1975', 'Archivo', { gap: 28, upper: false, ls: 0, size: 26, c: 'ink' })
], { align: 'left', accent: '#D7261E', after: () => [ring(905, 70, 52, { fill: 'accent' })] });
add('sw-two-col', 'Two-column programme', ['swiss', 'programme', 'list', 'columns'], [
  R(1000, 2, { c: 'ink' }),
  ROW([
    T('Programme', 'Inter', 34, { weight: 700, x: 0, w: 400, align: 'left', role: 'headline' }),
    T('Talks\nWorkshops\nScreenings\nOpen studios', 'Inter', 34, { lh: 1.3, x: 500, w: 500, align: 'left', role: 'list' })
  ], { gap: 22 })
], { align: 'left' });
add('sw-red-dot', 'Design week', ['swiss', 'event', 'poster', 'dot'], [
  T('Basel\nDesign\nWeek', 'Hanken Grotesk', 116, { weight: 800, ls: -0.04, lh: 0.95, x: 140, w: 860, align: 'left', role: 'headline' }),
  T('09–15 May 2026', 'Hanken Grotesk', 30, { weight: 500, x: 140, w: 860, align: 'left', gap: 26, role: 'meta' })
], { align: 'left', accent: '#D7261E', after: () => [ring(50, 50, 50, { fill: 'accent' })] });
add('sw-mono-meta', 'Study + mono meta', ['swiss', 'archive', 'mono', 'technical'], [
  T('Study 04', 'Schibsted Grotesk', 132, { weight: 700, ls: -0.04, lh: 1.0, role: 'headline' }),
  T('ARCHIVE / 2026 / EDITION OF 50', 'JetBrains Mono', 22, { ls: 0.06, gap: 18, c: 'muted', role: 'meta' })
], { align: 'left' });
add('sw-headline-body', 'Headline + body', ['swiss', 'body', 'left', 'business'], [
  T('Clear structure\nmakes complex\nthings simple.', 'Work Sans', 78, { weight: 600, ls: -0.03, lh: 1.04, role: 'headline' }),
  T('Our approach starts with the grid and ends\nwith the reader. Everything in between is\nin service of being understood.', 'Work Sans', 28, { lh: 1.5, gap: 32, c: 'muted', role: 'body' })
], { align: 'left' });
add('sw-index', 'Numbered index', ['swiss', 'list', 'services', 'index'], [
  caps('Index', 'Inter', 20, 0.3, { weight: 700 }),
  R(1000, 1.5, { c: 'ink', gap: 16 }),
  ROW([T('01', 'JetBrains Mono', 30, { x: 0, w: 120, align: 'left', c: 'muted' }), T('Strategy', 'Inter', 44, { weight: 600, ls: -0.02, x: 140, w: 860, align: 'left', dy: -6 })], { gap: 22 }),
  R(1000, 1, { c: 'ink', gap: 22, op: 0.35 }),
  ROW([T('02', 'JetBrains Mono', 30, { x: 0, w: 120, align: 'left', c: 'muted' }), T('Identity', 'Inter', 44, { weight: 600, ls: -0.02, x: 140, w: 860, align: 'left', dy: -6 })], { gap: 22 }),
  R(1000, 1, { c: 'ink', gap: 22, op: 0.35 }),
  ROW([T('03', 'JetBrains Mono', 30, { x: 0, w: 120, align: 'left', c: 'muted' }), T('Product', 'Inter', 44, { weight: 600, ls: -0.02, x: 140, w: 860, align: 'left', dy: -6 })], { gap: 22 })
], { align: 'left' });
add('sw-giant-letter', 'Giant letter', ['swiss', 'letter', 'poster', 'typography'], [
  ROW([
    T('A', 'Inter', 420, { weight: 900, ls: -0.05, lh: 0.86, x: 0, w: 380, align: 'left', role: 'letter' }),
    T('Alphabet\nstudies,\nvolume one', 'Inter', 40, { weight: 600, lh: 1.12, ls: -0.02, x: 420, w: 580, align: 'left', dy: 222, role: 'headline' })
  ])
], { align: 'left' });
add('sw-centered', 'Quiet studio', ['swiss', 'minimal', 'wordmark', 'architecture'], [
  T('Studio Kern', 'Inter', 72, { weight: 600, ls: -0.03, lh: 1.05, role: 'wordmark' }),
  T('Architecture & objects', 'Inter', 26, { gap: 10, c: 'muted', role: 'meta' })
]);

/* =====================================================================================================================
   Bold display / sale
   ===================================================================================================================== */
group('bold');
add('bd-mega-sale', 'Mega sale', ['sale', 'bold', 'retail', 'discount', 'shop'], [
  T('Sale', 'Anton', 330, { upper: true, lh: 0.9, ls: 0.01, role: 'headline' }),
  T('Up to 70% off', 'Inter', 50, { weight: 800, upper: true, ls: 0.06, gap: 18, role: 'offer' }),
  caps('This weekend only', 'Inter', 22, 0.36, { weight: 600, gap: 14, c: 'muted' })
]);
add('bd-black-friday', 'Black Friday', ['sale', 'black friday', 'bold', 'retail'], [
  T('Black\nFriday', 'Archivo Black', 170, { upper: true, lh: 0.9, ls: -0.02, role: 'headline' }),
  caps('−50% on everything', 'Inter', 32, 0.12, { weight: 800, c: 'onaccent', lh: 2.25, bg: { c: 'accent', r: 0, p: 26 }, gap: 26, role: 'offer' })
], { accent: '#E5322D' });
add('bd-outline-stack', 'Outline stack', ['sale', 'summer', 'outline', 'bold', 'poster'], [
  T('Summer', 'Anton', 170, { upper: true, lh: 0.94, c: 'accent', role: 'headline' }),
  T('Summer', 'Anton', 170, { upper: true, lh: 0.94, c: 'none', stroke: { c: 'accent', w: 3 }, role: 'echo' }),
  T('Summer', 'Anton', 170, { upper: true, lh: 0.94, c: 'none', stroke: { c: 'accent', w: 3 }, op: 0.5, role: 'echo2' }),
  caps('Sale now on', 'Inter', 28, 0.4, { weight: 700, gap: 18 })
], { accent: '#E0662F' });
add('bd-big-percent', 'Big percent', ['sale', 'percent', 'discount', 'bold'], [
  T('40%', 'Unbounded', 270, { weight: 800, ls: -0.05, lh: 1.0, role: 'number' }),
  T('off all outerwear', 'Unbounded', 44, { weight: 400, gap: 8, role: 'offer' }),
  caps('Ends Sunday', 'Inter', 22, 0.3, { weight: 600, gap: 20, c: 'muted' })
]);
add('bd-flash', 'Flash sale', ['sale', 'flash', 'urgent', 'handwritten'], [
  T('Flash sale', 'Bebas Neue', 220, { upper: true, lh: 0.95, ls: 0.01, role: 'headline' }),
  T('ends at midnight!', 'Caveat', 72, { weight: 700, c: 'accent', gap: -8, role: 'note' })
], { accent: '#E5322D' });
add('bd-new', 'New season', ['bold', 'new', 'fashion', 'season'], [
  T('New', 'League Gothic', 360, { upper: true, lh: 0.85, ls: 0.01, role: 'headline' }),
  T('season. new rules.', 'Inter', 46, { weight: 600, ls: -0.01, gap: 10, role: 'tagline' })
]);
add('bd-clearance', 'Clearance block', ['sale', 'clearance', 'block', 'bold'], [
  T('Clearance', 'Oswald', 130, { weight: 700, upper: true, ls: 0.02, lh: 1.0, c: 'onaccent', role: 'headline' }),
  T('Final reductions · while stocks last', 'Oswald', 34, { weight: 400, upper: true, ls: 0.12, gap: 14, c: 'onaccent', role: 'offer' })
], { pad: 70, block: { c: 'accent' }, accent: '#D7261E' });
add('bd-limited', 'Limited edition', ['bold', 'limited', 'product', 'launch'], [
  T('Limited\nedition', 'Syne', 136, { weight: 800, upper: true, lh: 0.92, ls: -0.02, role: 'headline' }),
  T('Only 300 made. Numbered and signed.', 'Inter', 30, { weight: 500, gap: 26, c: 'muted', role: 'subhead' })
]);
add('bd-drop', 'The drop', ['bold', 'streetwear', 'launch', 'drop'], [
  T('The drop', 'Archivo', 170, { weight: 900, italic: true, upper: true, ls: -0.03, lh: 1.0, role: 'headline' }),
  T('FRI 10:00 · ONLINE & IN STORE', 'JetBrains Mono', 28, { weight: 500, ls: 0.04, gap: 16, role: 'meta' })
]);
add('bd-triple', 'Big spring sale', ['sale', 'spring', 'bold', 'stack'], [
  T('Big', 'Anton', 230, { upper: true, lh: 0.96, role: 'headline' }),
  T('Spring', 'Anton', 230, { upper: true, lh: 0.96, c: 'accent', role: 'headline2' }),
  T('Sale', 'Anton', 230, { upper: true, lh: 0.96, role: 'headline3' })
], { accent: '#2F7D5B' });
add('bd-boxed', 'Open late', ['bold', 'frame', 'store', 'hours'], [
  T('Open\nlate', 'Archivo Black', 170, { upper: true, lh: 0.92, ls: -0.02, role: 'headline' }),
  caps('Thursday to Saturday · until 10 pm', 'Inter', 22, 0.2, { weight: 700, gap: 26 })
], { pad: 64, frame: { c: 'ink', w: 12 } });
add('bd-bogo', 'Buy one get one', ['sale', 'offer', 'bogo', 'bold'], [
  caps('Hot deal', 'Inter', 24, 0.26, { weight: 800, c: 'onaccent', lh: 2.25, bg: { c: 'accent', r: 999, p: 26 }, w: 300 }),
  T('Buy one,\nget one', 'Bricolage Grotesque', 140, { weight: 800, ls: -0.035, lh: 0.94, gap: 18, role: 'headline' })
], { accent: '#E5322D' });
add('bd-countdown', 'Days left', ['sale', 'countdown', 'urgent', 'condensed'], [
  T('3 days left', 'Barlow Condensed', 170, { weight: 700, upper: true, lh: 0.95, ls: -0.01, role: 'headline' }),
  R(160, 8, { c: 'accent', gap: 16 }),
  T('Don’t miss the year’s best prices', 'Inter', 32, { weight: 500, gap: 24, role: 'subhead' })
], { accent: '#E5322D' });

/* =====================================================================================================================
   Price tags & offers
   ===================================================================================================================== */
group('price');
add('pr-big-price', 'Monthly price', ['price', 'subscription', 'saas', 'plan'], [
  T('$49', 'Inter Tight', 240, { weight: 800, ls: -0.05, lh: 0.95, role: 'price' }),
  T('per month', 'Inter', 40, { weight: 500, gap: 4, c: 'muted', role: 'unit' }),
  caps('Billed annually · cancel anytime', 'Inter', 20, 0.24, { weight: 600, gap: 24, c: 'muted' })
]);
add('pr-was-now', 'Was / now', ['price', 'sale', 'discount', 'retail'], [
  T('Was $120', 'Inter', 42, { weight: 500, c: 'muted', strike: true, role: 'was' }),
  T('Now $79', 'Inter', 128, { weight: 800, ls: -0.035, lh: 1.0, gap: 6, c: 'accent', role: 'price' })
], { accent: '#D7261E' });
add('pr-tag-chip', 'Special offer', ['price', 'wine', 'offer', 'chip'], [
  caps('Special offer', 'Space Grotesk', 22, 0.2, { weight: 700, c: 'onaccent', lh: 2.25, bg: { c: 'accent', r: 999, p: 24 }, w: 360 }),
  T('€24.90', 'Space Grotesk', 160, { weight: 700, ls: -0.04, lh: 1.0, gap: 14, role: 'price' }),
  T('per bottle, case of six', 'Space Grotesk', 32, { gap: 8, c: 'muted', role: 'unit' })
], { accent: '#7A2E3A' });
add('pr-luxury', 'Per night', ['price', 'luxury', 'hotel', 'travel'], [
  T('From €1,250', 'Cormorant Garamond', 96, { weight: 500, lh: 1.05, role: 'price' }),
  caps('Per night · breakfast included', 'Montserrat', 20, 0.36, { weight: 500, gap: 18 })
]);
add('pr-ring', 'Percent ring', ['price', 'discount', 'circle', 'badge'], [], {
  w: 600, h: 600, accent: '#D7261E', after: () => [
    ring(300, 300, 290, { stroke: { c: 'accent', w: 6 } }),
    absT('Save', 'Inter', 40, 0, 156, 600, { weight: 600, upper: true, ls: 0.3, lh: 1.2, c: 'muted' }),
    absT('25%', 'Inter Tight', 200, 0, 204, 600, { weight: 800, ls: -0.05, lh: 1.0 }),
    absT('Today only', 'Inter', 30, 0, 418, 600, { weight: 600, upper: true, ls: 0.24, lh: 1.2 })
  ]
});
add('pr-bundle', 'Three for two', ['price', 'offer', 'bundle', 'home'], [
  T('3 for 2', 'Fraunces', 180, { weight: 800, ls: -0.03, lh: 1.0, role: 'offer' }),
  T('on every candle and diffuser', 'Fraunces', 44, { italic: true, gap: 6, c: 'muted', role: 'subhead' })
]);
add('pr-coupon', 'Coupon code', ['price', 'coupon', 'code', 'discount', 'dashed'], [
  T('Save 15%', 'Archivo', 112, { weight: 800, ls: -0.03, lh: 1.0, role: 'offer' }),
  T('CODE: SPRING15', 'JetBrains Mono', 34, { weight: 600, ls: 0.1, gap: 22, c: 'accent', role: 'code' })
], { pad: 64, frame: { c: 'ink', w: 3, dash: [16, 12] }, accent: '#2A5BD7' });
add('pr-free-shipping', 'Free shipping', ['price', 'shipping', 'ecommerce', 'serif'], [
  T('Free shipping', 'DM Serif Display', 120, { lh: 1.0, role: 'offer' }),
  T('on every order over $75', 'Inter', 32, { gap: 16, c: 'muted', role: 'subhead' })
]);
add('pr-members', 'Members save', ['price', 'membership', 'loyalty', 'offer'], [
  T('Members save 20%', 'Manrope', 88, { weight: 800, ls: -0.03, lh: 1.05, role: 'offer' }),
  caps('Join free', 'Manrope', 24, 0.24, { weight: 800, c: 'onaccent', lh: 2.5, bg: { c: 'accent', r: 999, p: 34 }, gap: 26, w: 300 })
], { accent: '#2F7D5B' });
add('pr-starting', 'Starting at', ['price', 'from', 'food', 'casual'], [
  caps('Starting at', 'Inter', 26, 0.36, { weight: 700 }),
  T('$9', 'Bebas Neue', 320, { lh: 1.04, gap: 4, role: 'price' }),
  T('a week, delivered', 'Caveat', 64, { weight: 700, c: 'accent', gap: -10, role: 'note' })
], { accent: '#E0662F' });
add('pr-last-chance', 'Last chance', ['price', 'sale', 'luxury', 'serif'], [
  T('Last chance', 'Playfair Display', 96, { italic: true, lh: 1.0, role: 'headline' }),
  T('−60%', 'Playfair Display', 220, { weight: 900, ls: -0.02, lh: 1.0, c: 'accent', role: 'offer' })
], { accent: '#7A2E3A' });
add('pr-plans', 'Three plans', ['price', 'plans', 'pricing table', 'saas'], [
  ROW([
    caps('Basic', 'Inter', 22, 0.24, { weight: 700, x: 0, w: 320, c: 'muted' }),
    caps('Pro', 'Inter', 22, 0.24, { weight: 700, x: 340, w: 320, c: 'accent' }),
    caps('Team', 'Inter', 22, 0.24, { weight: 700, x: 680, w: 320, c: 'muted' })
  ]),
  ROW([
    T('$9', 'Inter Tight', 110, { weight: 800, ls: -0.04, x: 0, w: 320, lh: 1.0 }),
    T('$29', 'Inter Tight', 110, { weight: 800, ls: -0.04, x: 340, w: 320, lh: 1.0 }),
    T('$79', 'Inter Tight', 110, { weight: 800, ls: -0.04, x: 680, w: 320, lh: 1.0 })
  ], { gap: 10 }),
  ROW([
    T('per month', 'Inter', 24, { x: 0, w: 320, c: 'muted' }),
    T('per month', 'Inter', 24, { x: 340, w: 320, c: 'muted' }),
    T('per month', 'Inter', 24, { x: 680, w: 320, c: 'muted' })
  ], { gap: 8 })
], { accent: '#4B3FD1', after: (b) => [clean({ t: 'rect', x: 329, y: 0, w: 1.5, h: b.h, fill: 'ink', op: 0.25 }), clean({ t: 'rect', x: 669, y: 0, w: 1.5, h: b.h, fill: 'ink', op: 0.25 })] });

/* =====================================================================================================================
   Badges & seals (typographic only)
   ===================================================================================================================== */
group('badges');
add('bg-seal-premium', 'Premium seal', ['badge', 'seal', 'quality', 'guarantee', 'ring'], [], {
  w: 600, h: 600, after: () => [
    ring(300, 300, 296, { stroke: { c: 'ink', w: 4 } }),
    ring(300, 300, 270, { stroke: { c: 'ink', w: 1.5 } }),
    arcText('Premium quality', 'Cinzel', 36, 300, 300, 222, 1, { weight: 600, ls: 0.24 }),
    arcText('Guaranteed', 'Cinzel', 36, 300, 300, 222, -1, { weight: 600, ls: 0.24 }),
    absT('100%', 'Bodoni Moda', 124, 0, 226, 600, { weight: 700, lh: 1.2, ls: -0.02 })
  ]
});
add('bg-est', 'Established ring', ['badge', 'seal', 'established', 'craft'], [], {
  w: 600, h: 600, after: () => [
    ring(300, 300, 296, { stroke: { c: 'ink', w: 2 } }),
    arcText('Handcrafted in Lisbon', 'Montserrat', 30, 300, 300, 240, 1, { weight: 600, ls: 0.3 }),
    arcText('Small batch', 'Montserrat', 30, 300, 300, 240, -1, { weight: 600, ls: 0.3 }),
    absT('Est.', 'Cormorant Garamond', 48, 0, 186, 600, { italic: true, lh: 1.2, c: 'muted' }),
    absT('2026', 'Cormorant Garamond', 150, 0, 228, 600, { weight: 600, lh: 1.0, ls: 0.02 })
  ]
});
add('bg-organic', 'Organic disc', ['badge', 'organic', 'food', 'natural'], [], {
  w: 560, h: 560, accent: '#2F7D5B', after: () => [
    ring(280, 280, 280, { fill: 'accent' }),
    ring(280, 280, 254, { stroke: { c: 'onaccent', w: 2, dash: [3, 9] } }),
    absT('100%', 'Fraunces', 130, 0, 168, 560, { weight: 700, lh: 1.0, ls: -0.03, c: 'onaccent' }),
    absT('Organic', 'Fraunces', 58, 0, 300, 560, { italic: true, lh: 1.2, c: 'onaccent' })
  ]
});
add('bg-award', 'Award winner', ['badge', 'award', 'restaurant', 'winner'], [], {
  w: 600, h: 600, accent: '#8C6A3F', after: () => [
    ring(300, 300, 296, { stroke: { c: 'accent', w: 3 } }),
    absT('Winner', 'Inter', 26, 0, 150, 600, { weight: 700, upper: true, ls: 0.4, lh: 1.2, c: 'accent' }),
    absT('Best New\nRestaurant', 'Playfair Display', 72, 0, 200, 600, { italic: true, lh: 1.05 }),
    absT('2026', 'Inter', 26, 0, 380, 600, { weight: 700, ls: 0.4, lh: 1.2, c: 'accent' }),
    clean({ t: 'rect', x: 270, y: 366, w: 60, h: 1.5, fill: 'accent' })
  ]
});
add('bg-new-disc', 'New disc', ['badge', 'new', 'sticker', 'bold'], [], {
  w: 480, h: 480, accent: '#E5322D', after: () => [
    ring(240, 240, 240, { fill: 'accent' }),
    absT('New', 'Archivo Black', 150, 0, 144, 480, { upper: true, lh: 1.0, ls: -0.02, c: 'onaccent' }),
    absT('in store', 'Inter', 34, 0, 300, 480, { weight: 700, upper: true, ls: 0.24, lh: 1.2, c: 'onaccent' })
  ]
});
add('bg-stamp', 'Quality checked', ['badge', 'stamp', 'stencil', 'industrial'], [
  T('Quality\nchecked', 'Stardos Stencil', 110, { weight: 700, upper: true, lh: 1.0, ls: 0.04, c: 'accent', role: 'stamp' }),
  caps('Batch 0426 · Lot 12', 'Space Mono', 24, 0.14, { gap: 14, c: 'accent' })
], { pad: 50, frame: { c: 'accent', w: 6, double: 12, w2: 2 }, accent: '#B0413E', w: 760 });
add('bg-handmade', 'Handmade with care', ['badge', 'handmade', 'craft', 'script'], [
  T('Handmade', 'Great Vibes', 140, { lh: 1.0, role: 'script' }),
  ROW([R(140, 1.5, { x: 170, dy: 16, c: 'accent' }), caps('With care', 'Montserrat', 24, 0.42, { weight: 600, x: 330, w: 340 }), R(140, 1.5, { x: 690, dy: 16, c: 'accent' })], { gap: 6 })
], { accent: '#8C6A3F' });
add('bg-plant', 'Plant based pill', ['badge', 'vegan', 'plant based', 'pill'], [
  caps('Plant based', 'Inter', 34, 0.3, { weight: 700, lh: 1.0, dy: 38, role: 'label' })
], { w: 600, h: 110, frame: { c: 'ink', w: 3, r: 999 }, accent: '#2F7D5B' });
add('bg-bestseller', 'Bestseller ribbon', ['badge', 'bestseller', 'chip', 'retail'], [
  caps('Bestseller', 'Inter', 40, 0.3, { weight: 800, c: 'onaccent', lh: 2.25, bg: { c: 'accent', r: 999, p: 40 }, role: 'label' })
], { w: 600, accent: '#1F3A5F' });
add('bg-since', 'Since ring', ['badge', 'heritage', 'since', 'ring'], [], {
  w: 560, h: 560, after: () => [
    ring(280, 280, 276, { stroke: { c: 'ink', w: 1.5 } }),
    ring(280, 280, 262, { stroke: { c: 'ink', w: 6 } }),
    absT('Since', 'Cinzel', 34, 0, 170, 560, { weight: 500, upper: true, ls: 0.5, lh: 1.2, c: 'muted' }),
    absT('1987', 'Cinzel', 130, 0, 216, 560, { weight: 600, lh: 1.0, ls: 0.04 }),
    absT('Family owned', 'Cinzel', 26, 0, 360, 560, { weight: 500, upper: true, ls: 0.4, lh: 1.2, c: 'muted' })
  ]
});
add('bg-number-one', 'Number one', ['badge', 'number one', 'award', 'serif'], [], {
  w: 600, h: 600, accent: '#8C6A3F', after: () => [
    ring(300, 300, 296, { stroke: { c: 'ink', w: 2 } }),
    arcText('Voted by our customers', 'Inter', 26, 300, 300, 236, 1, { weight: 700, ls: 0.3, c: 'accent' }),
    absT('No.1', 'Playfair Display', 150, 0, 196, 600, { weight: 700, lh: 1.0, ls: -0.02 }),
    absT('in satisfaction', 'Bodoni Moda', 34, 0, 380, 600, { lh: 1.2, c: 'muted' })
  ]
});
add('bg-crest-rect', 'Certified label', ['badge', 'label', 'certified', 'frame'], [
  caps('Certified', 'Inter', 22, 0.5, { weight: 700, c: 'muted' }),
  T('Fair Trade\nCoffee', 'Young Serif', 92, { lh: 1.02, gap: 10, role: 'title' }),
  caps('Single origin · Huila, Colombia', 'Inter', 18, 0.24, { weight: 600, gap: 18 })
], { pad: 56, frame: { c: 'ink', w: 2, double: 10, w2: 1 }, w: 760 });

/* =====================================================================================================================
   Quotes & testimonials
   ===================================================================================================================== */
group('quotes');
add('qt-classic', 'Classic quote', ['quote', 'testimonial', 'serif', 'founder'], [
  T('“', 'Playfair Display', 200, { lh: 0.62, c: 'accent', role: 'mark' }),
  T('Make it simple,\nbut significant.', 'Playfair Display', 76, { italic: true, lh: 1.15, gap: 4, role: 'quote' }),
  caps('Maya Ellis, founder', 'Inter', 22, 0.26, { weight: 600, gap: 30, c: 'muted', role: 'name' })
], { accent: '#B0413E' });
add('qt-modern', 'Modern testimonial', ['quote', 'testimonial', 'saas', 'left'], [
  T('“We replaced four tools\nwith one, and the team\nstopped asking where\nthings live.”', 'Inter', 60, { weight: 600, lh: 1.12, ls: -0.025, role: 'quote' }),
  T('Priya Natarajan', 'Inter', 30, { weight: 700, gap: 36, role: 'name' }),
  T('Head of Operations, Kestrel Partners', 'Inter', 26, { gap: 4, c: 'muted', role: 'role' })
], { align: 'left' });
add('qt-serif-center', 'Centered serif', ['quote', 'elegant', 'wedding', 'literary'], [
  T('Love is composed of a single\nsoul inhabiting two bodies.', 'Cormorant Garamond', 70, { italic: true, lh: 1.15, role: 'quote' }),
  R(80, 1.5, { c: 'accent', gap: 34 }),
  caps('Aristotle', 'Cormorant Garamond', 24, 0.42, { weight: 600, gap: 26, role: 'name' })
], { accent: '#8C6A3F' });
add('qt-rating', 'Rating review', ['quote', 'review', 'rating', 'customer'], [
  T('4.9 out of 5', 'Inter', 26, { weight: 700, upper: true, ls: 0.24, c: 'accent', role: 'rating' }),
  T('“The only planner I’ve\nkept past February.”', 'Fraunces', 72, { weight: 500, lh: 1.12, ls: -0.015, gap: 22, role: 'quote' }),
  T('Jordan T., verified buyer', 'Inter', 26, { gap: 26, c: 'muted', role: 'name' })
], { accent: '#E0662F' });
add('qt-big-mark', 'Oversized mark', ['quote', 'testimonial', 'bold', 'mark'], [
  T('Good design is\nas little design\nas possible.', 'DM Serif Display', 90, { lh: 1.05, role: 'quote', gap: 110 }),
  caps('Studio principle no. 1', 'Inter', 20, 0.3, { weight: 600, gap: 30, c: 'muted' })
], { accent: '#4B3FD1', before: () => [absT('“', 'DM Serif Display', 420, 0, -40, 1000, { lh: 1.0, c: 'accent', op: 0.22 })] });
add('qt-handwritten', 'Handwritten review', ['quote', 'review', 'cafe', 'handwritten', 'casual'], [
  T('best coffee in town,\nno contest!', 'Caveat', 96, { weight: 700, lh: 1.05, role: 'quote' }),
  T('Sam, a regular since 2019', 'Inter', 28, { weight: 500, gap: 22, c: 'muted', role: 'name' })
]);
add('qt-press', 'Press quote', ['quote', 'press', 'review', 'luxury'], [
  T('“Simply\nextraordinary.”', 'Bodoni Moda', 110, { lh: 1.02, role: 'quote' }),
  caps('The Evening Ledger', 'Inter', 22, 0.4, { weight: 600, gap: 30, role: 'source' })
]);
add('qt-two-voice', 'Two reviews', ['quote', 'reviews', 'testimonial', 'social proof'], [
  T('“Arrived in two days and\nlooks better than the photos.”', 'Newsreader', 52, { italic: true, lh: 1.2, role: 'quote' }),
  caps('Hannah, Leeds', 'Inter', 20, 0.26, { weight: 600, gap: 18, c: 'muted', role: 'name' }),
  R(60, 1.5, { c: 'accent', gap: 40 }),
  T('“Customer service actually\nanswered on a Sunday.”', 'Newsreader', 52, { italic: true, lh: 1.2, gap: 40, role: 'quote2' }),
  caps('Marco, Turin', 'Inter', 20, 0.26, { weight: 600, gap: 18, c: 'muted', role: 'name2' })
], { accent: '#2F7D5B' });
add('qt-left-bar', 'Accent bar quote', ['quote', 'left', 'article', 'business'], [
  T('The best investment we\nmade this year was\nslowing down.', 'Newsreader', 62, { weight: 500, lh: 1.15, x: 60, w: 940, align: 'left', role: 'quote' }),
  T('Leila Haddad, CEO of Saffron House', 'Inter', 26, { weight: 600, gap: 30, x: 60, w: 940, align: 'left', c: 'muted', role: 'name' })
], { align: 'left', accent: '#E0662F', before: (b) => [clean({ t: 'rect', x: 0, y: 8, w: 10, h: b.h - 8, fill: 'accent' })] });
add('qt-mono', 'Code quote', ['quote', 'tech', 'mono', 'engineering'], [
  T('> ship small,\n> ship often.', 'JetBrains Mono', 70, { weight: 700, lh: 1.2, role: 'quote' }),
  T('// engineering handbook, rule 3', 'JetBrains Mono', 26, { gap: 26, c: 'muted', role: 'source' })
], { align: 'left', w: 700, accent: '#2F7D5B' });
add('qt-caps', 'All-caps mantra', ['quote', 'bold', 'mantra', 'motivation'], [
  T('Do less,\nbut better.', 'Montserrat', 104, { weight: 800, upper: true, ls: 0.01, lh: 1.0, role: 'quote' }),
  T('a reminder for monday', 'Montserrat', 28, { weight: 500, gap: 26, c: 'muted', role: 'source' })
]);
add('qt-literary', 'Literary excerpt', ['quote', 'book', 'literary', 'serif'], [
  T('“The sea was the colour\nof old pewter, and\nnobody spoke.”', 'Libre Baskerville', 54, { italic: true, lh: 1.32, role: 'quote' }),
  T('From The Long Way Home, chapter three', 'Libre Baskerville', 24, { gap: 30, c: 'muted', role: 'source' })
]);

/* =====================================================================================================================
   Stats & numbers
   ===================================================================================================================== */
group('stats');
add('st-big', 'Big stat', ['stats', 'number', 'percent', 'report'], [
  T('98%', 'Inter Tight', 280, { weight: 800, ls: -0.055, lh: 0.95, role: 'number' }),
  T('of customers would\nrecommend us to a friend', 'Inter', 40, { weight: 500, lh: 1.25, gap: 14, role: 'label' })
]);
add('st-trio', 'Three stats', ['stats', 'numbers', 'report', 'columns'], [
  ROW([
    T('12M', 'Inter Tight', 120, { weight: 800, ls: -0.045, lh: 1.0, x: 0, w: 320 }),
    T('140', 'Inter Tight', 120, { weight: 800, ls: -0.045, lh: 1.0, x: 340, w: 320 }),
    T('24/7', 'Inter Tight', 120, { weight: 800, ls: -0.045, lh: 1.0, x: 680, w: 320 })
  ]),
  ROW([
    caps('Members', 'Inter', 20, 0.26, { weight: 600, x: 0, w: 320, c: 'muted' }),
    caps('Countries', 'Inter', 20, 0.26, { weight: 600, x: 340, w: 320, c: 'muted' }),
    caps('Support', 'Inter', 20, 0.26, { weight: 600, x: 680, w: 320, c: 'muted' })
  ], { gap: 12 })
], { after: (b) => [clean({ t: 'rect', x: 329, y: 10, w: 1.5, h: b.h - 20, fill: 'ink', op: 0.2 }), clean({ t: 'rect', x: 669, y: 10, w: 1.5, h: b.h - 20, fill: 'ink', op: 0.2 })] });
add('st-growth', 'Growth', ['stats', 'growth', 'finance', 'investor'], [
  T('+248%', 'Space Grotesk', 210, { weight: 700, ls: -0.04, lh: 1.0, c: 'accent', role: 'number' }),
  T('year-over-year growth', 'Space Grotesk', 44, { gap: 6, role: 'label' }),
  caps('FY 2026 · audited', 'Space Grotesk', 22, 0.24, { weight: 500, gap: 20, c: 'muted' })
], { accent: '#2F7D5B' });
add('st-serif', 'One in three', ['stats', 'serif', 'editorial', 'energy'], [
  T('1 in 3', 'Fraunces', 230, { weight: 600, ls: -0.035, lh: 1.0, role: 'number' }),
  T('homes in the valley now\nrun on clean energy', 'Fraunces', 50, { italic: true, lh: 1.2, gap: 10, role: 'label' })
]);
add('st-kpi', 'KPI card', ['stats', 'kpi', 'dashboard', 'card'], [
  caps('Revenue, Q3', 'Inter', 24, 0.22, { weight: 600, c: 'muted' }),
  T('$4.2M', 'Inter Tight', 170, { weight: 800, ls: -0.045, lh: 1.0, gap: 10, role: 'number' }),
  T('+18% vs last quarter', 'Inter', 34, { weight: 600, gap: 12, c: 'accent', role: 'delta' })
], { align: 'left', pad: 64, padX: 64, w: 760, accent: '#2F7D5B', before: (b) => [clean({ t: 'pill', x: 0, y: 0, w: b.w, h: b.h, fill: 'soft', r: 40 })] });
add('st-duo-left', 'Years of craft', ['stats', 'heritage', 'left', 'condensed'], [
  ROW([
    T('40', 'Anton', 320, { lh: 0.9, x: 0, w: 380, align: 'left', role: 'number' }),
    T('years of\nquiet\ncraft', 'Inter', 56, { weight: 700, lh: 1.04, ls: -0.025, x: 390, w: 610, align: 'left', dy: 54, role: 'label' })
  ])
], { align: 'left' });
add('st-million', 'Trees planted', ['stats', 'impact', 'sustainability', 'condensed'], [
  T('2,000,000', 'Bebas Neue', 220, { lh: 0.95, ls: 0.01, c: 'accent', role: 'number' }),
  T('trees planted since 2014', 'Inter', 36, { weight: 500, gap: 10, role: 'label' })
], { accent: '#2F7D5B' });
add('st-time', 'Reply time', ['stats', 'support', 'time', 'geometric'], [
  T('3 min', 'Outfit', 230, { weight: 700, ls: -0.045, lh: 1.0, role: 'number' }),
  caps('Average reply time', 'Outfit', 28, 0.3, { weight: 500, gap: 10, c: 'muted' })
]);
add('st-ratio', 'Nine in ten', ['stats', 'ratio', 'hospitality', 'serif'], [
  T('9/10', 'Playfair Display', 240, { weight: 900, lh: 1.0, role: 'number' }),
  T('guests return within a year', 'Playfair Display', 46, { italic: true, gap: 6, c: 'muted', role: 'label' })
]);
add('st-year-grid', 'Year in numbers', ['stats', 'annual', 'report', 'grid'], [
  caps('2026 in numbers', 'Inter', 24, 0.32, { weight: 700, c: 'accent' }),
  ROW([
    T('48', 'Inter Tight', 120, { weight: 800, ls: -0.04, lh: 1.0, x: 0, w: 480, align: 'left' }),
    T('3.1K', 'Inter Tight', 120, { weight: 800, ls: -0.04, lh: 1.0, x: 520, w: 480, align: 'left' })
  ], { gap: 24 }),
  ROW([
    T('new stores opened', 'Inter', 28, { x: 0, w: 480, align: 'left', c: 'muted' }),
    T('people on the team', 'Inter', 28, { x: 520, w: 480, align: 'left', c: 'muted' })
  ]),
  ROW([
    T('92%', 'Inter Tight', 120, { weight: 800, ls: -0.04, lh: 1.0, x: 0, w: 480, align: 'left' }),
    T('0', 'Inter Tight', 120, { weight: 800, ls: -0.04, lh: 1.0, x: 520, w: 480, align: 'left' })
  ], { gap: 36 }),
  ROW([
    T('recycled packaging', 'Inter', 28, { x: 0, w: 480, align: 'left', c: 'muted' }),
    T('single-use plastic', 'Inter', 28, { x: 520, w: 480, align: 'left', c: 'muted' })
  ])
], { align: 'left', accent: '#2A5BD7' });
add('st-ring', 'Progress ring', ['stats', 'progress', 'circle', 'goal'], [], {
  w: 560, h: 560, accent: '#2A5BD7', after: () => [
    ring(280, 280, 270, { stroke: { c: 'soft', w: 22 } }),
    clean(Object.assign(ring(280, 280, 270, { stroke: { c: 'accent', w: 22, dash: [1272, 2000] } }), { rot: 180 })),
    absT('75%', 'Inter Tight', 150, 0, 190, 560, { weight: 800, ls: -0.05, lh: 1.0 }),
    absT('of goal reached', 'Inter', 30, 0, 344, 560, { weight: 500, lh: 1.2, c: 'muted' })
  ]
});
add('st-mono', 'Faster loads', ['stats', 'tech', 'performance', 'mono'], [
  T('−0.8s', 'JetBrains Mono', 200, { weight: 700, ls: -0.04, lh: 1.0, role: 'number' }),
  T('faster page loads after the update', 'JetBrains Mono', 30, { gap: 16, c: 'muted', role: 'label' })
]);

/* =====================================================================================================================
   Event & date lockups
   ===================================================================================================================== */
group('event');
add('ev-date-big', 'Opening night', ['event', 'date', 'opening', 'elegant'], [
  T('12', 'Bodoni Moda', 300, { weight: 400, lh: 0.95, role: 'day' }),
  caps('June 2026', 'Inter', 28, 0.5, { weight: 600, gap: 6, role: 'month' }),
  T('Opening night', 'Cormorant Garamond', 54, { italic: true, gap: 16, c: 'muted', role: 'title' })
]);
add('ev-conference', 'Conference', ['event', 'conference', 'summit', 'tech', 'business'], [
  T('Northwind\nSummit 26', 'Archivo', 128, { weight: 900, upper: true, lh: 0.92, ls: -0.03, role: 'title' }),
  R(1000, 4, { c: 'accent', gap: 30 }),
  caps('14–16 Oct · Lisbon · In person & online', 'Inter', 26, 0.16, { weight: 700, gap: 24, role: 'meta' })
], { align: 'left', accent: '#2A5BD7' });
add('ev-gala', 'Evening gala', ['event', 'gala', 'music', 'luxury', 'invitation'], [
  T('An Evening of\nLight & Music', 'Cormorant Garamond', 96, { italic: true, weight: 500, lh: 1.05, role: 'title' }),
  caps('Saturday 6 December · 7 pm', 'Montserrat', 22, 0.32, { weight: 500, gap: 30, role: 'date' }),
  T('The Glasshouse, Kew', 'Cormorant Garamond', 38, { italic: true, gap: 10, c: 'muted', role: 'venue' })
]);
add('ev-save-modern', 'Save the date, modern', ['event', 'save the date', 'modern', 'wedding'], [
  T('Save\nthe date', 'Fraunces', 150, { weight: 700, lh: 0.92, ls: -0.035, role: 'title' }),
  T('09.05.26', 'JetBrains Mono', 44, { weight: 500, ls: 0.2, gap: 30, c: 'accent', role: 'date' })
], { accent: '#B0413E' });
add('ev-workshop', 'Workshop', ['event', 'workshop', 'class', 'craft'], [
  caps('Free workshop', 'Inter', 22, 0.24, { weight: 700, c: 'onaccent', lh: 2.25, bg: { c: 'accent', r: 999, p: 24 }, w: 360 }),
  T('Intro to\nCeramics', 'DM Serif Display', 130, { lh: 0.98, gap: 18, role: 'title' }),
  T('Thursdays · 6–8 pm · Studio 3', 'Inter', 30, { weight: 500, gap: 22, c: 'muted', role: 'meta' })
], { accent: '#9A5B2E' });
add('ev-concert', 'Live concert', ['event', 'concert', 'music', 'poster', 'bold'], [
  T('Live', 'Anton', 270, { upper: true, lh: 0.9, c: 'accent', role: 'kicker' }),
  T('The Midnight Orchard', 'Oswald', 70, { weight: 600, upper: true, ls: 0.06, lh: 1.05, gap: 14, role: 'title' }),
  T('with special guests · doors 8 pm', 'Inter', 30, { weight: 500, gap: 14, c: 'muted', role: 'meta' })
], { accent: '#E5322D' });
add('ev-calendar', 'Calendar block', ['event', 'date', 'market', 'calendar'], [
  ROW([
    T('Mar', 'Inter', 34, { weight: 700, upper: true, ls: 0.2, align: 'center', x: 0, w: 220, lh: 1.2, dy: 30, c: 'onaccent' }),
    T('14', 'Inter Tight', 120, { weight: 800, ls: -0.04, lh: 1.0, align: 'center', x: 0, w: 220, dy: 74, c: 'onaccent' }),
    T('Spring Market', 'Fraunces', 80, { weight: 600, ls: -0.02, lh: 1.1, x: 260, w: 740, align: 'left', dy: 34, role: 'title' }),
    T('Old Town Square · 10:00–18:00', 'Inter', 30, { x: 260, w: 740, align: 'left', dy: 136, c: 'muted', role: 'meta' })
  ])
], { align: 'left', h: 220, accent: '#2F7D5B', before: () => [clean({ t: 'pill', x: 0, y: 0, w: 220, h: 220, fill: 'accent', r: 24 })] });
add('ev-festival', 'Festival', ['event', 'festival', 'bold', 'culture'], [
  T('Lumen\nFestival', 'Syne', 156, { weight: 800, lh: 0.92, ls: -0.03, role: 'title' }),
  caps('3 days · 40 artists · 1 city', 'Inter', 26, 0.26, { weight: 700, gap: 28 })
]);
add('ev-webinar', 'Webinar', ['event', 'webinar', 'online', 'tech', 'business'], [
  T('LIVE WEBINAR', 'JetBrains Mono', 26, { weight: 600, ls: 0.14, c: 'accent', role: 'kicker' }),
  T('Design systems\nat scale', 'Inter', 104, { weight: 700, ls: -0.035, lh: 1.0, gap: 18, role: 'title' }),
  T('Tue 21 Jan · 17:00 CET · 45 minutes', 'Inter', 30, { weight: 500, gap: 26, c: 'muted', role: 'meta' })
], { align: 'left', accent: '#4B3FD1' });
add('ev-opening', 'Grand opening', ['event', 'opening', 'store', 'serif'], [
  T('Grand\nOpening', 'Playfair Display', 136, { weight: 800, lh: 0.95, role: 'title' }),
  T('Friday, 4 April', 'Playfair Display', 46, { italic: true, gap: 22, role: 'date' }),
  R(60, 2, { c: 'accent', gap: 26 }),
  caps('Ribbon cutting at noon', 'Inter', 22, 0.3, { weight: 600, gap: 24, c: 'muted' })
], { accent: '#B0413E' });
add('ev-timeline', 'Run of show', ['event', 'schedule', 'agenda', 'timeline'], [
  caps('The evening', 'Inter', 22, 0.3, { weight: 700, c: 'accent' }),
  ROW([T('18:00', 'JetBrains Mono', 40, { weight: 600, x: 0, w: 220, align: 'left' }), T('Doors & drinks', 'Fraunces', 54, { x: 240, w: 760, align: 'left', dy: -8 })], { gap: 30 }),
  ROW([T('19:00', 'JetBrains Mono', 40, { weight: 600, x: 0, w: 220, align: 'left' }), T('Talks', 'Fraunces', 54, { x: 240, w: 760, align: 'left', dy: -8 })], { gap: 26 }),
  ROW([T('20:30', 'JetBrains Mono', 40, { weight: 600, x: 0, w: 220, align: 'left' }), T('Dinner in the garden', 'Fraunces', 54, { x: 240, w: 760, align: 'left', dy: -8 })], { gap: 26 })
], { align: 'left', accent: '#9A5B2E' });
add('ev-exhibit', 'Exhibition', ['event', 'exhibition', 'art', 'gallery'], [
  T('Maria Holt', 'Inter', 76, { weight: 700, upper: true, ls: 0.04, lh: 1.05, role: 'artist' }),
  T('Paintings 2019–2026', 'Instrument Serif', 76, { italic: true, lh: 1.05, gap: 2, role: 'title' }),
  caps('Galerie Nord · 12.03 – 30.06', 'Inter', 22, 0.3, { weight: 500, gap: 26, c: 'muted' })
]);

/* =====================================================================================================================
   Wedding & invitation
   ===================================================================================================================== */
group('wedding');
add('wd-names', 'Names in script', ['wedding', 'names', 'script', 'invitation'], [
  T('Amelia', 'Pinyon Script', 150, { lh: 1.0, role: 'name1' }),
  T('&', 'Cormorant Garamond', 96, { italic: true, lh: 1.0, c: 'accent', gap: -4, role: 'and' }),
  T('James', 'Pinyon Script', 150, { lh: 1.0, gap: -6, role: 'name2' }),
  caps('September 12, 2026', 'Montserrat', 22, 0.4, { weight: 500, gap: 34, role: 'date' })
], { accent: '#8C6A3F' });
add('wd-classic', 'Classic invitation', ['wedding', 'invitation', 'formal', 'serif'], [
  caps('Together with their families', 'Cormorant Garamond', 22, 0.34, { weight: 600, c: 'muted' }),
  T('Olivia Hart\n& Daniel Reyes', 'Cormorant Garamond', 88, { weight: 500, lh: 1.1, gap: 26, role: 'names' }),
  T('request the pleasure of your company', 'Cormorant Garamond', 36, { italic: true, gap: 24, c: 'muted', role: 'line' }),
  caps('Saturday, the twelfth of September', 'Cormorant Garamond', 24, 0.3, { weight: 600, gap: 24, role: 'date' })
]);
add('wd-save-script', 'Save the date, script', ['wedding', 'save the date', 'script', 'classic'], [
  T('Save the Date', 'Great Vibes', 140, { lh: 1.05, role: 'title' }),
  T('Sofia & Marco', 'Cinzel', 54, { weight: 500, upper: true, ls: 0.22, gap: 10, role: 'names' }),
  T('06 · 06 · 2026', 'Cinzel', 30, { ls: 0.3, gap: 16, c: 'muted', role: 'date' })
]);
add('wd-modern', 'Modern couple', ['wedding', 'modern', 'minimal', 'announcement'], [
  T('Ava + Noah', 'Instrument Serif', 150, { lh: 1.0, role: 'names' }),
  caps('are getting married', 'Inter', 24, 0.3, { weight: 500, gap: 14 }),
  T('10.10.26 | Tuscany', 'Instrument Serif', 46, { italic: true, gap: 20, c: 'muted', role: 'date' })
]);
add('wd-ring', 'Ring frame', ['wedding', 'ring', 'frame', 'script'], [], {
  w: 640, h: 640, accent: '#8C6A3F', after: () => [
    ring(320, 320, 316, { stroke: { c: 'accent', w: 1.5 } }),
    ring(320, 320, 300, { stroke: { c: 'accent', w: 0.75 } }),
    absT('Elena', 'Alex Brush', 110, 0, 170, 640, { lh: 1.0 }),
    absT('&', 'Cormorant Garamond', 54, 0, 280, 640, { italic: true, lh: 1.0, c: 'accent' }),
    absT('Matteo', 'Alex Brush', 110, 0, 336, 640, { lh: 1.0 }),
    absT('21 · 06 · 26', 'Cinzel', 24, 0, 470, 640, { weight: 500, ls: 0.3, lh: 1.2, c: 'muted' })
  ]
});
add('wd-rsvp', 'Kindly reply', ['wedding', 'rsvp', 'invitation', 'script'], [
  T('Kindly reply', 'Allura', 120, { lh: 1.05, role: 'title' }),
  caps('By the first of August', 'Cormorant Garamond', 24, 0.36, { weight: 600, gap: 16 }),
  T('harthouse-wedding.com', 'Cormorant Garamond', 36, { italic: true, gap: 14, c: 'muted', role: 'link' })
]);
add('wd-thank-you', 'Thank you card', ['wedding', 'thank you', 'card', 'script'], [
  T('Thank you', 'Parisienne', 150, { lh: 1.05, role: 'title' }),
  caps('For celebrating with us', 'Montserrat', 22, 0.4, { weight: 500, gap: 34 }),
  T('Emma & Luca', 'Cormorant Garamond', 44, { italic: true, gap: 18, c: 'accent', role: 'names' })
], { accent: '#8C6A3F' });
add('wd-welcome', 'Welcome sign', ['wedding', 'welcome', 'sign', 'script'], [
  T('Welcome', 'Mrs Saint Delafield', 190, { lh: 1.0, role: 'title' }),
  caps('To the wedding of', 'Cormorant Garamond', 24, 0.4, { weight: 600, gap: 6, c: 'muted' }),
  T('Chloe & Samuel', 'Cinzel', 66, { weight: 500, ls: 0.1, gap: 12, role: 'names' })
]);
add('wd-details', 'Ceremony & reception', ['wedding', 'details', 'schedule', 'serif'], [
  caps('Ceremony', 'Cormorant Garamond', 26, 0.42, { weight: 700, c: 'accent' }),
  T('four o’clock in the afternoon', 'Cormorant Garamond', 44, { italic: true, gap: 6 }),
  R(60, 1.5, { c: 'accent', gap: 30 }),
  caps('Reception', 'Cormorant Garamond', 26, 0.42, { weight: 700, gap: 30, c: 'accent' }),
  T('to follow at Villa Rosa', 'Cormorant Garamond', 44, { italic: true, gap: 6 })
], { accent: '#8C6A3F' });
add('wd-engaged', 'We’re engaged', ['wedding', 'engagement', 'announcement', 'script'], [
  T('We’re engaged!', 'Dancing Script', 130, { weight: 700, lh: 1.05, role: 'title' }),
  caps('Isla & Theo · 2026', 'Inter', 24, 0.3, { weight: 600, gap: 16, c: 'muted' })
]);
add('wd-elegant-caps', 'Elegant caps', ['wedding', 'caps', 'formal', 'minimal'], [
  T('Isabella', 'Cormorant Garamond', 84, { weight: 400, upper: true, ls: 0.3, lh: 1.1, role: 'name1' }),
  T('and', 'Cormorant Garamond', 48, { italic: true, gap: 4, c: 'accent', role: 'and' }),
  T('Henry', 'Cormorant Garamond', 84, { weight: 400, upper: true, ls: 0.3, lh: 1.1, gap: 4, role: 'name2' }),
  caps('20 · 09 · 2026 · Lake Como', 'Cinzel', 22, 0.3, { weight: 500, gap: 30, c: 'muted' })
], { accent: '#8C6A3F' });
add('wd-shower', 'Bridal shower', ['wedding', 'shower', 'party', 'script'], [
  T('Bridal Shower', 'Alex Brush', 130, { lh: 1.05, role: 'title' }),
  T('honouring Grace Miller', 'Cormorant Garamond', 42, { italic: true, gap: 10, role: 'name' }),
  caps('Sunday, 3 May · 2 pm', 'Cormorant Garamond', 24, 0.34, { weight: 600, gap: 18, c: 'muted' })
]);

/* =====================================================================================================================
   Monograms & initials
   ===================================================================================================================== */
group('monogram');
add('mo-serif-ring', 'Serif ring', ['monogram', 'initials', 'ring', 'wedding', 'luxury'], [], {
  w: 560, h: 560, after: () => [
    ring(280, 280, 276, { stroke: { c: 'ink', w: 1.5 } }),
    absT('AJ', 'Bodoni Moda', 210, 0, 150, 560, { weight: 400, lh: 1.0, ls: 0.02 }),
    absT('Est. 2026', 'Cormorant Garamond', 26, 0, 378, 560, { weight: 600, upper: true, ls: 0.4, lh: 1.2, c: 'muted' })
  ]
});
add('mo-script-initial', 'Script initial', ['monogram', 'script', 'initial', 'boutique'], [
  T('M', 'Pinyon Script', 300, { lh: 1.0, c: 'accent', role: 'initial' }),
  T('Maison Marlowe', 'Cinzel', 30, { weight: 500, upper: true, ls: 0.44, gap: -10, role: 'name' })
], { accent: '#8C6A3F' });
add('mo-ampersand', 'Initials & ampersand', ['monogram', 'initials', 'ampersand', 'wedding'], [
  ROW([
    T('A', 'Cormorant Garamond', 230, { weight: 500, lh: 1.0, x: 180, w: 230, align: 'right' }),
    T('&', 'Cormorant Garamond', 150, { italic: true, lh: 1.0, x: 420, w: 160, dy: 54, c: 'accent' }),
    T('R', 'Cormorant Garamond', 230, { weight: 500, lh: 1.0, x: 590, w: 230, align: 'left' })
  ])
], { accent: '#8C6A3F' });
add('mo-bar', 'Initials with bar', ['monogram', 'initials', 'minimal', 'cinzel'], [
  ROW([
    T('E', 'Cinzel', 170, { weight: 500, lh: 1.0, x: 200, w: 260, align: 'right' }),
    R(2, 170, { x: 499, c: 'accent', dy: 14 }),
    T('M', 'Cinzel', 170, { weight: 500, lh: 1.0, x: 540, w: 260, align: 'left' })
  ]),
  caps('Studio of interiors', 'Inter', 20, 0.46, { weight: 500, gap: 20, c: 'muted' })
], { accent: '#8C6A3F' });
add('mo-disc', 'Filled disc', ['monogram', 'disc', 'logo', 'bold'], [], {
  w: 520, h: 520, accent: '#1F3A5F', after: () => [
    ring(260, 260, 260, { fill: 'accent' }),
    absT('LS', 'Cinzel', 170, 0, 156, 520, { weight: 500, ls: 0.06, lh: 1.2, c: 'onaccent' })
  ]
});
add('mo-diamond', 'Diamond frame', ['monogram', 'diamond', 'frame', 'initial'], [], {
  w: 560, h: 560, after: () => [
    clean({ t: 'rect', x: 100, y: 100, w: 360, h: 360, stroke: { c: 'ink', w: 2 }, rot: 45 }),
    clean({ t: 'rect', x: 118, y: 118, w: 324, h: 324, stroke: { c: 'ink', w: 0.75 }, rot: 45 }),
    absT('K', 'Playfair Display', 200, 0, 160, 560, { weight: 400, lh: 1.2 })
  ]
});
add('mo-initial-name', 'Initial + script name', ['monogram', 'initial', 'overlap', 'beauty'], [
  T('R', 'Playfair Display', 340, { weight: 900, lh: 1.0, c: 'accent', op: 0.18, role: 'initial' }),
  T('Rosa Bianchi', 'Great Vibes', 120, { lh: 1.0, dy: -260, role: 'name' }),
  caps('Beauty atelier', 'Montserrat', 22, 0.46, { weight: 500, dy: -104, c: 'muted' })
], { accent: '#B0413E', h: 386 });
add('mo-geometric', 'Geometric letters', ['monogram', 'geometric', 'modern', 'logo'], [
  T('ND', 'Unbounded', 180, { weight: 700, ls: -0.04, lh: 1.0, role: 'initials' }),
  caps('North Design', 'Unbounded', 22, 0.4, { weight: 400, gap: 16 })
]);
add('mo-letterpress', 'Letterpress', ['monogram', 'frame', 'stationery', 'classic'], [
  T('C · W', 'Cormorant Garamond', 150, { weight: 600, ls: 0.06, lh: 1.0, role: 'initials' }),
  T('mmxxvi', 'Cormorant Garamond', 30, { italic: true, ls: 0.2, gap: 14, c: 'muted', role: 'year' })
], { pad: 60, w: 720, frame: { c: 'ink', w: 1.5, double: 10, w2: 0.75 } });
add('mo-crest', 'Crest', ['monogram', 'crest', 'heritage', 'ring'], [], {
  w: 600, h: 600, accent: '#1F3A5F', after: () => [
    ring(300, 300, 296, { stroke: { c: 'accent', w: 3 } }),
    ring(300, 300, 186, { stroke: { c: 'accent', w: 1 } }),
    arcText('Halden & Vey', 'Cinzel', 34, 300, 300, 240, 1, { weight: 600, ls: 0.3, c: 'accent' }),
    arcText('London', 'Cinzel', 34, 300, 300, 240, -1, { weight: 600, ls: 0.4, c: 'accent' }),
    absT('H&V', 'Cinzel', 96, 0, 238, 600, { weight: 600, ls: 0.04, lh: 1.2 })
  ]
});
add('mo-lowercase', 'Lowercase mark', ['monogram', 'lowercase', 'italic', 'studio'], [
  T('ao', 'Fraunces', 260, { weight: 800, italic: true, ls: -0.05, lh: 1.0, role: 'initials' }),
  T('atelier oslo', 'Fraunces', 38, { italic: true, gap: -6, c: 'muted', role: 'name' })
]);
add('mo-stacked', 'Stacked initials', ['monogram', 'stacked', 'didone', 'fashion'], [
  T('S', 'Bodoni Moda', 200, { weight: 400, lh: 1.0, role: 'initial1' }),
  R(120, 1.5, { c: 'accent', gap: 16 }),
  T('V', 'Bodoni Moda', 200, { weight: 400, lh: 1.0, gap: 20, role: 'initial2' })
], { accent: '#8C6A3F' });

/* =====================================================================================================================
   Titles for video & thumbnails
   ===================================================================================================================== */
group('video');
add('vd-thumb', 'Thumbnail punch', ['video', 'thumbnail', 'youtube', 'bold', 'challenge'], [
  T('30 days', 'Anton', 250, { upper: true, lh: 0.9, c: 'accent', role: 'headline', shadow: { c: 'rgba(0,0,0,.35)', blur: 0, x: 8, y: 8 } }),
  T('of cold showers', 'Inter', 70, { weight: 900, upper: true, ls: -0.01, gap: 6, role: 'subhead' })
], { accent: '#E5322D' });
add('vd-episode', 'Episode title', ['video', 'episode', 'series', 'podcast'], [
  caps('Ep. 12', 'Inter', 24, 0.2, { weight: 800, c: 'onaccent', lh: 2.25, bg: { c: 'accent', r: 8, p: 22 }, w: 240 }),
  T('The art of\ndoing nothing', 'Bricolage Grotesque', 120, { weight: 800, ls: -0.04, lh: 0.96, gap: 20, role: 'title' })
], { align: 'left', accent: '#4B3FD1' });
add('vd-podcast', 'Podcast cover', ['video', 'podcast', 'audio', 'show'], [
  T('The Quiet Hour', 'Oswald', 112, { weight: 700, upper: true, ls: 0.04, lh: 1.0, role: 'title' }),
  T('a podcast about attention', 'Instrument Serif', 56, { italic: true, gap: 10, c: 'muted', role: 'subtitle' })
]);
add('vd-tutorial', 'How-to', ['video', 'tutorial', 'how to', 'education'], [
  T('How to', 'Inter', 54, { weight: 800, upper: true, ls: 0.16, c: 'accent', role: 'kicker' }),
  T('Edit photos\nlike a pro', 'Inter', 130, { weight: 900, ls: -0.045, lh: 0.94, gap: 6, role: 'title' })
], { accent: '#E0662F' });
add('vd-versus', 'Versus', ['video', 'versus', 'comparison', 'thumbnail'], [
  T('Film', 'Anton', 210, { upper: true, lh: 0.92, role: 'left' }),
  T('vs', 'Playfair Display', 100, { italic: true, lh: 1.0, c: 'accent', gap: 14, role: 'vs' }),
  T('Digital', 'Anton', 210, { upper: true, lh: 0.92, gap: 26, role: 'right' })
], { accent: '#E5322D' });
add('vd-chapter', 'Film chapter', ['video', 'chapter', 'cinematic', 'documentary'], [
  T('Chapter three', 'Cormorant Garamond', 60, { italic: true, c: 'muted', role: 'kicker' }),
  T('The Return', 'Cinzel', 122, { weight: 500, upper: true, ls: 0.1, lh: 1.05, gap: 4, role: 'title' })
]);
add('vd-lower-third', 'Lower third', ['video', 'lower third', 'name', 'interview', 'broadcast'], [
  T('Dr. Lena Okafor', 'Inter', 60, { weight: 700, ls: -0.02, lh: 1.1, x: 44, w: 956, align: 'left', role: 'name' }),
  T('Climate scientist, Oslo', 'Inter', 34, { gap: 6, x: 44, w: 956, align: 'left', c: 'muted', role: 'role' })
], { align: 'left', accent: '#2A5BD7', before: (b) => [clean({ t: 'rect', x: 0, y: 6, w: 10, h: b.h - 12, fill: 'accent' })] });
add('vd-wait', 'Wait for it', ['video', 'reaction', 'comic', 'thumbnail'], [
  T('Wait for it…', 'Bangers', 180, { upper: true, ls: 0.02, lh: 1.0, c: 'accent', stroke: { c: 'ink', w: 6 }, role: 'title' })
], { accent: '#E0662F' });
add('vd-top10', 'Top 10', ['video', 'list', 'top 10', 'travel'], [
  T('Top', 'Inter', 80, { weight: 800, upper: true, ls: 0.12, role: 'kicker' }),
  T('10', 'Anton', 340, { lh: 1.0, gap: 10, c: 'accent', role: 'number' }),
  T('hidden beaches in Portugal', 'Inter', 52, { weight: 700, ls: -0.02, gap: 10, role: 'title' })
], { accent: '#2A8FB8' });
add('vd-cinematic', 'Cinematic title', ['video', 'film', 'cinematic', 'trailer', 'wide'], [
  T('Meridian', 'Montserrat', 104, { weight: 300, upper: true, ls: 0.6, lh: 1.1, role: 'title' }),
  caps('A film by Jonas Eklund', 'Montserrat', 20, 0.5, { weight: 500, gap: 22, c: 'muted' })
]);
add('vd-vlog', 'Vlog', ['video', 'vlog', 'travel', 'lifestyle'], [
  T('a week in\nKyoto', 'Fraunces', 150, { italic: true, weight: 400, lh: 0.95, ls: -0.02, role: 'title' }),
  caps('Vlog 08', 'Inter', 24, 0.4, { weight: 700, gap: 22, c: 'accent' })
], { accent: '#B0413E' });
add('vd-explainer', 'Explainer', ['video', 'explainer', 'science', 'education'], [
  T('Why the sky\nis blue', 'Sora', 120, { weight: 700, ls: -0.035, lh: 1.0, role: 'title' }),
  caps('Explained in 5 minutes', 'Sora', 24, 0.16, { weight: 600, c: 'onaccent', lh: 2.25, bg: { c: 'accent', r: 999, p: 26 }, gap: 24, w: 520 })
], { accent: '#2A5BD7' });

/* =====================================================================================================================
   Social captions
   ===================================================================================================================== */
group('social');
add('so-hiring', 'We’re hiring', ['social', 'hiring', 'job', 'announcement'], [
  T('We’re hiring!', 'DM Serif Display', 136, { lh: 1.0, role: 'headline' }),
  T('Senior product designer · Remote', 'Inter', 34, { weight: 500, gap: 20, role: 'subhead' }),
  caps('Apply via the link in bio', 'Inter', 22, 0.24, { weight: 600, gap: 26, c: 'muted' })
]);
add('so-blog', 'New on the blog', ['social', 'blog', 'article', 'post'], [
  caps('New on the blog', 'Inter', 22, 0.24, { weight: 700, c: 'onaccent', lh: 2.25, bg: { c: 'accent', r: 999, p: 24 }, w: 420 }),
  T('10 rituals for a\nslower morning', 'Fraunces', 96, { weight: 600, lh: 1.02, ls: -0.025, gap: 24, role: 'headline' })
], { accent: '#9A5B2E' });
add('so-tip', 'Tip of the day', ['social', 'tip', 'photography', 'advice'], [
  T('Tip #14', 'Caveat', 86, { weight: 700, c: 'accent', role: 'kicker' }),
  T('Shoot in the hour\nbefore sunset.', 'Inter', 86, { weight: 700, ls: -0.035, lh: 1.04, gap: 4, role: 'headline' })
], { align: 'left', accent: '#E0662F' });
add('so-carousel', 'Carousel cover', ['social', 'carousel', 'cover', 'branding'], [
  T('Swipe →', 'Inter', 26, { weight: 600, c: 'muted', role: 'hint' }),
  T('5 lessons from\nbuilding a brand', 'Inter Tight', 104, { weight: 800, ls: -0.03, lh: 1.0, gap: 22, role: 'headline' }),
  T('@studio.kern', 'JetBrains Mono', 28, { gap: 30, c: 'accent', role: 'handle' })
], { align: 'left', accent: '#4B3FD1' });
add('so-follow', 'Follow along', ['social', 'handle', 'follow', 'profile'], [
  T('Follow along', 'Playfair Display', 96, { italic: true, lh: 1.05, role: 'headline' }),
  T('@maisonardent', 'Inter', 40, { weight: 600, gap: 10, c: 'accent', role: 'handle' })
], { accent: '#B0413E' });
add('so-thread', 'Thread opener', ['social', 'thread', 'opinion', 'creator'], [
  caps('A thread', 'Inter', 22, 0.3, { weight: 700, c: 'muted' }),
  T('on pricing your\ncreative work', 'Instrument Serif', 120, { lh: 1.0, gap: 14, role: 'headline' }),
  T('1/7', 'JetBrains Mono', 30, { gap: 20, c: 'accent', role: 'count' })
], { align: 'left', accent: '#2F7D5B' });
add('so-motivation', 'Monday words', ['social', 'motivation', 'quote', 'serif'], [
  T('Small steps,\nevery day.', 'Playfair Display', 116, { italic: true, lh: 1.05, role: 'headline' }),
  T('monday notes', 'Inter', 28, { weight: 500, gap: 26, c: 'muted', role: 'source' })
]);
add('so-poll', 'This or that', ['social', 'poll', 'engagement', 'question'], [
  T('This or that?', 'Bricolage Grotesque', 124, { weight: 800, ls: -0.04, lh: 1.0, role: 'headline' }),
  T('Linen  ·  Velvet', 'Inter', 52, { weight: 600, ls: -0.01, gap: 22, c: 'accent', role: 'options' })
], { accent: '#E0662F' });
add('so-milestone', 'Milestone', ['social', 'milestone', 'followers', 'thank you'], [
  T('10K', 'Anton', 290, { lh: 0.9, role: 'number' }),
  T('thank you for being here', 'Caveat', 76, { weight: 700, c: 'accent', gap: 0, role: 'note' })
], { accent: '#E5322D' });
add('so-ama', 'Ask me anything', ['social', 'live', 'ama', 'q&a'], [
  T('Ask me\nanything', 'Syne', 130, { weight: 800, lh: 0.94, ls: -0.01, role: 'headline' }),
  caps('Live today · 6 pm', 'Inter', 24, 0.24, { weight: 800, c: 'onaccent', lh: 2.25, bg: { c: 'accent', r: 999, p: 26 }, gap: 30, w: 400 })
], { accent: '#E5322D' });
add('so-recipe', 'Recipe caption', ['social', 'recipe', 'food', 'baking'], [
  T('Sunday\nsourdough', 'Young Serif', 136, { lh: 0.98, role: 'headline' }),
  caps('Prep 30 min · Bake 45 min', 'Inter', 22, 0.24, { weight: 600, gap: 26, c: 'muted' })
], { align: 'left' });
add('so-bts', 'Behind the scenes', ['social', 'behind the scenes', 'fashion', 'handwritten'], [
  T('Behind the scenes', 'Homemade Apple', 76, { lh: 1.3, role: 'headline' }),
  caps('Of our autumn shoot', 'Montserrat', 24, 0.4, { weight: 600, gap: 10, c: 'muted' })
]);

/* =====================================================================================================================
   Calls to action
   ===================================================================================================================== */
group('cta');
add('cta-pill', 'Headline + button', ['cta', 'button', 'start', 'saas'], [
  T('Ready when you are.', 'Inter', 88, { weight: 800, ls: -0.035, lh: 1.05, role: 'headline' }),
  T('Get started', 'Inter', 36, { weight: 700, c: 'onaccent', lh: 2.6, bg: { c: 'accent', r: 999, p: 56 }, gap: 30, w: 420, role: 'button' })
], { accent: '#2A5BD7' });
add('cta-shop', 'Shop now link', ['cta', 'shop', 'link', 'retail'], [
  T('Shop now →', 'Inter', 46, { weight: 800, upper: true, ls: 0.2, lh: 1.3, role: 'link' }),
  R(360, 3, { c: 'accent', gap: 6 })
], { accent: '#E0662F' });
add('cta-book', 'Book a table', ['cta', 'restaurant', 'reservation', 'serif'], [
  T('Book your table', 'Playfair Display', 96, { weight: 700, lh: 1.05, role: 'headline' }),
  T('harthouse.com/reserve', 'Inter', 30, { weight: 500, gap: 18, c: 'accent', role: 'link' })
], { accent: '#7A2E3A' });
add('cta-download', 'Download the app', ['cta', 'app', 'download', 'mobile'], [
  T('Download the app', 'Manrope', 86, { weight: 800, ls: -0.035, lh: 1.05, role: 'headline' }),
  caps('Free on every phone', 'Manrope', 24, 0.2, { weight: 700, c: 'onaccent', lh: 2.5, bg: { c: 'accent', r: 999, p: 34 }, gap: 26, w: 440 })
], { accent: '#2F7D5B' });
add('cta-learn', 'Learn more', ['cta', 'link', 'minimal', 'underline'], [
  T('Learn more →', 'Inter', 46, { weight: 600, u: true, lh: 1.3, role: 'link' })
], { w: 600 });
add('cta-subscribe', 'Newsletter signup', ['cta', 'newsletter', 'email', 'subscribe'], [
  T('Join 40,000 readers', 'Fraunces', 92, { weight: 600, ls: -0.025, lh: 1.05, role: 'headline' }),
  T('One email a week. Unsubscribe any time.', 'Inter', 30, { gap: 16, c: 'muted', role: 'subhead' }),
  caps('Subscribe', 'Inter', 24, 0.26, { weight: 800, c: 'onaccent', lh: 2.6, bg: { c: 'accent', r: 999, p: 44 }, gap: 30, w: 340 })
], { accent: '#B0413E' });
add('cta-reserve', 'Reserve yours', ['cta', 'luxury', 'limited', 'reserve'], [
  T('Reserve yours', 'Cormorant Garamond', 110, { italic: true, weight: 500, lh: 1.05, role: 'headline' }),
  R(80, 1.5, { c: 'accent', gap: 24 }),
  caps('Only fifty available', 'Cormorant Garamond', 24, 0.44, { weight: 600, gap: 24 })
], { accent: '#8C6A3F' });
add('cta-call', 'Call us', ['cta', 'phone', 'local', 'service'], [
  T('Call us today', 'Oswald', 104, { weight: 600, upper: true, ls: 0.02, lh: 1.05, role: 'headline' }),
  T('+1 (555) 014-2026', 'Inter', 64, { weight: 700, ls: -0.02, gap: 10, c: 'accent', role: 'phone' })
], { accent: '#2A5BD7' });
add('cta-visit', 'Visit us', ['cta', 'store', 'address', 'script'], [
  T('Visit us', 'Great Vibes', 140, { lh: 1.05, role: 'headline' }),
  caps('12 Harbour Street · Open daily', 'Montserrat', 22, 0.34, { weight: 600, gap: 10 })
]);
add('cta-scan', 'Scan to order', ['cta', 'qr', 'menu', 'order'], [
  T('Scan to order', 'Space Grotesk', 86, { weight: 700, ls: -0.03, lh: 1.05, role: 'headline' }),
  T('No app, no waiting. Just point your camera', 'Space Grotesk', 30, { gap: 14, c: 'muted', role: 'subhead' })
]);
add('cta-double', 'Two buttons', ['cta', 'buttons', 'saas', 'pricing'], [
  T('Try it free for 30 days', 'Inter', 72, { weight: 800, ls: -0.035, lh: 1.1, role: 'headline' }),
  ROW([
    T('Start free trial', 'Inter', 30, { weight: 700, x: 130, w: 360, lh: 1.0, dy: 32, c: 'onaccent' }),
    T('See pricing', 'Inter', 30, { weight: 700, x: 510, w: 360, lh: 1.0, dy: 32 })
  ], { gap: 34 }),
  G(32)
], { accent: '#4B3FD1', before: (b) => [clean({ t: 'pill', x: 130, y: b.h - 94, w: 360, h: 94, fill: 'accent', r: 999 }), clean({ t: 'pill', x: 510, y: b.h - 94, w: 360, h: 94, stroke: { c: 'ink', w: 2.5 }, r: 999 })] });
add('cta-apply', 'Apply now', ['cta', 'apply', 'deadline', 'education'], [
  T('Applications close 30 June', 'Inter', 36, { weight: 500, c: 'muted', role: 'subhead' }),
  T('Apply now →', 'Inter Tight', 120, { weight: 800, ls: -0.04, lh: 1.05, gap: 8, role: 'headline' })
]);

/* =====================================================================================================================
   Lists & steps
   ===================================================================================================================== */
group('lists');
const rowsNum = (rows, numFont, numSize, textFont, textSize, o) => {
  const out = [];
  rows.forEach((r, i) => out.push(ROW([
    T(r[0], numFont, numSize, Object.assign({ x: 0, w: o.nw || 120, align: 'left', c: 'accent', weight: o.nweight || 600 }, o.num || {})),
    T(r[1], textFont, textSize, Object.assign({ x: o.tx || 130, w: 1000 - (o.tx || 130), align: 'left', weight: o.tweight || 500, dy: o.tdy || 0 }, o.txt || {}))
  ], { gap: i ? (o.gap || 26) : (o.first || 36) })));
  return out;
};
add('ls-numbered', 'How it works', ['list', 'steps', 'how it works', 'onboarding'], [
  T('How it works', 'Inter', 80, { weight: 800, ls: -0.035, lh: 1.05, role: 'headline' })
].concat(rowsNum([['01', 'Choose a plan that fits'], ['02', 'Tell us about your space'], ['03', 'We deliver within a week']], 'JetBrains Mono', 40, 'Inter', 46, { tdy: -4 })), { align: 'left', accent: '#2A5BD7' });
add('ls-bullets', 'Checklist', ['list', 'checklist', 'bullets', 'benefits'], [
  T('What’s included', 'Fraunces', 80, { weight: 600, ls: -0.02, lh: 1.05, role: 'headline' }),
  ROW([R(22, 22, { shape: 'ellipse', x: 0, dy: 14, c: 'accent' }), T('Daily housekeeping', 'Inter', 42, { x: 56, w: 944, align: 'left', weight: 500 })], { gap: 36 }),
  ROW([R(22, 22, { shape: 'ellipse', x: 0, dy: 14, c: 'accent' }), T('Breakfast on the terrace', 'Inter', 42, { x: 56, w: 944, align: 'left', weight: 500 })], { gap: 20 }),
  ROW([R(22, 22, { shape: 'ellipse', x: 0, dy: 14, c: 'accent' }), T('Late checkout until 2 pm', 'Inter', 42, { x: 56, w: 944, align: 'left', weight: 500 })], { gap: 20 })
], { align: 'left', accent: '#2F7D5B' });
add('ls-steps-row', 'Three steps', ['list', 'steps', 'process', 'columns'], [
  ROW([
    T('1', 'Fraunces', 150, { weight: 300, lh: 1.0, x: 0, w: 300, align: 'left', c: 'accent' }),
    T('2', 'Fraunces', 150, { weight: 300, lh: 1.0, x: 350, w: 300, align: 'left', c: 'accent' }),
    T('3', 'Fraunces', 150, { weight: 300, lh: 1.0, x: 700, w: 300, align: 'left', c: 'accent' })
  ]),
  ROW([
    T('Plan', 'Inter', 40, { weight: 700, x: 0, w: 300, align: 'left' }),
    T('Make', 'Inter', 40, { weight: 700, x: 350, w: 300, align: 'left' }),
    T('Share', 'Inter', 40, { weight: 700, x: 700, w: 300, align: 'left' })
  ], { gap: 10 }),
  ROW([
    T('Sketch the idea\non paper first.', 'Inter', 26, { lh: 1.4, x: 0, w: 300, align: 'left', c: 'muted' }),
    T('Build it in an\nafternoon.', 'Inter', 26, { lh: 1.4, x: 350, w: 300, align: 'left', c: 'muted' }),
    T('Send it to the\npeople who care.', 'Inter', 26, { lh: 1.4, x: 700, w: 300, align: 'left', c: 'muted' })
  ], { gap: 10 })
], { align: 'left', accent: '#E0662F' });
add('ls-agenda', 'Agenda', ['list', 'agenda', 'meeting', 'schedule'], [
  T('Agenda', 'Inter', 84, { weight: 800, ls: -0.035, lh: 1.05, role: 'headline' }),
  R(1000, 1.5, { c: 'ink', gap: 22 })
].concat(rowsNum([['09:30', 'Welcome & coffee'], ['10:00', 'Keynote: the next decade'], ['11:15', 'Workshops in three rooms'], ['13:00', 'Lunch on the roof']], 'Inter', 32, 'Inter', 32, { nw: 180, tx: 200, gap: 20, first: 26, num: { weight: 700 } })), { align: 'left', accent: '#4B3FD1' });
add('ls-top5', 'Top five', ['list', 'top 5', 'books', 'editorial'], [
  T('Five books for\nthe summer', 'Libre Caslon Text', 84, { lh: 1.05, role: 'headline' })
].concat(rowsNum([['1.', 'The Salt Orchard'], ['2.', 'A Year of Small Rooms'], ['3.', 'Northern Lights, Southern Seas'], ['4.', 'The Cartographer’s Daughter'], ['5.', 'Notes on Leaving']], 'Libre Caslon Text', 38, 'Libre Caslon Text', 38, { nw: 70, tx: 80, gap: 14, first: 30, num: { weight: 700 }, txt: { italic: true, weight: 400 } })), { align: 'left', accent: '#B0413E' });
add('ls-dos', 'Do and don’t', ['list', 'do', 'dont', 'guide', 'columns'], [
  ROW([caps('Do', 'Inter', 26, 0.3, { weight: 800, x: 0, w: 460, align: 'left', c: 'accent' }), caps('Don’t', 'Inter', 26, 0.3, { weight: 800, x: 540, w: 460, align: 'left', c: 'muted' })]),
  ROW([
    T('Use one typeface\nKeep generous margins\nAlign to a grid', 'Inter', 36, { lh: 1.5, x: 0, w: 460, align: 'left', weight: 500 }),
    T('Stretch letters\nCentre everything\nUse six colours', 'Inter', 36, { lh: 1.5, x: 540, w: 460, align: 'left', c: 'muted' })
  ], { gap: 18 })
], { align: 'left', accent: '#2F7D5B', after: (b) => [clean({ t: 'rect', x: 500, y: 0, w: 1.5, h: b.h, fill: 'ink', op: 0.25 })] });
add('ls-features', 'Feature grid', ['list', 'features', 'product', 'grid'], [
  caps('Everything included', 'Inter', 24, 0.28, { weight: 700, c: 'accent' }),
  ROW([T('Unlimited projects', 'Inter', 36, { weight: 600, x: 0, w: 480, align: 'left' }), T('Offline mode', 'Inter', 36, { weight: 600, x: 520, w: 480, align: 'left' })], { gap: 30 }),
  ROW([T('Version history', 'Inter', 36, { weight: 600, x: 0, w: 480, align: 'left' }), T('Brand kits', 'Inter', 36, { weight: 600, x: 520, w: 480, align: 'left' })], { gap: 22 }),
  ROW([T('Private by default', 'Inter', 36, { weight: 600, x: 0, w: 480, align: 'left' }), T('Priority support', 'Inter', 36, { weight: 600, x: 520, w: 480, align: 'left' })], { gap: 22 })
], { align: 'left', accent: '#2A5BD7' });
add('ls-timeline', 'Timeline', ['list', 'timeline', 'history', 'about'], [
  T('Our story', 'Playfair Display', 84, { weight: 700, lh: 1.05, role: 'headline' })
].concat(rowsNum([['2014', 'Founded in a garage in Porto'], ['2018', 'First store on Rua das Flores'], ['2022', 'B Corp certified'], ['2026', 'Twelve stores, one promise']], 'Playfair Display', 40, 'Inter', 32, { nw: 160, tx: 180, gap: 20, first: 30, num: { weight: 700 }, tdy: 4 })), { align: 'left', accent: '#8C6A3F' });
add('ls-ingredients', 'Ingredients', ['list', 'recipe', 'ingredients', 'food', 'script'], [
  T('Ingredients', 'Dancing Script', 100, { weight: 700, lh: 1.1, c: 'accent', role: 'headline' }),
  T('2 cups strong flour\n1 tsp sea salt\n¾ cup warm water\n1 spoon of patience', 'Lora', 40, { lh: 1.5, gap: 18, role: 'list' })
], { accent: '#9A5B2E' });
add('ls-packing', 'Weekend essentials', ['list', 'packing', 'travel', 'editorial'], [
  caps('Weekend essentials', 'Inter', 24, 0.3, { weight: 700 }),
  T('· a linen shirt\n· the film camera\n· one good paperback\n· nowhere to be', 'Newsreader', 52, { italic: true, lh: 1.3, gap: 26, role: 'list' })
], { align: 'left' });
add('ls-roman', 'Roman numerals', ['list', 'roman', 'principles', 'classic'], [
  T('I. Listen', 'Cormorant Garamond', 76, { weight: 500, lh: 1.15 }),
  T('II. Sketch', 'Cormorant Garamond', 76, { weight: 500, lh: 1.15, gap: 6 }),
  T('III. Build', 'Cormorant Garamond', 76, { weight: 500, lh: 1.15, gap: 6 }),
  caps('Our method', 'Cormorant Garamond', 24, 0.44, { weight: 700, gap: 26, c: 'muted' })
]);
add('ls-pros', 'Why choose us', ['list', 'reasons', 'business', 'numbers'], [
  T('Three reasons\nto switch', 'Space Grotesk', 90, { weight: 700, ls: -0.03, lh: 1.0, role: 'headline' })
].concat(rowsNum([['→', 'Half the price of the big banks'], ['→', 'Real people answer the phone'], ['→', 'Move your account in a day']], 'Space Grotesk', 36, 'Space Grotesk', 36, { nw: 60, tx: 70, gap: 16, first: 34, num: { weight: 700 } })), { align: 'left', accent: '#2F7D5B' });

/* =====================================================================================================================
   Menus & price lists
   ===================================================================================================================== */
group('menus');
const item = (name, price, o) => ROW([
  T(name, o.font, o.size, Object.assign({ x: 0, w: 1000 - (o.pw || 200), align: 'left', weight: o.weight || 500 }, o.name || {})),
  T(price, o.pfont || o.font, o.size, Object.assign({ x: 1000 - (o.pw || 200), w: o.pw || 200, align: 'right', weight: o.pweight || o.weight || 500 }, o.price || {}))
], { gap: o.gap == null ? 18 : o.gap });
add('menu-classic', 'Classic menu', ['menu', 'restaurant', 'dinner', 'serif'], [
  T('Menu', 'Cinzel', 70, { weight: 500, upper: true, ls: 0.4, lh: 1.1, role: 'title' }),
  R(1000, 1, { c: 'ink', gap: 20, op: 0.4 }),
  item('Burrata, heirloom tomato', '14', { font: 'Cormorant Garamond', size: 44, weight: 600, gap: 30 }),
  T('basil oil, aged balsamic', 'Cormorant Garamond', 30, { italic: true, align: 'left', c: 'muted' }),
  item('Wild turbot, brown butter', '32', { font: 'Cormorant Garamond', size: 44, weight: 600, gap: 22 }),
  T('samphire, Jersey royals', 'Cormorant Garamond', 30, { italic: true, align: 'left', c: 'muted' }),
  item('Dark chocolate tart', '11', { font: 'Cormorant Garamond', size: 44, weight: 600, gap: 22 }),
  T('crème fraîche, sea salt', 'Cormorant Garamond', 30, { italic: true, align: 'left', c: 'muted' })
]);
add('menu-coffee', 'Coffee board', ['menu', 'coffee', 'cafe', 'board'], [
  T('Coffee', 'Young Serif', 120, { lh: 1.0, role: 'title' }),
  item('Espresso', '3.00', { font: 'Inter', size: 38, gap: 32 }),
  item('Flat white', '4.20', { font: 'Inter', size: 38 }),
  item('Pour-over, single origin', '5.50', { font: 'Inter', size: 38 }),
  item('Cardamom latte', '4.80', { font: 'Inter', size: 38 })
], { align: 'left', accent: '#9A5B2E' });
add('menu-cocktails', 'Cocktails', ['menu', 'cocktails', 'bar', 'elegant'], [
  T('Cocktails', 'Playfair Display', 110, { italic: true, lh: 1.0, role: 'title' }),
  caps('Negroni bianco', 'Inter', 28, 0.24, { weight: 700, gap: 34 }),
  T('gin, bianco vermouth, gentian · 13', 'Playfair Display', 32, { italic: true, gap: 4, c: 'muted' }),
  caps('Smoke & honey', 'Inter', 28, 0.24, { weight: 700, gap: 26 }),
  T('mezcal, lemon, wildflower honey · 14', 'Playfair Display', 32, { italic: true, gap: 4, c: 'muted' }),
  caps('Garden spritz', 'Inter', 28, 0.24, { weight: 700, gap: 26 }),
  T('elderflower, cucumber, sparkling wine · 12', 'Playfair Display', 32, { italic: true, gap: 4, c: 'muted' })
]);
add('menu-tasting', 'Tasting menu', ['menu', 'tasting', 'fine dining', 'luxury'], [
  caps('Tasting menu', 'Cormorant Garamond', 26, 0.5, { weight: 600, c: 'muted' }),
  T('Oyster · cucumber · dill', 'Cormorant Garamond', 44, { italic: true, gap: 30 }),
  T('Celeriac · black truffle', 'Cormorant Garamond', 44, { italic: true, gap: 12 }),
  T('Lamb · wild garlic · morels', 'Cormorant Garamond', 44, { italic: true, gap: 12 }),
  T('Rhubarb · buttermilk', 'Cormorant Garamond', 44, { italic: true, gap: 12 }),
  R(50, 1.5, { c: 'accent', gap: 30 }),
  caps('€95 per guest', 'Cinzel', 24, 0.34, { weight: 600, gap: 26 })
], { accent: '#8C6A3F' });
add('menu-salon', 'Salon price list', ['menu', 'price list', 'salon', 'beauty', 'services'], [
  T('Price list', 'Bodoni Moda', 104, { weight: 400, lh: 1.0, role: 'title' }),
  item('Cut & finish', '65', { font: 'Montserrat', size: 32, gap: 36, pw: 160 }),
  item('Colour, full head', '120', { font: 'Montserrat', size: 32, pw: 160 }),
  item('Balayage', '180', { font: 'Montserrat', size: 32, pw: 160 }),
  item('Blow-dry', '40', { font: 'Montserrat', size: 32, pw: 160 })
], { align: 'left' });
add('menu-specials', 'Today’s specials', ['menu', 'specials', 'board', 'handwritten', 'cafe'], [
  T('Today’s specials', 'Caveat', 104, { weight: 700, lh: 1.05, c: 'accent', role: 'title' }),
  item('Pumpkin & sage soup', '7', { font: 'Caveat', size: 56, gap: 20, pw: 120 }),
  item('Fish of the day', 'MP', { font: 'Caveat', size: 56, gap: 6, pw: 120 }),
  item('Plum crumble', '6', { font: 'Caveat', size: 56, gap: 6, pw: 120 })
], { align: 'left', accent: '#E0662F' });
add('menu-wine', 'Wine by the glass', ['menu', 'wine', 'bar', 'list'], [
  caps('By the glass', 'Inter', 26, 0.36, { weight: 700, c: 'accent' }),
  item('Albariño', '9', { font: 'Fraunces', size: 44, gap: 28, pw: 120 }),
  T('Rías Baixas, Spain', 'Fraunces', 28, { italic: true, align: 'left', c: 'muted' }),
  item('Pinot noir', '12', { font: 'Fraunces', size: 44, gap: 20, pw: 120 }),
  T('Central Otago, New Zealand', 'Fraunces', 28, { italic: true, align: 'left', c: 'muted' }),
  item('Grüner veltliner', '10', { font: 'Fraunces', size: 44, gap: 20, pw: 120 }),
  T('Kamptal, Austria', 'Fraunces', 28, { italic: true, align: 'left', c: 'muted' })
], { align: 'left', accent: '#7A2E3A' });
add('menu-bakery', 'Bakery', ['menu', 'bakery', 'bread', 'friendly'], [
  T('Fresh from\nthe oven', 'Fraunces', 100, { weight: 700, lh: 1.0, ls: -0.02, role: 'title' }),
  item('Country loaf', '6.50', { font: 'Inter', size: 34, gap: 30 }),
  item('Cardamom bun', '3.80', { font: 'Inter', size: 34 }),
  item('Almond croissant', '4.20', { font: 'Inter', size: 34 })
], { align: 'left', accent: '#9A5B2E' });
add('menu-spa', 'Treatments', ['menu', 'spa', 'wellness', 'price list'], [
  T('Treatments', 'Cormorant Garamond', 100, { weight: 400, lh: 1.05, role: 'title' }),
  item('Signature massage · 60 min', '120', { font: 'Cormorant Garamond', size: 40, weight: 600, gap: 30, pw: 140 }),
  item('Hot stone ritual · 90 min', '165', { font: 'Cormorant Garamond', size: 40, weight: 600, pw: 140 }),
  item('Facial renewal · 75 min', '140', { font: 'Cormorant Garamond', size: 40, weight: 600, pw: 140 })
], { align: 'left' });
add('menu-brunch', 'Brunch', ['menu', 'brunch', 'weekend', 'cafe'], [
  T('Brunch', 'Fraunces', 140, { weight: 800, italic: true, ls: -0.03, lh: 1.0, role: 'title' }),
  caps('Sat & Sun · 9–15', 'Inter', 24, 0.3, { weight: 700, gap: 6, c: 'accent' }),
  T('Shakshuka · Ricotta pancakes\nAvocado on rye · Eggs royale', 'Inter', 36, { weight: 500, lh: 1.5, gap: 26, role: 'list' })
], { accent: '#E0662F' });
add('menu-two-col', 'Starters & mains', ['menu', 'columns', 'restaurant', 'list'], [
  ROW([caps('Starters', 'Inter', 24, 0.3, { weight: 700, x: 0, w: 470, align: 'left', c: 'accent' }), caps('Mains', 'Inter', 24, 0.3, { weight: 700, x: 530, w: 470, align: 'left', c: 'accent' })]),
  ROW([
    T('Soup of the day\nCrab on toast\nBeetroot salad', 'Newsreader', 40, { lh: 1.45, x: 0, w: 470, align: 'left' }),
    T('Roast chicken\nMushroom risotto\nSea bass, fennel', 'Newsreader', 40, { lh: 1.45, x: 530, w: 470, align: 'left' })
  ], { gap: 20 })
], { align: 'left', accent: '#2F7D5B' });
add('menu-juice', 'Cold-pressed', ['menu', 'juice', 'health', 'modern'], [
  T('Cold-pressed', 'Outfit', 104, { weight: 700, ls: -0.035, lh: 1.0, role: 'title' }),
  item('Green: kale, apple, lime', '7', { font: 'Outfit', size: 36, gap: 32, pw: 100, weight: 400 }),
  item('Sunrise: carrot, orange, ginger', '7', { font: 'Outfit', size: 36, pw: 100, weight: 400 }),
  item('Beet: beetroot, berry, mint', '8', { font: 'Outfit', size: 36, pw: 100, weight: 400 })
], { align: 'left', accent: '#2F7D5B' });

/* =====================================================================================================================
   Signatures & sign-offs
   ===================================================================================================================== */
group('signoffs');
add('sg-warmly', 'Warmly, founder', ['signature', 'sign-off', 'letter', 'founder'], [
  T('Warmly,', 'Cormorant Garamond', 56, { italic: true, role: 'closing' }),
  T('Eleanor Vance', 'Mrs Saint Delafield', 130, { lh: 1.1, gap: 26, role: 'signature' }),
  caps('Founder, Maison Ardent', 'Inter', 20, 0.28, { weight: 600, gap: 10, c: 'muted' })
], { align: 'left' });
add('sg-love', 'With love', ['signature', 'card', 'love', 'script'], [
  T('With love,', 'Great Vibes', 110, { lh: 1.1, role: 'closing' }),
  T('Mia & the team', 'Inter', 32, { weight: 500, gap: 6, c: 'muted', role: 'name' })
]);
add('sg-best', 'Business sign-off', ['signature', 'business', 'email', 'corporate'], [
  T('Best regards,', 'Inter', 32, { c: 'muted', role: 'closing' }),
  T('Daniel Kim', 'Inter', 50, { weight: 700, ls: -0.02, gap: 14, role: 'name' }),
  T('Head of Partnerships · Northwind Capital', 'Inter', 26, { gap: 4, c: 'muted', role: 'role' }),
  R(120, 3, { c: 'accent', gap: 26 })
], { align: 'left', accent: '#2A5BD7' });
add('sg-signature-line', 'Signature line', ['signature', 'contract', 'certificate', 'line'], [
  T('Jonas Eklund', 'Homemade Apple', 76, { lh: 1.3, role: 'signature' }),
  R(460, 1.5, { c: 'ink', gap: 6 }),
  caps('Jonas Eklund, Director', 'Inter', 20, 0.26, { weight: 600, gap: 16, c: 'muted' })
]);
add('sg-yours', 'Yours truly', ['signature', 'letter', 'script', 'personal'], [
  T('Yours truly,', 'Allura', 90, { lh: 1.1, c: 'muted', role: 'closing' }),
  T('Olivia', 'Allura', 150, { lh: 1.0, role: 'signature' })
], { align: 'left' });
add('sg-team-thanks', 'From all of us', ['signature', 'thank you', 'team', 'hotel'], [
  T('Thank you', 'Fraunces', 110, { italic: true, weight: 400, lh: 1.05, role: 'title' }),
  T('From all of us at Lumen Hotel', 'Fraunces', 36, { gap: 10, c: 'muted', role: 'from' })
]);
add('sg-cheers', 'Cheers', ['signature', 'casual', 'newsletter', 'brush'], [
  T('Cheers!', 'Kaushan Script', 130, { lh: 1.1, c: 'accent', role: 'closing' }),
  T('see you next week', 'Inter', 32, { gap: 4, c: 'muted', role: 'note' })
], { accent: '#E0662F' });
add('sg-ps', 'P.S. note', ['signature', 'ps', 'letter', 'offer'], [
  T('P.S.', 'Playfair Display', 72, { weight: 700, italic: true, c: 'accent', role: 'ps' }),
  T('Your first coffee is on us.', 'Playfair Display', 56, { italic: true, gap: 4, role: 'note' })
], { align: 'left', accent: '#B0413E' });
add('sg-ceo', 'CEO letter', ['signature', 'ceo', 'annual report', 'formal'], [
  T('Sincerely,', 'Libre Baskerville', 34, { italic: true, c: 'muted', role: 'closing' }),
  T('Amara Osei', 'Pinyon Script', 110, { lh: 1.1, gap: 6, role: 'signature' }),
  caps('Chief Executive Officer', 'Libre Baskerville', 20, 0.3, { gap: 6 })
], { align: 'left' });
add('sg-xo', 'xo', ['signature', 'xo', 'cute', 'script'], [
  T('xo, Sophie', 'Sacramento', 150, { lh: 1.1, role: 'signature' })
]);
add('sg-until', 'Until next time', ['signature', 'newsletter', 'brush', 'journal'], [
  T('Until next time', 'Mr Dafoe', 110, { lh: 1.15, role: 'closing' }),
  caps('The Orchard Journal', 'Inter', 22, 0.36, { weight: 600, gap: 6, c: 'muted' })
]);
add('sg-studio', 'Made by', ['signature', 'credit', 'studio', 'footer'], [
  T('Made with care by', 'Inter', 28, { c: 'muted', role: 'line' }),
  T('Studio Kern', 'Inter', 70, { weight: 800, ls: -0.035, lh: 1.1, gap: 4, role: 'name' }),
  T('studiokern.design', 'JetBrains Mono', 26, { gap: 8, c: 'accent', role: 'link' })
], { accent: '#4B3FD1' });

/* =====================================================================================================================
   Holiday & seasonal
   ===================================================================================================================== */
group('seasonal');
add('hs-christmas', 'Merry Christmas', ['holiday', 'christmas', 'winter', 'script', 'card'], [
  T('Merry\nChristmas', 'Great Vibes', 150, { lh: 0.95, c: 'accent', role: 'title' }),
  caps('& a happy new year', 'Cinzel', 30, 0.34, { weight: 500, gap: 30 })
], { accent: '#A3242B' });
add('hs-new-year', 'Happy new year', ['holiday', 'new year', 'party', 'elegant'], [
  T('2027', 'Bodoni Moda', 280, { weight: 400, lh: 0.95, ls: 0.01, role: 'year' }),
  caps('Happy new year', 'Inter', 28, 0.56, { weight: 600, gap: 18 })
]);
add('hs-diwali', 'Happy Diwali', ['holiday', 'diwali', 'festival', 'india', 'hindi'], [
  T('शुभ दीपावली', 'Tiro Devanagari Hindi', 120, { lh: 1.35, c: 'accent', role: 'title' }),
  T('Happy Diwali', 'Playfair Display', 64, { italic: true, gap: 4, role: 'title2' }),
  caps('May your home be full of light', 'Inter', 22, 0.28, { weight: 600, gap: 22, c: 'muted' })
], { accent: '#C2541B' });
add('hs-eid', 'Eid Mubarak', ['holiday', 'eid', 'ramadan', 'arabic'], [
  T('عيد مبارك', 'Amiri', 140, { weight: 700, lh: 1.4, c: 'accent', role: 'title' }),
  T('Eid Mubarak', 'Cormorant Garamond', 70, { weight: 500, upper: true, ls: 0.2, lh: 1.1, gap: 0, role: 'title2' }),
  caps('Wishing you peace and joy', 'Cormorant Garamond', 24, 0.34, { weight: 600, gap: 18, c: 'muted' })
], { accent: '#1F6B5C' });
add('hs-halloween', 'Spooky season', ['holiday', 'halloween', 'october', 'party'], [
  T('Spooky\nseason', 'Creepster', 160, { lh: 0.95, c: 'accent', role: 'title' }),
  caps('Oct 31 · costume party', 'Inter', 26, 0.3, { weight: 800, gap: 26 })
], { accent: '#E06A1B' });
add('hs-valentine', 'Be mine', ['holiday', 'valentine', 'love', 'script'], [
  T('Be mine', 'Great Vibes', 170, { lh: 1.05, c: 'accent', role: 'title' }),
  caps('14 · 02', 'Cinzel', 30, 0.4, { weight: 500, gap: 12 })
], { accent: '#C2304A' });
add('hs-easter', 'Happy Easter', ['holiday', 'easter', 'spring', 'brunch'], [
  T('Happy Easter', 'Dancing Script', 130, { weight: 700, lh: 1.1, c: 'accent', role: 'title' }),
  caps('Brunch · egg hunt · 10 am', 'Inter', 24, 0.3, { weight: 600, gap: 26 })
], { accent: '#6C8F3A' });
add('hs-summer', 'Hello summer', ['seasonal', 'summer', 'beach', 'fun'], [
  T('Hello\nSummer', 'Pacifico', 140, { lh: 1.1, c: 'accent', role: 'title' }),
  caps('Season of sun', 'Inter', 24, 0.42, { weight: 700, gap: 22 })
], { accent: '#E0662F' });
add('hs-autumn', 'Autumn edit', ['seasonal', 'autumn', 'fall', 'fashion'], [
  T('Autumn\nEdit', 'Fraunces', 170, { weight: 300, italic: true, lh: 0.92, ls: -0.02, role: 'title' }),
  caps('New arrivals', 'Inter', 24, 0.42, { weight: 600, gap: 26, c: 'accent' })
], { accent: '#9A5B2E' });
add('hs-winter-sale', 'Winter sale', ['seasonal', 'winter', 'sale', 'bold'], [
  T('Winter\nsale', 'Bebas Neue', 220, { upper: true, lh: 0.88, ls: 0.01, role: 'title' }),
  caps('−40% storewide', 'Inter', 28, 0.2, { weight: 800, c: 'onaccent', lh: 2.25, bg: { c: 'accent', r: 0, p: 26 }, gap: 20, w: 420 })
], { accent: '#2A5BD7' });
add('hs-lunar', 'Lunar new year', ['holiday', 'lunar new year', 'spring festival', 'elegant'], [
  T('Happy Lunar New Year', 'Cinzel', 64, { weight: 600, ls: 0.08, lh: 1.1, c: 'accent', role: 'title' }),
  T('Year of the Horse · 2026', 'Cormorant Garamond', 44, { italic: true, gap: 14, role: 'subtitle' })
], { accent: '#B3202A' });
add('hs-thanksgiving', 'Give thanks', ['holiday', 'thanksgiving', 'autumn', 'script'], [
  T('Give thanks', 'Allura', 150, { lh: 1.1, c: 'accent', role: 'title' }),
  caps('Thursday 26 November', 'Cinzel', 24, 0.3, { weight: 500, gap: 12 })
], { accent: '#9A5B2E' });
add('hs-holi', 'Happy Holi', ['holiday', 'holi', 'festival', 'india', 'colour'], [
  T('Happy Holi', 'Baloo 2', 150, { weight: 800, ls: -0.02, lh: 1.05, c: 'accent', role: 'title' }),
  T('होली की शुभकामनाएँ', 'Baloo 2', 60, { weight: 600, lh: 1.4, gap: 0, role: 'title2' })
], { accent: '#D6336C' });
add('hs-mothers', 'For mum', ['holiday', 'mothers day', 'card', 'serif'], [
  caps('Happy mother’s day', 'Inter', 22, 0.36, { weight: 600, c: 'muted' }),
  T('For the one who\nmade us brave', 'Playfair Display', 84, { italic: true, lh: 1.1, gap: 18, role: 'title' })
], { accent: '#C2304A' });

/* =====================================================================================================================
   Multilingual-friendly
   ===================================================================================================================== */
group('multilingual');
add('ml-namaste', 'Namaste', ['multilingual', 'hindi', 'devanagari', 'welcome', 'yoga'], [
  T('नमस्ते', 'Tiro Devanagari Hindi', 200, { lh: 1.3, role: 'title' }),
  caps('Welcome', 'Inter', 26, 0.56, { weight: 600, gap: 0, c: 'muted' })
]);
add('ml-new-beginning', 'Nayi shuruaat', ['multilingual', 'hindi', 'devanagari', 'headline', 'serif'], [
  T('नई शुरुआत', 'Rozha One', 170, { lh: 1.3, role: 'title' }),
  T('A new beginning', 'Playfair Display', 54, { italic: true, gap: 0, c: 'muted', role: 'translation' })
]);
add('ml-maha-sale', 'Maha sale', ['multilingual', 'hindi', 'sale', 'devanagari', 'bold'], [
  T('महा सेल', 'Yatra One', 200, { lh: 1.3, c: 'accent', role: 'title' }),
  T('Mega sale · 50% off', 'Poppins', 44, { weight: 700, upper: true, ls: 0.06, gap: 0, role: 'offer' })
], { accent: '#D7261E' });
add('ml-mela', 'Diwali mela', ['multilingual', 'hindi', 'event', 'festival', 'bilingual'], [
  T('दीवाली मेला', 'Baloo 2', 130, { weight: 800, lh: 1.35, c: 'accent', role: 'title' }),
  T('Diwali Mela · 2 Nov · Community Hall', 'Poppins', 32, { weight: 400, gap: 4, role: 'meta' })
], { accent: '#C2541B' });
add('ml-dual-poppins', 'Shubh aarambh', ['multilingual', 'hindi', 'bilingual', 'launch'], [
  T('शुभ आरंभ', 'Poppins', 110, { weight: 700, lh: 1.4, role: 'title' }),
  T('Shubh Aarambh', 'Poppins', 44, { weight: 400, ls: 0.04, gap: 0, c: 'muted', role: 'transliteration' })
]);
add('ml-quote-hindi', 'Hindi quote', ['multilingual', 'hindi', 'quote', 'serif'], [
  T('“कर्म ही पूजा है”', 'Noto Serif Devanagari', 92, { weight: 500, lh: 1.4, role: 'quote' }),
  T('Work is worship', 'Cormorant Garamond', 48, { italic: true, gap: 6, c: 'muted', role: 'translation' })
]);
add('ml-mukta-info', 'Bilingual notice', ['multilingual', 'hindi', 'notice', 'information', 'bilingual'], [
  T('आज खुला है', 'Mukta', 120, { weight: 700, lh: 1.35, role: 'title' }),
  T('Open today · 9 am – 9 pm', 'Mukta', 40, { gap: 0, c: 'muted', role: 'translation' })
]);
add('ml-arabic', 'Marhaba', ['multilingual', 'arabic', 'welcome', 'rtl'], [
  T('مرحبا', 'Amiri', 200, { weight: 700, lh: 1.35, role: 'title' }),
  caps('Marhaba · Welcome', 'Inter', 24, 0.4, { weight: 600, gap: 30, c: 'muted' })
]);
add('ml-arabic-modern', 'Arabic modern', ['multilingual', 'arabic', 'modern', 'sale'], [
  T('تخفيضات', 'Cairo', 170, { weight: 800, lh: 1.4, c: 'accent', role: 'title' }),
  T('Sale · up to 30% off', 'Inter', 40, { weight: 600, gap: 0, role: 'translation' })
], { accent: '#1F6B5C' });
add('ml-hebrew', 'Shalom', ['multilingual', 'hebrew', 'welcome', 'serif'], [
  T('שלום', 'Frank Ruhl Libre', 220, { weight: 500, lh: 1.2, role: 'title' }),
  T('Shalom · peace', 'Frank Ruhl Libre', 44, { italic: false, gap: 0, c: 'muted', role: 'translation' })
]);
add('ml-thai', 'Sawasdee', ['multilingual', 'thai', 'welcome', 'travel'], [
  T('สวัสดี', 'Prompt', 170, { weight: 700, lh: 1.4, role: 'title' }),
  caps('Sawasdee · Hello', 'Prompt', 26, 0.36, { gap: 0, c: 'muted' })
]);
add('ml-bengali', 'Shubho noboborsho', ['multilingual', 'bengali', 'new year', 'festival'], [
  T('শুভ নববর্ষ', 'Hind Siliguri', 130, { weight: 700, lh: 1.4, c: 'accent', role: 'title' }),
  T('Happy Bengali New Year', 'Inter', 36, { weight: 500, gap: 0, role: 'translation' })
], { accent: '#C2541B' });
add('ml-tamil', 'Vanakkam', ['multilingual', 'tamil', 'welcome', 'india'], [
  T('வணக்கம்', 'Catamaran', 150, { weight: 800, lh: 1.4, role: 'title' }),
  caps('Vanakkam · Welcome', 'Inter', 24, 0.4, { weight: 600, gap: 0, c: 'muted' })
]);
add('ml-greek', 'Kalos irthate', ['multilingual', 'greek', 'welcome', 'travel'], [
  T('Καλώς ήρθατε', 'Inter', 110, { weight: 700, ls: -0.03, lh: 1.1, role: 'title' }),
  caps('Welcome to Naxos', 'Inter', 24, 0.4, { weight: 600, gap: 12, c: 'muted' })
]);
add('ml-cyrillic', 'Dobro pozhalovat', ['multilingual', 'cyrillic', 'welcome', 'serif'], [
  T('Добро пожаловать', 'Playfair Display', 100, { italic: true, lh: 1.1, role: 'title' }),
  caps('Welcome', 'Inter', 24, 0.5, { weight: 600, gap: 14, c: 'muted' })
]);
add('ml-japanese', 'Arigatou', ['multilingual', 'japanese', 'cjk', 'thank you'], [
  T('ありがとう', 'Noto Sans JP', 150, { weight: 700, lh: 1.3, role: 'title' }),
  caps('Thank you', 'Inter', 26, 0.5, { weight: 600, gap: 6, c: 'muted' })
], { needs: 'cjk' });
add('ml-chinese', 'Xinnian kuaile', ['multilingual', 'chinese', 'cjk', 'new year'], [
  T('新年快乐', 'Noto Sans SC', 170, { weight: 900, lh: 1.25, c: 'accent', role: 'title' }),
  caps('Happy new year', 'Inter', 26, 0.5, { weight: 600, gap: 6 })
], { accent: '#B3202A', needs: 'cjk' });
add('ml-korean', 'Gamsahamnida', ['multilingual', 'korean', 'cjk', 'thank you'], [
  T('감사합니다', 'Noto Sans KR', 140, { weight: 700, lh: 1.3, role: 'title' }),
  caps('Thank you', 'Inter', 26, 0.5, { weight: 600, gap: 6, c: 'muted' })
], { needs: 'cjk' });

/* ---------- Popular: a spread across groups, in this order ---------- */
const POPULAR = ['hl-classic', 'lux-maison', 'bd-mega-sale', 'wd-names', 'qt-classic', 'st-big', 'hl-italic-accent', 'lux-bodoni', 'ed-cover', 'sw-grid',
  'pr-big-price', 'bg-seal-premium', 'ev-festival', 'vd-thumb', 'cta-pill', 'menu-classic', 'sg-warmly', 'hs-summer'];
POPULAR.forEach((id, i) => {
  const l = LAYOUTS.find((x) => x.id === id);
  if (!l) throw new Error('popular: no layout ' + id);
  l.popular = true;
  l.rank = i + 1;
});

/* ---------- Checks ---------- */
const SCRIPT_RANGES = [
  ['devanagari', /[ऀ-ॿ]/], ['bengali', /[ঀ-৿]/], ['tamil', /[஀-௿]/], ['arabic', /[؀-ۿ]/], ['hebrew', /[֐-׿]/],
  ['thai', /[฀-๿]/], ['greek', /[Ͱ-Ͽ]/], ['cyrillic', /[Ѐ-ӿ]/], ['cjk', /[぀-ヿ一-鿿가-힯]/]
];
/* =====================================================================================================================
   JustEdit originals, display set 2 (tools/typefoundry/build_set2.py)
   ===================================================================================================================== */
group('bold');
add('o2-orbit-weights', 'Hairline to black', ['headline', 'geometric', 'brand', 'contrast', 'orbitline'], [
  T('light travels', 'Orbitline', 120, { weight: 100, lh: 1.0, role: 'headline' }),
  T('in circles', 'Orbitline', 120, { weight: 900, lh: 1.0, role: 'headline2' }),
  meta('Orbitline · JustEdit original', 'Orbitline', { weight: 700, gap: 30 })
]);
add('o2-billbox-stage', 'Boxy stage caps', ['sale', 'sport', 'poster', 'boxy', 'billbox'], [
  T('BIG STAGE', 'Billbox', 170, { weight: 700, lh: 0.95, role: 'headline' }),
  T('FINAL NIGHT · 19:45', 'Billbox', 56, { weight: 400, ls: 0.06, gap: 18, c: 'accent', role: 'subhead' })
], { accent: '#E7261F' });
add('o2-kerf-retro', 'Notched retro stack', ['retro', '70s', 'party', 'poster', 'kerfline'], [
  T('SUPER\nRETRO', 'Kerfline', 150, { weight: 700, lh: 0.92, role: 'headline' }),
  T('Disco, funk and soul all night', 'Kerfline', 38, { weight: 400, gap: 24, role: 'subhead' })
], { accent: '#B8241C' });
add('o2-pudge-sticker', 'Outlined sticker word', ['sticker', 'food', 'kids', 'playful', 'pudgewell'], [
  T('YUMMY!', 'Pudgewell', 170, { weight: 900, lh: 1.0, role: 'headline', stroke: { c: 'ink', w: 30 } }),
  T('fresh every morning', 'Pudgewell', 44, { weight: 700, gap: 24, role: 'subhead' })
], { accent: '#FF5A3C' });
add('o2-button-bakery', 'Chunky bakery word', ['food', 'bold', 'poster', 'buttonhead'], [
  T('BIG BOLD\nBAKERY', 'Buttonhead', 140, { weight: 900, lh: 0.95, c: 'accent', role: 'headline' }),
  meta('Open 7 till late', 'Buttonhead', { weight: 700, gap: 26 })
], { accent: '#E8432E' });
group('stats');
add('o2-kantgrid-stat', 'Grotesk big number', ['stats', 'report', 'swiss', 'corporate', 'kantgrid'], [
  T('+28%', 'Kantgrid', 200, { weight: 900, lh: 1.0, role: 'headline' }),
  T('Revenue growth across every region', 'Kantgrid', 40, { weight: 700, gap: 14, role: 'subhead' }),
  meta('Q3 2027 · Meridian Partners', 'Kantgrid', { weight: 400, gap: 24 })
], { align: 'left' });
group('video');
add('o2-tessbit-ready', 'Pixel player ready', ['gaming', 'pixel', 'retro', 'tech', 'tessbit'], [
  T('PLAYER 1', 'Tessbit Mono', 54, { weight: 700, c: 'accent', role: 'kicker' }),
  T('READY', 'Tessbit Mono', 170, { weight: 700, lh: 1.0, gap: 10, role: 'headline' }),
  T('NOW BOARDING · GATE 12', 'Tessbit Dot', 40, { weight: 400, gap: 20, c: 'muted', role: 'meta' })
], { accent: '#55B800' });
group('event');
add('o2-stilt-runway', 'Tall runway title', ['fashion', 'event', 'condensed', 'stiltline'], [
  T('TALL ORDERS', 'Stiltline', 190, { weight: 700, lh: 0.95, role: 'headline' }),
  T('Runway · 21 September · 8 PM', 'Stiltline', 48, { weight: 400, gap: 18, role: 'subhead' })
]);
add('o2-hewn-film', 'Woodcut film night', ['poster', 'film', 'western', 'woodcut', 'hewnblock'], [
  T('Good evening', 'Hewnblock', 44, { weight: 400, c: 'muted', role: 'kicker' }),
  T('MIDNIGHT\nPICTURE SHOW', 'Hewnblock', 96, { weight: 700, lh: 1.0, gap: 14, role: 'headline' }),
  meta('Old Mill Cinema · every Friday', 'Hewnblock', { weight: 400, gap: 26 })
]);

/* =====================================================================================================================
   Poster & ad styles: famous, recognisable type looks built from text layer features (fill gradients, stroke, shadow,
   highlight bars, curves and poster type: stack / ring / warp / rough / repeat / echo / skew).
   ===================================================================================================================== */
group('poster');
const LIN = (a, b, angle, c) => ({ type: 'linear', colors: c ? [a, b, c] : [a, b], angle: angle == null ? 90 : angle });
add('ps-soda-stack', 'Soda ad stack', ['poster', 'ad', 'soda', 'drink', 'bold', 'stacked', 'product', 'cola'], [
  T('REAL TASTE.\nZERO COMPROMISE.', 'Anton', 120, { lh: 0.95, h: 390, c: 'accent', role: 'headline', tfx: { stack: true } }),
  caps('Ice cold · 330 ml', 'Inter', 26, 0.3, { weight: 700, gap: 26, role: 'meta' })
], { accent: '#D7141E', pad: 10 });
add('ps-bubble-ring', 'Puffy bubble ring', ['poster', 'bubble', 'puffy', '3d', 'ring', 'badge', 'playful', 'drink', 'fresh'], [
  T('FRESH YOUR DAY · FRESH YOUR DAY ·', 'Rubik Bubbles', 88, { h: 760, c: 'accent', role: 'ring', stroke: { c: 'ink', w: 6 }, shadow: { c: 'ink', blur: 0, x: 0, y: 8 }, tfx: { ring: true } })
], { accent: '#33C3F0', w: 760, after: () => [absT('100%\nJUICE', 'Lilita One', 110, 0, 280, 760, { lh: 0.95, c: 'ink', role: 'headline' })] });
add('ps-groovy-70s', 'Groovy 70s', ['poster', 'retro', '70s', 'groovy', 'disco', 'music', 'party', 'warp'], [
  T('LIVE LOUD', 'Shrikhand', 150, { lh: 1.1, c: 'accent', role: 'headline', stroke: { c: 'ink', w: 6 }, shadow: { c: '#F2A541', blur: 0, x: 12, y: 12 }, tfx: { warp: { kind: 'arch', amount: 0.35 } } }),
  T('far out since 1974', 'Shrikhand', 44, { gap: 24, c: 'ink', role: 'subhead' })
], { accent: '#E8572A' });
add('ps-two-tone-chill', 'Two-tone chill', ['poster', 'ad', 'drink', 'cold', 'two tone', 'gradient', 'summer', 'ice'], [
  T('TASTE THE', 'Archivo Black', 92, { lh: 1.0, c: 'ink', role: 'kicker' }),
  T('CHILL', 'Archivo Black', 240, { lh: 0.95, role: 'headline', fill: LIN('#5FD3F3', '#1550C8', 90), stroke: { c: 'paper', w: 4 } }),
  caps('Now ice cold everywhere', 'Inter', 24, 0.32, { weight: 700, gap: 22, c: 'muted', role: 'meta' })
]);
add('ps-swiss-grid', 'Swiss grid poster', ['poster', 'swiss', 'grid', 'minimal', 'helvetica', 'modernist', 'design', 'exhibition'], [
  T('Form\nfollows\nfunction.', 'Inter', 130, { weight: 800, ls: -0.04, lh: 0.95, role: 'headline' }),
  R(1000, 8, { gap: 30, c: 'accent' }),
  ROW([
    T('Exhibition\n12.03–28.04', 'Inter', 30, { weight: 600, lh: 1.25, w: 480, x: 0, align: 'left', role: 'meta', dy: 24 }),
    T('Museum für\nGestaltung', 'Inter', 30, { weight: 400, lh: 1.25, w: 480, x: 520, align: 'left', c: 'muted', role: 'meta2', dy: 24 })
  ])
], { align: 'left', accent: '#E30613' });
add('ps-bauhaus', 'Bauhaus blocks', ['poster', 'bauhaus', 'geometric', 'modernist', 'primary', 'art', 'school', 'shapes'], [
  T('bauhaus', 'Josefin Sans', 170, { weight: 700, ls: -0.02, lh: 1.0, role: 'headline' }),
  caps('Ausstellung · Weimar 1923', 'Josefin Sans', 30, 0.3, { weight: 600, gap: 30, role: 'meta' })
], { pad: 60, before: () => [ring(140, 60, 60, { fill: '#E2231A' }), clean({ t: 'rect', x: 780, y: 0, w: 120, h: 120, fill: '#1D4FA0', rot: 15 }), clean({ t: 'rect', x: 0, y: 300, w: 1000, h: 24, fill: '#F5C200' })] });
add('ps-brutalist', 'Brutalist type', ['poster', 'brutalist', 'raw', 'bold', 'mono', 'underground', 'tech', 'stark'], [
  T('NO\nFILTER', 'Archivo Black', 220, { lh: 0.85, ls: -0.03, role: 'headline', bg: { c: 'accent', r: 0, p: 10, shape: 'block' }, c: 'ink' }),
  T('[ RAW_IDEAS / 001 ]', 'Space Mono', 34, { weight: 700, gap: 30, role: 'meta' })
], { align: 'left', accent: '#C6FF00', ink: '#111111' });
add('ps-vaporwave', 'Vaporwave sunset', ['poster', 'vaporwave', 'retro', '80s', '90s', 'synthwave', 'neon', 'aesthetic', 'gradient'], [
  T('VAPOR', 'Inter', 60, { weight: 300, ls: 0.6, c: '#FF71CE', role: 'kicker' }),
  T('DREAMS', 'Monoton', 150, { lh: 1.1, gap: 6, role: 'headline', fill: LIN('#FF71CE', '#FFB86C', 90, '#01CDFE'), shadow: { c: '#B967FF', blur: 0, x: 8, y: 8 } }),
  T('F o r e v e r   1 9 9 5', 'Inter', 40, { weight: 400, gap: 16, c: '#01CDFE', role: 'meta' })
]);
add('ps-neon-sign', 'Neon sign', ['poster', 'neon', 'sign', 'glow', 'bar', 'night', 'script', 'open'], [
  T('Open late', 'Pacifico', 150, { lh: 1.3, c: '#FFF2FB', role: 'headline', stroke: { c: '#FF2E9A', w: 4 }, shadow: { c: '#FF2E9A', blur: 40, x: 0, y: 0 } }),
  caps('Cocktails · Music · Friends', 'Inter', 26, 0.4, { weight: 600, gap: 18, c: '#43E8FF', role: 'meta', shadow: { c: '#43E8FF', blur: 18, x: 0, y: 0 } })
]);
add('ps-movie-title', 'Blockbuster title', ['poster', 'movie', 'film', 'cinema', 'title', 'trailer', 'epic', 'gradient', 'metal'], [
  caps('This summer', 'Cinzel', 30, 0.6, { weight: 600, c: 'muted', role: 'kicker' }),
  T('THE LAST\nHORIZON', 'Cinzel', 140, { weight: 900, lh: 1.0, gap: 14, role: 'headline', fill: LIN('#FFF4D6', '#B8862E', 90, '#5A3A0E'), shadow: { c: 'rgba(0,0,0,.55)', blur: 24, x: 0, y: 10 } }),
  caps('Only in cinemas · 07.18', 'Oswald', 28, 0.4, { weight: 500, gap: 26, role: 'meta' })
]);
add('ps-varsity', 'Varsity jersey', ['poster', 'sport', 'varsity', 'college', 'jersey', 'team', 'athletic', 'arch', 'curve'], [
  G(130),
  T('23', 'Alfa Slab One', 260, { lh: 1.0, c: 'accent', role: 'number', stroke: { c: 'ink', w: 14 }, shadow: { c: 'ink', blur: 0, x: 10, y: 10 } })
], { pad: 0, before: () => [arcText('WILDCATS', 'Alfa Slab One', 120, 500, 470, 430, 1, { c: 'accent', role: 'headline', stroke: { c: 'ink', w: 10 } })], h: 420,
  accent: '#C8102E' });
add('ps-luxury-fashion', 'Fashion house serif', ['poster', 'luxury', 'fashion', 'serif', 'vogue', 'couture', 'elegant', 'magazine'], [
  T('MAISON', 'Bodoni Moda', 170, { weight: 400, ls: 0.12, lh: 1.0, role: 'headline' }),
  R(120, 2, { gap: 26, c: 'ink' }),
  T('Collection automne-hiver', 'Bodoni Moda', 42, { weight: 400, italic: false, gap: 26, c: 'muted', role: 'subhead' })
]);
add('ps-newspaper', 'Newspaper headline', ['poster', 'newspaper', 'news', 'headline', 'press', 'extra', 'vintage', 'serif'], [
  T('The Daily Courier', 'UnifrakturMaguntia', 80, { lh: 1.1, role: 'masthead' }),
  R(1000, 3, { gap: 10, c: 'ink' }),
  caps('Vol. 112 · Late edition · 25 cents', 'Libre Caslon Text', 20, 0.2, { gap: 8, role: 'meta' }),
  R(1000, 1, { gap: 6, c: 'ink' }),
  T('WE DID IT!', 'Playfair Display', 150, { weight: 900, lh: 1.05, gap: 18, role: 'headline' }),
  T('Crowds cheer as the town celebrates a historic win', 'Libre Caslon Text', 34, { italic: true, gap: 10, c: 'muted', role: 'subhead' })
]);
add('ps-comic-burst', 'Comic burst', ['poster', 'comic', 'pop art', 'burst', 'kapow', 'fun', 'cartoon', 'kids'], [
  T('KAPOW!', 'Bangers', 210, { ls: 0.04, lh: 1.05, c: '#FFE14D', role: 'headline', stroke: { c: 'ink', w: 12 }, shadow: { c: '#E8202A', blur: 0, x: 12, y: 12 }, tfx: { warp: { kind: 'bulge', amount: 0.3 }, skew: -8 } }),
  T('Super deals all week', 'Bangers', 54, { ls: 0.06, gap: 20, c: 'ink', role: 'subhead', bg: { c: '#FFFFFF', r: 0, p: 18, padY: 6, tilt: -3 } })
]);
add('ps-sticker-round', 'Round sticker badge', ['poster', 'sticker', 'badge', 'round', 'seal', 'label', 'organic', 'ring'], [
  T('HANDMADE WITH LOVE • SMALL BATCH •', 'Fredoka', 56, { weight: 700, h: 640, c: 'onaccent', role: 'ring', tfx: { ring: true } })
], { w: 640, accent: '#1F6B43', before: () => [ring(320, 320, 320, { fill: 'accent' }), ring(320, 320, 222, { stroke: { c: 'onaccent', w: 4, dash: [10, 8] } })],
  after: () => [absT('100%\nNATURAL', 'Fredoka', 84, 120, 236, 400, { weight: 700, lh: 0.98, c: 'onaccent', role: 'headline' })] });
add('ps-vertical-jp', 'Japanese vertical poster', ['poster', 'japanese', 'vertical', 'tokyo', 'minimal', 'red', 'zen', 'east'], [
  T('T\nO\nK\nY\nO', 'Noto Serif', 96, { weight: 900, lh: 0.98, w: 140, x: 0, align: 'center', role: 'headline', c: 'accent' }),
  T('Night walks\nthrough Shibuya', 'Noto Serif', 38, { weight: 400, lh: 1.4, w: 480, x: 220, align: 'left', role: 'subhead', dy: -300 }),
  caps('Issue 08 · 2027', 'Inter', 20, 0.3, { weight: 600, w: 480, x: 220, align: 'left', role: 'meta', c: 'muted', dy: -170 })
], { w: 700, align: 'left', accent: '#C8102E', before: () => [ring(360, 70, 70, { fill: 'accent' })] });
add('ps-product-tagline', 'Minimal product tagline', ['poster', 'minimal', 'product', 'tech', 'launch', 'apple', 'clean', 'tagline', 'gradient'], [
  T('Thin. Light.\nUnstoppable.', 'Inter', 100, { weight: 700, ls: -0.04, lh: 1.05, role: 'headline', fill: LIN('ink', 'accent', 0) }),
  T('The all-new Aero. From £899.', 'Inter', 34, { weight: 400, gap: 26, c: 'muted', role: 'subhead' })
], { accent: '#7A5AF8' });
add('ps-festival-lineup', 'Festival lineup', ['poster', 'festival', 'music', 'lineup', 'concert', 'summer', 'event', 'bands'], [
  T('SUNDOWN FEST', 'Bebas Neue', 170, { lh: 0.95, role: 'headline', fill: LIN('#FF7A3D', '#E8365D', 0) }),
  caps('Friday 18 July', 'Oswald', 30, 0.35, { weight: 600, gap: 14, c: 'accent', role: 'meta' }),
  T('THE NORTHERN LIGHTS · VELVET ROOM\nHOLLOW PINES · ECHO PARK · MARLOWE', 'Oswald', 46, { weight: 700, lh: 1.25, gap: 16, role: 'lineup' }),
  T('Juniper Fox · Low Tides · Sola · The Wrens · Kid Atlas', 'Oswald', 30, { weight: 400, lh: 1.3, gap: 10, c: 'muted', role: 'lineup2' })
], { accent: '#E8365D' });
add('ps-grunge-band', 'Grunge band poster', ['poster', 'grunge', 'band', 'rock', 'punk', 'gig', 'distressed', 'music', 'rough'], [
  T('DEAD STATIC', 'Special Elite', 130, { lh: 1.05, role: 'headline', tfx: { rough: { amount: 0.7, size: 1.4, seed: 23 } } }),
  T('live + loud · basement club · 9pm', 'Special Elite', 38, { gap: 14, c: 'ink', role: 'subhead', bg: { c: 'accent', r: 0, p: 16, padY: 4, tilt: 2 } })
], { accent: '#E8202A' });
add('ps-price-tag', 'Price tag sale', ['poster', 'sale', 'price', 'tag', 'discount', 'offer', 'shop', 'retail', 'clearance'], [
  caps('Weekend only', 'Archivo', 30, 0.3, { weight: 800, c: 'accent', role: 'kicker' }),
  T('SALE', 'Anton', 240, { lh: 1.0, gap: 30, role: 'headline', tfx: { echo: { count: 3, dx: 0.03, dy: 0.03, color: 'accent', fade: true } } }),
  T('UP TO 70% OFF', 'Archivo Black', 64, { gap: 18, c: 'onaccent', role: 'offer', bg: { c: 'accent', r: 0, p: 24, padY: 10, shape: 'block', tilt: -2 } })
], { accent: '#E8202A' });
add('ps-marquee-band', 'Marquee ticker band', ['poster', 'marquee', 'ticker', 'repeat', 'banner', 'streetwear', 'drop', 'band'], [
  T('NEW DROP', 'Archivo Black', 80, { h: 300, c: 'onaccent', role: 'band', bg: { c: 'accent', r: 0, p: 0, padY: 8 }, tfx: { repeat: { sep: '  •  ', rows: 3, gap: 0.2, offset: 0.5 }, skew: -6 } })
], { accent: '#111111' });

function check() {
  const errors = [];
  const ids = {};
  LAYOUTS.forEach((l) => {
    if (ids[l.id]) errors.push('duplicate id ' + l.id);
    ids[l.id] = 1;
    if (!/^[a-z0-9-]{2,40}$/.test(l.id)) errors.push('bad id ' + l.id);
    if (!l.layers.length) errors.push(l.id + ': no layers');
    l.layers.forEach((x, i) => {
      if (x.t !== 'text') return;
      const f = FAM[x.font];
      if (!f) { errors.push(l.id + '#' + i + ': unknown font ' + x.font); return; }
      if (f.weights.indexOf(x.weight) < 0) errors.push(l.id + '#' + i + ': ' + x.font + ' has no weight ' + x.weight + ' (' + f.weights.join('/') + ')');
      if (x.italic && !f.italic) errors.push(l.id + '#' + i + ': ' + x.font + ' has no italic');
      SCRIPT_RANGES.forEach((s) => {
        if (!s[1].test(x.text)) return;
        const has = s[0] === 'cjk' ? f.cjk || /japanese|chinese|korean/.test(f.scripts.join(' ')) : f.scripts.indexOf(s[0]) >= 0;
        if (!has) errors.push(l.id + '#' + i + ': ' + x.font + ' does not cover ' + s[0]);
        if (s[0] !== 'greek' && s[0] !== 'cyrillic' && x.ls) errors.push(l.id + '#' + i + ': tracking breaks ' + s[0] + ' shaping');
      });
      if (x.arc && /[^\u0000-ɏ\s·&’'.-]/.test(x.text)) errors.push(l.id + '#' + i + ': curved text must be Latin');
    });
  });
  GROUPS.slice(1).forEach((g) => { const n = LAYOUTS.filter((l) => l.group === g[0]).length; if (n < 10) errors.push(g[0] + ' has only ' + n); });
  return errors;
}

const errors = check();
if (errors.length) { console.error(errors.join('\n')); process.exit(1); }
const data = {
  format: 'localeditor-text-layouts', version: 1,
  note: 'Generated by scripts/build-text-layouts.js. Units are a 1000-wide box; colours are roles resolved against the page.',
  groups: GROUPS.map((g) => ({ id: g[0], name: g[1], hint: g[2] })),
  layouts: LAYOUTS
};
const text = JSON.stringify(data);
if (process.argv.indexOf('--check') >= 0) {
  const now = fs.existsSync(OUT) ? fs.readFileSync(OUT, 'utf8') : '';
  if (now.trim() !== text.trim()) { console.error('text-layouts.json is out of date: run node scripts/build-text-layouts.js'); process.exit(1); }
} else fs.writeFileSync(OUT, text + '\n');
const fonts = {};
LAYOUTS.forEach((l) => l.layers.forEach((x) => { if (x.font) fonts[x.font] = 1; }));
console.log(LAYOUTS.length + ' layouts in ' + (GROUPS.length - 1) + ' groups, ' + LAYOUTS.filter((l) => l.popular).length + ' popular, ' + Object.keys(fonts).length + ' families, ' + Math.round(text.length / 1024) + ' KB');
