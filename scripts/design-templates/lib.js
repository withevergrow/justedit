/* Shared helpers for the template gallery generator (scripts/build-design-templates.js).
   Everything here writes plain open-format layers (docs/FORMAT-DESIGN.md). Brand names in the templates are invented. */
'use strict';

/* Sizes, in gallery order. `group` is the heading the gallery shows above them. */
const SIZES = [
  { id: 'ig-post', name: 'Instagram post', plural: 'Instagram posts', group: 'Social media', w: 1080, h: 1080 },
  { id: 'ig-portrait', name: 'Instagram portrait', plural: 'portrait posts', group: 'Social media', w: 1080, h: 1350 },
  { id: 'story', name: 'Story / Reel', plural: 'stories', group: 'Social media', w: 1080, h: 1920 },
  { id: 'fb-post', name: 'Facebook post', plural: 'Facebook posts', group: 'Social media', w: 1200, h: 630 },
  { id: 'fb-cover', name: 'Facebook cover', plural: 'Facebook covers', group: 'Social media', w: 1640, h: 624 },
  { id: 'yt-thumb', name: 'YouTube thumbnail', plural: 'thumbnails', group: 'Social media', w: 1280, h: 720 },
  { id: 'yt-banner', name: 'YouTube banner', plural: 'YouTube banners', group: 'Social media', w: 2560, h: 1440, note: 'channel art; words in the middle 1546 × 423' },
  { id: 'li-post', name: 'LinkedIn post', plural: 'LinkedIn posts', group: 'Social media', w: 1200, h: 1200 },
  { id: 'li-banner', name: 'LinkedIn banner', plural: 'LinkedIn banners', group: 'Social media', w: 1584, h: 396 },
  { id: 'x-post', name: 'X post', plural: 'X posts', group: 'Social media', w: 1600, h: 900 },
  { id: 'x-header', name: 'X header', plural: 'X headers', group: 'Social media', w: 1500, h: 500 },
  { id: 'pin', name: 'Pinterest pin', plural: 'pins', group: 'Social media', w: 1000, h: 1500 },
  { id: 'slide', name: 'Presentation', plural: 'slides', group: 'Presentations', w: 1920, h: 1080, note: '16:9' },
  { id: 'a4', name: 'A4', plural: 'A4 designs', group: 'Print', w: 2480, h: 3508, note: 'poster, flyer, one-pager', print: { paper: 'a4', w: 210, h: 297, dpi: 300 } },
  { id: 'letter', name: 'US Letter', plural: 'Letter designs', group: 'Print', w: 2550, h: 3300, note: 'poster, flyer, one-pager', print: { paper: 'letter', w: 215.9, h: 279.4, dpi: 300 } },
  { id: 'a5', name: 'A5 flyer', plural: 'A5 flyers', group: 'Print', w: 1748, h: 2480, print: { paper: 'a5', w: 148, h: 210, dpi: 300 } },
  { id: 'card', name: 'Business card', plural: 'business cards', group: 'Print', w: 1050, h: 600, note: '3.5 × 2 in', print: { paper: 'custom', w: 88.9, h: 50.8, dpi: 300 } },
  { id: 'postcard', name: 'Postcard', plural: 'postcards', group: 'Print', w: 1800, h: 1200, note: '6 × 4 in', print: { paper: 'custom', w: 152.4, h: 101.6, dpi: 300 } },
  { id: 'invite', name: 'Invitation & card 5 × 7', plural: 'invitations and cards', group: 'Print', w: 1500, h: 2100, note: '5 × 7 in', print: { paper: 'custom', w: 127, h: 177.8, dpi: 300 } },
  { id: 'invite-land', name: 'Invitation 7 × 5', plural: 'landscape invitations', group: 'Print', w: 2100, h: 1500, note: 'landscape', print: { paper: 'custom', w: 177.8, h: 127, dpi: 300 } },
  { id: 'rsvp', name: 'RSVP & details card', plural: 'small cards', group: 'Print', w: 1050, h: 1500, note: '3.5 × 5 in', print: { paper: 'custom', w: 88.9, h: 127, dpi: 300 } },
  { id: 'gift-tag', name: 'Gift tag', plural: 'gift tags', group: 'Print', w: 600, h: 1050, note: '2 × 3.5 in', print: { paper: 'custom', w: 50.8, h: 88.9, dpi: 300 } },
  { id: 'a3', name: 'A3 poster & sign', plural: 'A3 posters', group: 'Print', w: 3508, h: 4961, note: 'welcome sign, poster', print: { paper: 'a3', w: 297, h: 420, dpi: 300 } },
  { id: 'menu', name: 'Menu', plural: 'menus', group: 'Print', w: 1275, h: 3300, note: '4.25 × 11 in', print: { paper: 'custom', w: 108, h: 279.4, dpi: 300 } },
  { id: 'certificate', name: 'Certificate', plural: 'certificates', group: 'Print', w: 3508, h: 2480, note: 'A4 landscape', print: { paper: 'a4-landscape', w: 297, h: 210, dpi: 300 } },
  { id: 'logo', name: 'Logo', plural: 'logos', group: 'Brand & web', w: 500, h: 500 },
  { id: 'email-header', name: 'Email header', plural: 'email headers', group: 'Brand & web', w: 600, h: 200 },
  { id: 'banner-hd', name: 'Landscape banner', plural: 'landscape banners', group: 'Brand & web', w: 1920, h: 1080, note: 'Full HD, ads and screens' },
  { id: 'web-og', name: 'Web banner 1200 × 628', plural: 'link banners', group: 'Brand & web', w: 1200, h: 628, note: 'link preview' },
  { id: 'web-mrec', name: 'Web banner 300 × 250', plural: 'medium rectangles', group: 'Brand & web', w: 300, h: 250 },
  { id: 'web-leader', name: 'Web banner 728 × 90', plural: 'leaderboards', group: 'Brand & web', w: 728, h: 90 }
];

