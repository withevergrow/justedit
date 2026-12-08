/* Helpers for the "Campaign posters" templates (campaign-*.js): ad and social posters in the style of big consumer and
   startup campaigns, with invented brands. Photos are the campaign-* categories of the generated library (round 5,
   OpenAI gpt-image-2, scripts/stock-plan-campaign.js), named by their plan id: ph('sport-01') → "stock:campaign-sport#0".
   Stacked headlines use layer.tfx.stack; their box height is computed from measured advance widths (_widths.json,
   scripts/measure-template-fonts.js), so the type fills the width exactly. Components (review cards, chat bubbles, social
   stickers, badges) come from assets/js/le-campaign-parts.js, the same code as Elements › Campaign kit. */
'use strict';
const fs = require('fs');
const path = require('path');
const L = require('./lib');
const PHOTOS = require('./_photos');
const K = require('../../assets/js/le-campaign-parts.js');
const WIDTHS = require('./_widths.json');

const MANIFEST = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', 'assets', 'data', 'stock-local.json'), 'utf8'));
const IDX = {};
MANIFEST.images.forEach((im) => { if (!/^campaign-/.test(im.cat)) return; IDX[im.cat] = IDX[im.cat] || []; IDX[im.cat].push(im.id); });
/* 'sport-01' → 'campaign-sport#0' (the reference IMG() wants, without "stock:") */
function ph(id) {
  const cat = 'campaign-' + id.split('-')[0];
  const n = (IDX[cat] || []).indexOf('campaign-' + id);
  if (n < 0) throw new Error('campaign photo not in the library: ' + id);
  return cat + '#' + n;
}

/* Width of a line in ems for a measured face (unknown characters count as an "n"). */
function em(font, wt, text, ls) {
  const t = WIDTHS[font + ' ' + wt] || WIDTHS['Inter Tight 800'];
  let w = 0;
  for (const ch of String(text)) w += t[ch] != null ? t[ch] : (t.n || 0.55);
  return w + (ls || 0) * Math.max(0, String(text).length - 1);
}
/* The size at which one line fills width w. */
function fitSize(font, wt, text, w, ls) { return w / Math.max(0.1, em(font, wt, text, ls || 0)); }