const CATEGORIES = [
  ['campaign', 'Campaign posters'], ['sale', 'Sale'], ['launch', 'Launch'], ['event', 'Event'], ['real-estate', 'Real estate'], ['food', 'Food'], ['beauty', 'Beauty'],
  ['fashion', 'Fashion'], ['corporate', 'Corporate'], ['hiring', 'Hiring'], ['quote', 'Quote'], ['wedding', 'Wedding'], ['holiday', 'Holiday'],
  ['education', 'Education'], ['fitness', 'Fitness'], ['travel', 'Travel'], ['tech', 'Tech'], ['wellness', 'Wellness'], ['luxury', 'Luxury'],
  ['finance', 'Finance'], ['personal', 'Personal brand'], ['christmas', 'Christmas'], ['party', 'Party'], ['invitations', 'Invitations'],
  ['layered-designs', 'Layered designs']
].map(([id, name]) => ({ id, name }));

/* Seasonal shelves: shown at the top of the gallery while the device date is inside [from, to] (MM-DD, may wrap the year). */
const SEASONS = [
  { id: 'christmas', name: 'Christmas & holiday season', cat: 'christmas', from: '11-15', to: '01-06' }
];

/* Wedding traditions (the same ids as the wedding suite maker); a template's `trad` puts it under one. */
const TRADITIONS = [['christian', 'Christian'], ['catholic', 'Catholic'], ['hindu-north', 'Hindu, North'], ['hindu-south', 'Hindu, South'], ['sikh', 'Sikh'],
  ['jewish', 'Jewish'], ['muslim', 'Muslim'], ['chinese', 'Chinese'], ['buddhist', 'Buddhist'], ['jain', 'Jain'], ['parsi', 'Parsi'], ['nigerian', 'Nigerian'],
  ['greek', 'Greek Orthodox'], ['civil', 'Civil'], ['interfaith', 'Interfaith']].map(([id, name]) => ({ id, name }));

const STYLES = ['luxury', 'editorial', 'swiss', 'retail', 'tech', 'organic', 'corporate', 'playful', 'retro', 'brutalist', 'serif', 'minimal', 'bold'];

/* ---------- Layer helpers ---------- */
let seq = 0;
const r = (n) => Math.round(n * 100) / 100;
function lineCount(text) { return String(text).split('\n').length; }
/* Text with a fixed box: h is lines × size × lineHeight, and "fit": "shrink" makes it smaller if a line would wrap. */
function T(id, text, x, y, w, o) {
  o = o || {};
  if (text == null || text === '') return null;
  const size = o.s || 48, lh = o.lh || 1.2;
  const l = { id, type: 'text', text, x: r(x), y: r(y), w: r(w) };
  if (o.name) l.name = o.name;
  if (o.auto) { /* measured, wraps */ }
  else { l.h = r(o.h || Math.ceil(lineCount(text) * size * lh * 1.04 + size * 0.08)); l.fit = 'shrink'; }
  l.font = o.f || 'Inter';
  l.weight = o.wt || 400;
  if (o.it) l.italic = true;
  l.size = r(size);
  l.color = o.c || '#111111';
  if (o.fill) l.fill = o.fill;
  l.align = o.al || 'left';
  l.lineHeight = lh;
  if (o.ls) l.letterSpacing = r(size * o.ls);
  if (o.up) l.uppercase = true;
  if (o.bgc) l.background = o.bgc;
  if (o.stroke) l.stroke = o.stroke;
  if (o.shadow) l.shadow = o.shadow;
  if (o.rot) l.rotation = o.rot;
  if (o.op != null) l.opacity = o.op;
  if (o.curve) l.curve = o.curve;
  return l;
}
/* Height a T() box will have (for stacking). */
function th(text, size, lh) { if (text == null || text === '') return 0; return Math.ceil(lineCount(text) * size * (lh || 1.2) * 1.04 + size * 0.08); }
function shape(kind, id, x, y, w, h, fill, o) {
  o = o || {};
  const l = { id, type: 'shape', shape: kind, x: r(x), y: r(y), w: r(Math.max(1, w)), h: r(Math.max(1, h)) };
  if (o.name) l.name = o.name;
  if (fill) l.fill = fill;
  if (o.stroke) l.stroke = o.stroke;
  if (o.params) l.params = o.params;
  if (o.op != null) l.opacity = o.op;
  if (o.rot) l.rotation = o.rot;
  if (o.shadow) l.shadow = o.shadow;
  if (o.blend) l.blend = o.blend;
  return l;
}
const R = (id, x, y, w, h, fill, o) => shape('rectangle', id, x, y, w, h, fill, o);
const RR = (id, x, y, w, h, rad, fill, o) => shape('rounded-rectangle', id, x, y, w, h, fill, Object.assign({}, o, { params: { radius: r(rad) } }));
const E = (id, x, y, w, h, fill, o) => shape('ellipse', id, x, y, w, h, fill, o);
const LINE = (id, x, y, w, color, t, o) => R(id, x, y, w, t || 2, color, o);
const VLINE = (id, x, y, h, color, t, o) => R(id, x, y, t || 2, h, color, o);
const FRAME = (id, x, y, w, h, color, t, o) => R(id, x, y, w, h, null, Object.assign({}, o, { stroke: { width: t || 2, color } }));
function IMG(id, ref, x, y, w, h, o) {
  o = o || {};
  const l = { id, name: o.name || 'Photo', type: 'image', slot: true, src: 'stock:' + ref, x: r(x), y: r(y), w: r(w), h: r(h) };
  if (o.radius) l.radius = r(o.radius);
  if (o.crop) l.crop = { x: r(o.crop.x * 1e4) / 1e4, y: r(o.crop.y * 1e4) / 1e4, w: r(o.crop.w * 1e4) / 1e4, h: r(o.crop.h * 1e4) / 1e4 };
  if (o.mask) l.mask = o.mask;
  if (o.border) l.border = o.border;
  if (o.shadow) l.shadow = o.shadow;
  if (o.adjust) l.adjust = o.adjust;
  if (o.filter) l.filter = o.filter;
  if (o.op != null) l.opacity = o.op;
  if (o.rot) l.rotation = o.rot;
  if (o.blend) l.blend = o.blend;
  return l;
}
function ICON(id, icon, x, y, w, color, o) {
  o = o || {};
  const l = { id, type: 'icon', icon, x: r(x), y: r(y), w: r(w), color };
  if (o.sw) l.strokeWidth = o.sw;
  if (o.op != null) l.opacity = o.op;
  if (o.rot) l.rotation = o.rot;
  return l;
}
const lin = (colors, angle) => ({ type: 'linear', colors, angle: angle == null ? 90 : angle });
const rad = (colors) => ({ type: 'radial', colors });
const bgGrad = (colors, angle, kind) => ({ type: 'gradient', kind: kind || 'linear', colors, angle: angle == null ? 90 : angle });
/* A scrim over a photo, darkest on the side `dir` names ('down' = darkest at the bottom, 'up', 'left', 'right'). */
function SCRIM(id, x, y, w, h, color, dir, a0, a1) {
  const c0 = rgba(color, a0 == null ? 0 : a0), c1 = rgba(color, a1 == null ? 0.78 : a1);
  const d = dir || 'down';
  const cols = d === 'down' || d === 'right' ? [c0, c1] : [c1, c0];
  return R(id, x, y, w, h, lin(cols, d === 'down' || d === 'up' ? 90 : 0), { name: 'Shade' });
}
function rgba(hex, a) {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16);
  return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
}
/* A button: a pill or a box with a centred label. */
function BTN(id, label, x, y, w, h, o) {
  o = o || {};
  const out = [];
  const rr = o.radius == null ? h / 2 : o.radius;
  if (o.outline) out.push(RR(id + '-box', x, y, w, h, rr, null, { stroke: { width: o.outline, color: o.c || '#111111' }, name: 'Button' }));
  else out.push(RR(id + '-box', x, y, w, h, rr, o.bg || '#111111', { name: 'Button' }));
  const s = o.s || h * 0.36;
  out.push(T(id, label, x, y + (h - s * 1.2) / 2, w, { s, f: o.f || 'Inter', wt: o.wt || 600, c: o.c || '#FFFFFF', al: 'center', lh: 1.2, ls: o.ls == null ? 0.08 : o.ls, name: 'Button label' }));
  return out;
}

/* A library photo by its id (assets/data/stock-local.json): returns "<cat>#<n>" for IMG(). Throws if the photo is missing,
   so a template never ships pointing at the wrong picture when the library changes. */
let MAN = null;
function S(id) {
  if (!MAN) MAN = JSON.parse(require('fs').readFileSync(require('path').join(__dirname, '../../assets/data/stock-local.json'), 'utf8')).images;
  const im = MAN.find((x) => x.id === id);
  if (!im) throw new Error('stock photo ' + id + ' is not in assets/data/stock-local.json');
  return im.cat + '#' + MAN.filter((x) => x.cat === im.cat).indexOf(im);
}
/* Size of a library photo by its id (for crops that must line up with the picture). */
function SIZE(id) { S(id); const im = MAN.find((x) => x.id === id); return { w: im.w, h: im.h }; }

/* ---------- The template list ---------- */
const LIST = [];
function add(t) { LIST.push(t); return t; }

module.exports = { S, SIZE, SIZES, CATEGORIES, SEASONS, TRADITIONS, STYLES, T, th, R, RR, E, LINE, VLINE, FRAME, IMG, ICON, SCRIM, BTN, shape, lin, rad, bgGrad, rgba, add, LIST, lineCount };