/* A stacked, fit-to-width headline: every line as wide as the box. o: { f, wt, c, lh, al, ls (em), tfx, rot, fill, name } */
function STACK(id, text, x, y, w, o) {
  o = o || {};
  const f = o.f || 'Anton', wt = o.wt || 400, lh = o.lh || 1.0;
  const lines = String(text).split('\n');
  let h = 0;
  lines.forEach((t) => { h += fitSize(f, wt, t.toUpperCase ? (o.up ? t.toUpperCase() : t) : t, w, o.ls || 0) * lh * 0.86; });
  const l = { id, name: o.name || 'Headline', type: 'text', text, x: r(x), y: r(y), w: r(w), h: r(Math.ceil(h)), font: f, weight: wt, size: 100, color: o.c || '#111111', align: o.al || 'center', lineHeight: lh,
    tfx: Object.assign({ stack: true }, o.tfx || {}) };
  if (o.ls) l.letterSpacing = r(100 * o.ls);
  if (o.up) l.uppercase = true;
  if (o.fill) l.fill = o.fill;
  if (o.rot) l.rotation = o.rot;
  if (o.op != null) l.opacity = o.op;
  if (o.shadow) l.shadow = o.shadow;
  if (o.stroke) l.stroke = o.stroke;
  return l;
}
/* One line sized to fill width w (optionally with an effect): returns the layer; its h is one line. */
function BIG(id, text, x, y, w, o) {
  o = o || {};
  const f = o.f || 'Anton', wt = o.wt || 400, s = Math.min(o.max || 9999, fitSize(f, wt, o.up ? String(text).toUpperCase() : text, w, o.ls || 0) * (o.k || 0.98));
  const l = L.T(id, text, x, y, w, Object.assign({}, o, { s: s, f: f, wt: wt, al: o.al || 'center', lh: o.lh || 1.0, h: o.h || s * (o.lh || 1.0) * 1.05 }));
  if (o.tfx) { l.tfx = o.tfx; delete l.fit; }
  return l;
}
function stackH(l) { return l.h; }
function r(n) { return Math.round(n * 100) / 100; }
/* A mono caps callout: a bold first line and a quiet second ("ZERO DROP PLATFORM / your body, aligned"). */
function CALL(id, a, b, x, y, w, o) {
  o = o || {};
  const s = o.s || 22, c = o.c || '#FFFFFF';
  const out = [L.T(id + '-a', a, x, y, w, { s, f: o.f || 'Space Mono', wt: 700, c, al: o.al || 'left', ls: 0.04, up: true, name: 'Callout' })];
  if (b) out.push(L.T(id + '-b', b, x, y + s * 1.35, w, { s: s * 0.92, f: o.f || 'Space Mono', wt: 400, c, al: o.al || 'left', op: 0.85, name: 'Callout note' }));
  return out;
}
/* Components and stickers from the Campaign kit. */
function part(kind, opts) { return K.part(kind, opts); }
function STK(id, art, x, y, w, colors, o) {
  o = o || {};
  const a = K.stickers.find((s) => s.id === art);
  const h = w * a.h / a.w;
  const l = { id, name: o.name || a.name, type: 'svg', assetId: 'campaign:' + art, svg: K.svg(art, { colors }), x: r(x), y: r(y), w: r(w), h: r(h) };
  if (o.rot) l.rotation = o.rot;
  if (o.op != null) l.opacity = o.op;
  if (o.flipX) l.flipX = true;
  return l;
}
/* A full-bleed photo slot. */
function BLEED(id, ref, W, H, o) { return L.IMG(id, ph(ref), 0, 0, W, H, Object.assign({ name: 'Photo' }, o || {})); }
function PIMG(id, ref, x, y, w, h, o) { return L.IMG(id, ph(ref), x, y, w, h, o || {}); }
/* A marquee band: a coloured strip with the words repeated across it. */
function BAND(id, text, y, W, h, bg, ink, o) {
  o = o || {};
  const s = h * 0.56;
  const strip = L.R(id + '-strip', o.x || 0, y, o.w || W, h, bg, { name: 'Band', rot: o.rot });
  const t = { id: id + '-text', name: 'Band words', type: 'text', text, x: o.x || 0, y: r(y + (h - s * 1.2) / 2), w: o.w || W, h: r(s * 1.2), font: o.f || 'Anton', weight: o.wt || 400, size: r(s), color: ink, align: 'left', lineHeight: 1.2,
    tfx: { repeat: { sep: o.sep || '  ◆  ', rows: 1, gap: 0, offset: 0, shift: o.shift || 0 } } };
  if (o.up) t.uppercase = true;
  if (o.rot) t.rotation = o.rot;
  if (o.ls) t.letterSpacing = r(s * o.ls);
  return [strip, t];
}
/* A small brand mark: a word in a face. */
function MARK(id, text, x, y, w, o) {
  o = o || {};
  return L.T(id, text, x, y, w, Object.assign({ s: 34, f: 'Inter Tight', wt: 800, c: '#FFFFFF', al: 'left', ls: -0.01, name: 'Brand' }, o));
}

/* add() with the photo picks registered from the layers themselves (the build checks them against _photos.js). */
function addC(t) {
  const size = L.SIZES.find((s) => s.id === t.size);
  if (!size) throw new Error('unknown size ' + t.size + ' for ' + t.id);
  const built = t.build(size.w, size.h, size);
  const imgs = built.layers.flat(Infinity).filter((l) => l && l.type === 'image' && typeof l.src === 'string');
  PHOTOS[t.id] = imgs.map((l) => l.src.replace(/^stock:/, ''));
  t.cats = Array.from(new Set(['campaign'].concat(t.cats || [])));
  t.tags = Array.from(new Set((t.tags || []).concat(['campaign', 'poster', 'ad'])));
  return L.add(t);
}

module.exports = { L, K, ph, em, fitSize, STACK, BIG, CALL, part, STK, BLEED, PIMG, BAND, MARK, addC, stackH, r };
