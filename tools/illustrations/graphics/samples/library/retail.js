'use strict';
/* Grocery and retail: flat SaaS-style illustrations, no people. Palette fixed (see the brief). */
const K = require('../../kit');
const { svg, path, rect, circle, ellipse, line, g, stroke, rrect, softStar, roundPoly, wavyCircle, polar } = K;

const I = '#4f46e5', ID = '#3730a3', IM = '#6366f1', IL = '#a5b4fc', IP = '#e0e7ff', IV = '#eef2ff';
const C = '#ff7a59', CD = '#f0583a', INK = '#1e2433', SL = '#2b3346', GR = '#94a3b8', LG = '#e2e8f0', PN = '#f1f5f9', CG = '#cbd5e1', W = '#ffffff';

const items = [];
const add = (slug, title, tags, body) => items.push({ id: 'gx-lib-' + slug, title, tags, svg: svg(0, 0, body, '0 0 400 400') });

const blob = (dx, dy) => path(wavyCircle(200 + (dx || 0), 200 + (dy || 0), 158, 3, 8), IV);
const shadow = (cx, cy, rx, ry) => ellipse(cx, cy, rx, ry || 10, INK, { opacity: 0.1 });
const rr = (x, y, w, h, r, fill, a) => path(rrect(x, y, w, h, r), fill, a);
const bar = (x, y, w, h, fill, a) => rr(x, y, w, h, h / 2, fill, a);
const clipDef = (id, d) => '<defs><clipPath id="' + id + '"><path d="' + d + '"/></clipPath></defs>';

/* 1 shopping cart */
add('shopping-cart', 'Shopping cart', 'shopping cart trolley basket supermarket grocery store buy checkout retail', [
  blob(), shadow(205, 358, 120, 9),
  rr(160, 72, 62, 58, 12, C), rr(228, 56, 42, 76, 14, IL), rr(236, 50, 26, 14, 6, IM),
  rr(176, 82, 30, 10, 5, W, { opacity: 0.5 }),
  stroke('M52 84 L96 84 L132 262 L304 262', ID, 14),
  path(roundPoly([[104, 124], [344, 124], [314, 246], [142, 246]], 0.07), I),
  path(roundPoly([[104, 124], [215, 124], [195, 246], [142, 246]], 0.07), IM, { opacity: 0.55 }),
  rr(98, 112, 252, 22, 11, IM),
  line(120, 168, 332, 168, W, 5, { opacity: 0.5 }), line(130, 208, 322, 208, W, 5, { opacity: 0.5 }),
  line(176, 138, 168, 240, W, 5, { opacity: 0.5 }), line(232, 138, 228, 240, W, 5, { opacity: 0.5 }), line(288, 138, 288, 240, W, 5, { opacity: 0.5 }),
  line(150, 262, 150, 288, ID, 10), line(290, 262, 290, 288, ID, 10),
  circle(150, 310, 25, SL), circle(150, 310, 10, IL), circle(290, 310, 25, SL), circle(290, 310, 10, IL)
].join(''));

/* 2 shopping basket */
add('shopping-basket', 'Woven shopping basket', 'basket woven wicker shopping grocery fruit market picnic items retail', (() => {
  const body = 'M80 188 L320 188 L296 322 Q293 338 276 338 L124 338 Q107 338 104 322 Z';
  let weave = '';
  for (let r = 0; r < 5; r++) for (let c = -1; c < 7; c++) {
    const x = 78 + c * 44 + (r % 2 ? 22 : 0), y = 200 + r * 28;
    weave += rr(x, y, 38, 20, 8, r % 2 ? IL : IM, { opacity: 0.9 });
  }
  return [
    blob(), shadow(200, 358, 125, 9),
    stroke('M108 192 C104 52 296 52 292 192', ID, 15),
    rr(112, 108, 62, 100, 12, IP), rr(122, 118, 42, 12, 6, I),
    circle(212, 150, 40, C), circle(200, 137, 12, W, { opacity: 0.5 }),
    stroke('M214 112 Q214 92 226 80', SL, 8),
    rr(250, 100, 52, 108, 14, IL), rr(258, 92, 36, 18, 6, IM),
    clipDef('bk-b', body), g(path(body, IL) + weave, { 'clip-path': 'url(#bk-b)' }),
    path('M80 188 L320 188 L317 205 L83 205 Z', ID, { opacity: 0.12 }),
    rr(66, 176, 268, 28, 14, I), rr(66, 176, 140, 12, 6, IM, { opacity: 0.7 })
  ].join('');
})());

/* 3 price tag */
add('price-tag', 'Sale price tag', 'price tag sale label discount offer deal coral shopping clearance retail', g([
  path(roundPoly([[142, 66], [258, 66], [296, 112], [296, 330], [104, 330], [104, 112]], 0.1), C),
  path(roundPoly([[142, 66], [200, 66], [200, 330], [104, 330], [104, 112]], 0.1), W, { opacity: 0.14 }),
  path(roundPoly([[250, 66], [258, 66], [296, 112], [296, 330], [250, 330]], 0.04), CD, { opacity: 0.55 }),
  circle(200, 118, 24, CD), circle(200, 118, 15, IV),
  bar(138, 200, 124, 22, W), bar(138, 238, 84, 16, W, { opacity: 0.85 }),
  rr(138, 276, 70, 30, 15, CD), circle(158, 291, 7, W, { opacity: 0.9 }), bar(172, 287, 24, 8, W)
].join('') + stroke('M200 118 C200 50 270 10 318 44 C338 60 318 84 300 70', SL, 5), { transform: 'rotate(-14 200 200)' }).replace(/^/, blob() ));

/* 4 barcode scanner */
add('barcode-scanner', 'Barcode scanner', 'barcode scanner laser scan code checkout product price pos retail', (() => {
  const w = [10, 5, 5, 14, 5, 10, 5, 5, 12, 5, 10, 5, 14, 5, 5, 10, 5, 12, 5, 5, 10];
  let x = 78, s = '';
  w.forEach((bw, i) => { if (i % 2 === 0) s += rect(x, 92, bw, 134, INK); x += bw + 5 > 0 ? bw + (i % 2 === 0 ? 5 : 0) : 0; });
  return [
    blob(), rr(54, 62, 292, 192, 22, W), rr(54, 62, 292, 192, 22, 'none', { stroke: LG, 'stroke-width': 4 }),
    (() => { let xx = 82, out = '', wd = [8, 14, 6, 10, 18, 6, 8, 12, 6, 16, 8, 6, 12, 8, 14, 6, 10, 8]; wd.forEach((b, i) => { out += rect(xx, 90, b, 138, i % 5 === 3 ? I : INK); xx += b + (i % 3 === 0 ? 7 : 6); }); return out; })(),
    path('M150 296 L250 296 L338 160 L62 160 Z', C, { opacity: 0.16 }),
    path('M150 296 L250 296 L300 160 L100 160 Z', C, { opacity: 0.16 }),
    line(42, 160, 358, 160, C, 9, { opacity: 0.3 }), line(48, 160, 352, 160, C, 5),
    rr(120, 290, 160, 64, 22, SL), rr(136, 300, 128, 14, 7, C), rr(146, 328, 108, 12, 6, ID)
  ].join('');
})());

/* 5 cash register */
add('cash-register', 'Cash register', 'cash register till pos checkout point of sale payment store counter retail', [
  blob(), shadow(200, 372, 140, 8),
  rr(262, 82, 46, 90, 8, W), bar(272, 98, 26, 7, CG), bar(272, 114, 26, 7, CG), bar(272, 130, 18, 7, CG),
  rr(188, 118, 24, 58, 6, SL),
  rr(124, 44, 152, 98, 16, SL), rr(134, 54, 132, 78, 8, IP), bar(146, 68, 70, 10, I), bar(146, 88, 46, 8, IL), rr(206, 98, 48, 22, 6, C),
  path(roundPoly([[84, 218], [316, 218], [292, 166], [108, 166]], 0.08), IM),
  rr(66, 212, 268, 124, 20, I), rr(66, 212, 268, 30, 15, IM, { opacity: 0.5 }),
  [0, 1, 2, 3].map(i => circle(130 + i * 34, 190, 8, IP)).join(''), circle(266, 190, 8, C),
  [0, 1, 2, 3].map(i => circle(132 + i * 36, 262, 10, IL)).join(''), [0, 1, 2, 3].map(i => circle(132 + i * 36, 296, 10, IL)).join(''),
  rr(274, 252, 40, 52, 10, C), bar(104, 316, 92, 9, ID, { opacity: 0.6 }),
  path('M104 336 L296 336 L314 352 L86 352 Z', CG), ellipse(150, 344, 16, 5, C), ellipse(190, 344, 16, 5, CD), ellipse(232, 344, 16, 5, C),
  rr(80, 352, 240, 24, 12, IL), bar(172, 360, 56, 8, I)
].join(''));

/* 6 apple */
add('apple', 'Fresh apple', 'apple fruit fresh healthy grocery produce orchard food coral red retail', (() => {
  const a = 'M200 130 C236 92 326 112 322 206 C318 288 262 346 226 338 C212 334 188 334 174 338 C138 346 82 288 78 206 C74 112 164 92 200 130 Z';
  return [
    blob(), shadow(200, 366, 100, 9),
    path(a, CD), clipDef('ap-c', a),
    g(path(a, C, { transform: 'translate(-1 6) scale(.93)' }), { 'clip-path': 'url(#ap-c)' }),
    stroke('M116 190 Q116 148 152 130', W, 13, { opacity: 0.6 }),
    stroke('M200 134 Q198 96 218 62', SL, 12),
    path('M222 98 C246 56 300 50 318 62 C308 104 262 122 222 98 Z', IM),
    path('M222 98 C246 56 300 50 318 62 C300 70 254 82 222 98 Z', IL),
    stroke('M232 96 Q272 80 304 66', W, 4, { opacity: 0.7 })
  ].join('');
})());

/* 7 carrot */
add('carrot', 'Carrot', 'carrot vegetable fresh healthy grocery produce root food coral retail', (() => {
  const leaf = (rot, c) => g(path('M200 138 C168 106 176 50 200 28 C224 50 232 106 200 138 Z', c), { transform: 'rotate(' + rot + ' 200 138)' });
  const body = 'M144 142 Q200 108 256 142 Q262 164 242 238 L212 348 Q200 370 188 348 L158 238 Q138 164 144 142 Z';
  return blob() + shadow(200, 372, 70, 7) + g([
    leaf(-34, IL), leaf(34, IM), leaf(0, I),
    path(body, C), clipDef('ca-c', body),
    g(path('M200 100 H300 V380 H200 Z', CD, { opacity: 0.55 }), { 'clip-path': 'url(#ca-c)' }),
    line(160, 172, 186, 172, W, 5, { opacity: 0.5 }), line(214, 202, 238, 202, W, 5, { opacity: 0.35 }),
    line(168, 238, 190, 238, W, 5, { opacity: 0.5 }), line(208, 276, 226, 276, W, 5, { opacity: 0.35 }),
    stroke('M158 152 Q154 168 160 196', W, 8, { opacity: 0.6 })
  ].join(''), { transform: 'rotate(26 200 220) translate(0 -2) scale(.96)' });
})());

/* 8 bread loaf */
add('bread-loaf', 'Loaf of bread', 'bread loaf bakery baked fresh sourdough food grocery breakfast toast retail', (() => {
  const b = 'M52 250 C40 176 100 134 200 134 C300 134 360 176 348 250 C346 296 316 322 280 322 L120 322 C84 322 54 296 52 250 Z';
  const inner = 'M70 246 C62 190 112 152 200 152 C288 152 338 190 330 246 C328 282 304 302 276 302 L124 302 C96 302 72 282 70 246 Z';
  const cut = x => g(rr(x - 13, 168, 26, 84, 13, CD) + rr(x - 6, 174, 12, 70, 6, IV, { opacity: 0.85 }), { transform: 'rotate(-28 ' + x + ' 210)' });
  return [
    blob(), shadow(200, 352, 150, 9), rr(46, 326, 308, 26, 13, LG), rr(46, 326, 308, 9, 4, W, { opacity: 0.6 }),
    path(b, CD), path(inner, C), clipDef('bl-c', inner),
    g(path('M260 130 H350 V330 H260 Z', CD, { opacity: 0.35 }) + path('M60 280 Q200 312 340 280 V330 H60 Z', CD, { opacity: 0.3 }), { 'clip-path': 'url(#bl-c)' }),
    stroke('M92 214 Q104 176 156 166', W, 12, { opacity: 0.55 }),
    cut(140), cut(200), cut(260),
    circle(112, 236, 4, IV, { opacity: 0.8 }), circle(302, 226, 4, IV, { opacity: 0.8 }), circle(286, 270, 3, IV, { opacity: 0.7 }), circle(124, 270, 3, IV, { opacity: 0.7 })
  ].join('');
})());

/* 9 milk carton */
add('milk-carton', 'Milk carton', 'milk carton dairy drink gable top fridge grocery breakfast calcium retail', [
  blob(), shadow(200, 372, 100, 8),
  path('M112 176 L240 176 L240 366 Q240 372 234 372 L118 372 Q112 372 112 366 Z', W),
  path('M240 176 L298 156 L298 352 Q298 358 292 361 L240 372 Z', CG),
  path('M112 176 L240 176 L296 156 L224 116 L138 116 Z', IP),
  path('M240 176 L296 156 L224 116 L216 124 Z', LG),
  rr(142, 90, 82, 28, 6, IL), rr(142, 90, 40, 28, 6, IP, { opacity: 0.8 }),
  rr(236, 112, 38, 24, 6, I, { transform: 'rotate(-14 255 124)' }),
  path('M112 224 L240 224 L240 316 L112 316 Z', I), path('M240 224 L298 206 L298 296 L240 316 Z', ID),
  circle(150, 270, 20, W), path('M150 252 Q162 270 150 288 Q138 270 150 252 Z', C),
  bar(180, 252, 46, 10, W), bar(180, 272, 36, 10, IL), bar(180, 292, 26, 10, IL),
  bar(128, 336, 90, 8, IL), bar(256, 242, 28, 8, W, { opacity: 0.55 })
].join(''));

/* 10 egg carton */
add('egg-carton', 'Open egg carton with eggs', 'egg carton eggs dozen dairy breakfast farm fresh grocery protein retail', (() => {
  const egg = (x, y, c) => ellipse(x, y, 34, 42, c) + ellipse(x - 12, y - 14, 9, 14, W, { opacity: 0.7, transform: 'rotate(18 ' + (x - 12) + ' ' + (y - 14) + ')' });
  return [
    blob(), shadow(200, 360, 150, 9),
    path(roundPoly([[104, 64], [296, 64], [334, 212], [66, 212]], 0.07), IM), path(roundPoly([[116, 78], [284, 78], [316, 198], [84, 198]], 0.07), IL), bar(124, 112, 80, 12, W, { opacity: 0.8 }), bar(124, 136, 54, 10, W, { opacity: 0.55 }), circle(262, 128, 18, C),
    rr(52, 226, 296, 128, 24, IL),
    [0, 1, 2].map(i => ellipse(122 + i * 78, 268, 38, 24, IM)).join(''),
    egg(122, 246, W), egg(200, 242, IP), egg(278, 246, W),
    path('M52 272 Q122 300 200 272 Q278 300 348 272 L348 330 Q348 354 324 354 L76 354 Q52 354 52 330 Z', IL),
    path('M52 272 Q122 300 200 272 Q278 300 348 272 L348 292 Q278 320 200 292 Q122 320 52 292 Z', IP, { opacity: 0.5 }),
    rr(52, 322, 296, 32, 16, IM, { opacity: 0.3 })
  ].join('');
})());

/* 11 paper bag */
add('paper-bag', 'Grocery paper bag', 'paper bag grocery shopping carry takeaway eco packaging store retail', [
  blob(), shadow(205, 372, 120, 8),
  stroke('M150 142 C140 40 260 40 250 142', I, 9), circle(150, 142, 9, ID), circle(250, 142, 9, ID),
  path('M98 132 L296 132 L296 360 Q296 372 284 372 L110 372 Q98 372 98 360 Z', IL),
  path('M296 132 L338 108 L338 340 Q338 350 330 354 L296 372 Z', IM),
  path('M98 132 L296 132 L338 108 L140 108 Z', IP),
  path('M98 132 L296 132 L296 176 L98 176 Z', IP),
  path('M296 132 L338 108 L338 152 L296 176 Z', IL),
  line(98, 176, 296, 176, IL, 4),
  rr(138, 218, 118, 98, 14, W), circle(197, 250, 17, C), bar(160, 280, 74, 10, IM), bar(172, 298, 50, 8, IL),
  rr(256, 172, 22, 10, 5, ID, { opacity: 0.0 })
].join(''));

/* 12 refrigerator */
add('refrigerator', 'Double-door refrigerator', 'refrigerator fridge freezer kitchen appliance cold food storage grocery home retail', [
  blob(), shadow(200, 376, 100, 8),
  rr(108, 34, 184, 336, 22, ID),
  rr(108, 34, 184, 336, 22, I),
  rr(108, 34, 92, 336, 22, IM, { opacity: 0.45 }),
  rr(120, 46, 160, 106, 14, I), rr(120, 46, 80, 106, 14, IM, { opacity: 0.5 }),
  rr(120, 164, 160, 192, 14, I), rr(120, 164, 80, 192, 14, IM, { opacity: 0.5 }),
  line(120, 158, 280, 158, ID, 8),
  rr(256, 62, 12, 54, 6, IP), rr(256, 182, 12, 90, 6, IP),
  rr(140, 66, 54, 32, 8, SL), circle(156, 82, 6, C), bar(168, 77, 18, 8, IL),
  rr(148, 206, 44, 52, 6, W, { transform: 'rotate(-4 170 232)' }), bar(155, 218, 28, 7, IL, { transform: 'rotate(-4 170 232)' }), bar(155, 232, 20, 7, IL, { transform: 'rotate(-4 170 232)' }),
  circle(196, 206, 9, C),
  rr(128, 366, 28, 10, 5, SL), rr(244, 366, 28, 10, 5, SL)
].join(''));

/* 13 store front */
add('store-front', 'Small shop with awning', 'store shop front awning storefront market boutique small business retail open door', (() => {
  let aw = '';
  for (let i = 0; i < 7; i++) {
    const x0 = 46 + i * 44, w = 44;
    aw += path('M' + x0 + ' 100 H' + (x0 + w) + ' V166 Q' + (x0 + w / 2) + ' 200 ' + x0 + ' 166 Z', i % 2 ? C : I);
  }
  return [
    blob(), shadow(200, 366, 160, 8),
    rr(66, 168, 268, 190, 8, IL), rr(66, 168, 124, 190, 8, IP, { opacity: 0.55 }),
    rr(30, 346, 340, 20, 10, CG),
    rr(130, 36, 140, 48, 12, ID), bar(158, 52, 84, 10, IL), bar(172, 68, 56, 8, I),
    rr(46, 84, 308, 24, 8, ID), aw,
    rr(156, 232, 88, 124, 10, I), rr(168, 244, 64, 100, 6, IM), circle(224, 300, 7, C),
    rr(78, 214, 62, 66, 8, I), rr(88, 224, 42, 46, 4, IP), line(94, 262, 120, 232, W, 5, { opacity: 0.8 }),
    rr(260, 214, 62, 66, 8, I), rr(270, 224, 42, 46, 4, IP), line(276, 262, 302, 232, W, 5, { opacity: 0.8 }),
    rr(256, 292, 70, 12, 6, I, { opacity: 0 })
  ].join('');
})());

/* 14 product shelf */
add('product-shelf', 'Shelf with bottles and boxes', 'shelf shelves products bottles boxes supermarket aisle display stock inventory retail', (() => {
  const bottle = (x, base, h, c, lab) => rr(x + 8, base - h, 16, 16, 5, c) + rr(x, base - h + 12, 32, h - 12, 9, c) + rr(x, base - h * 0.55, 32, h * 0.3, 4, lab || W, { opacity: 0.9 }) + rr(x + 4, base - h + 20, 7, h * 0.35, 3, W, { opacity: 0.35 });
  const box = (x, base, w, h, c, lab) => rr(x, base - h, w, h, 6, c) + rr(x, base - h, w * 0.4, h, 6, W, { opacity: 0.18 }) + bar(x + 8, base - h * 0.62, w - 16, 9, lab || W, { opacity: 0.9 }) + bar(x + 8, base - h * 0.4, (w - 16) * 0.6, 7, lab || W, { opacity: 0.6 });
  const jar = (x, base, c) => rr(x, base - 56, 44, 56, 12, c) + rr(x - 2, base - 66, 48, 14, 6, SL) + rr(x + 6, base - 38, 32, 20, 5, W, { opacity: 0.9 });
  return [
    blob(), rr(52, 46, 296, 322, 14, PN), rr(52, 46, 296, 322, 14, 'none', { stroke: CG, 'stroke-width': 4 }),
    rr(52, 46, 296, 322, 14, IV, { opacity: 0.6 }),
    bottle(72, 134, 76, C, W), bottle(112, 134, 92, I, IP), bottle(152, 134, 70, IL, I), box(196, 134, 56, 84, IM, W), box(260, 134, 66, 62, C, W),
    box(70, 238, 62, 76, I, IP), box(140, 238, 52, 92, IL, I), jar(204, 238, C), bottle(262, 238, 84, IM, W), bottle(298, 238, 64, IL, I),
    jar(72, 342, IL), box(126, 342, 70, 62, C, W), bottle(208, 342, 78, I, IP), box(250, 342, 74, 86, IP, IM),
    rr(44, 134, 312, 14, 7, I), rr(44, 238, 312, 14, 7, I), rr(44, 342, 312, 16, 8, I),
    rr(44, 134, 130, 6, 3, IM, { opacity: 0.8 }), rr(44, 238, 130, 6, 3, IM, { opacity: 0.8 }), rr(44, 342, 130, 6, 3, IM, { opacity: 0.8 })
  ].join('');
})());

/* 15 produce crate */
add('produce-crate', 'Crate of apples and lemons', 'crate produce fruit apples lemons market farm fresh wooden grocery harvest retail', (() => {
  const apple = (x, y, r) => circle(x, y, r, CD) + circle(x - 3, y - 3, r * 0.92, C) + stroke('M' + (x - r * 0.55) + ' ' + (y - r * 0.3) + ' Q' + (x - r * 0.5) + ' ' + (y - r * 0.7) + ' ' + (x - r * 0.15) + ' ' + (y - r * 0.82), W, 7, { opacity: 0.55 }) + stroke('M' + x + ' ' + (y - r + 4) + ' Q' + x + ' ' + (y - r - 10) + ' ' + (x + 8) + ' ' + (y - r - 20), SL, 6);
  const lemon = (x, y, rot) => g(ellipse(x, y, 46, 33, CD) + ellipse(x - 2, y - 3, 43, 29, C) + ellipse(x - 14, y - 12, 15, 6, W, { opacity: 0.65, transform: 'rotate(-16 ' + (x - 14) + ' ' + (y - 12) + ')' }) + circle(x + 46, y, 5, CD) + circle(x - 46, y, 5, CD), { transform: 'rotate(' + rot + ' ' + x + ' ' + y + ')' });
  return [
    blob(), shadow(200, 366, 150, 9),
    rr(70, 214, 260, 120, 8, ID),
    apple(100, 168, 40), apple(200, 134, 46), apple(250, 166, 36), lemon(300, 170, -14), lemon(160, 176, 8),
    rr(56, 206, 288, 40, 8, IP), rr(56, 250, 288, 40, 8, IL), rr(56, 296, 288, 40, 8, IM),
    rr(56, 206, 288, 10, 5, W, { opacity: 0.8 }), rr(56, 250, 288, 8, 4, IP, { opacity: 0.8 }), rr(56, 296, 288, 8, 4, IL, { opacity: 0.7 }),
    line(56, 247, 344, 247, ID, 4), line(56, 293, 344, 293, ID, 4), line(56, 338, 344, 338, ID, 4),
    rr(56, 196, 30, 164, 10, I), rr(314, 196, 30, 164, 10, ID),
    rr(56, 196, 12, 164, 6, IM, { opacity: 0.8 }),
    [226, 270, 316].map(y => circle(71, y, 4, IV) + circle(329, y, 4, IP)).join(''),
    rr(56, 350, 288, 12, 6, ID)
  ].join('');
})());

/* 16 takeaway cup */
add('takeaway-cup', 'Takeaway coffee cup', 'coffee cup takeaway takeout hot drink cafe tea latte lid sleeve to go retail', (() => {
  const b = 'M108 156 L292 156 L264 352 Q262 364 250 364 L150 364 Q138 364 136 352 Z';
  return [
    blob(), shadow(200, 372, 100, 8),
    path(b, W), clipDef('cp-c', b),
    g(path('M200 140 H310 V380 H200 Z', LG, { opacity: 0.9 }) + path('M104 150 H150 V380 H104 Z', W) + path('M100 210 H300 V300 H100 Z', C) + path('M200 210 H300 V300 H200 Z', CD, { opacity: 0.55 }), { 'clip-path': 'url(#cp-c)' }),
    bar(150, 236, 70, 12, W), bar(150, 258, 46, 10, W, { opacity: 0.8 }),
    rr(92, 124, 216, 38, 14, I), rr(92, 124, 100, 38, 14, IM, { opacity: 0.6 }),
    rr(114, 82, 172, 48, 18, IM), rr(114, 82, 80, 48, 18, IL, { opacity: 0.5 }),
    rr(208, 96, 54, 12, 6, ID)
  ].join('');
})());

/* 17 ice cream cone */
add('ice-cream-cone', 'Ice cream cone', 'ice cream cone scoop dessert sweet waffle treat summer cold gelato shop retail', (() => {
  const cone = 'M126 236 L274 236 L206 382 Q200 392 194 382 Z';
  let waffle = '';
  for (let i = -6; i < 8; i++) waffle += line(110 + i * 26, 230, 180 + i * 26, 400, IM, 5, { opacity: 0.55 }) + line(300 + i * -26, 230, 230 + i * -26, 400, IM, 5, { opacity: 0.55 });
  return [
    blob(), shadow(200, 380, 40, 6),
    circle(204, 112, 62, IP), path('M160 80 A52 52 0 0 1 196 56', 'none', { stroke: W, 'stroke-width': 10, 'stroke-linecap': 'round', opacity: 0.8 }),
    path(cone, IL), clipDef('ic-c', cone), g(waffle + path('M270 220 H300 V400 H230 Z', IM, { opacity: 0.4 }), { 'clip-path': 'url(#ic-c)' }),
    path('M118 206 C116 110 284 110 282 206 Q282 232 258 234 Q248 234 246 252 Q244 276 228 276 Q212 276 212 254 Q210 236 190 236 L166 236 Q118 236 118 206 Z', C),
    path('M226 140 C260 150 276 176 276 206 Q276 232 258 234 Q248 234 246 252 Q244 276 228 276 Q212 276 212 254 Q210 236 190 236 L250 236 Q280 200 226 140 Z', CD, { opacity: 0.45 }),
    path('M148 168 Q156 140 190 130', 'none', { stroke: W, 'stroke-width': 12, 'stroke-linecap': 'round', opacity: 0.6 }),
    circle(204, 54, 12, CD), circle(201, 51, 4, W, { opacity: 0.7 })
  ].join('');
})());

/* 18 pizza slice */
add('pizza-slice', 'Pizza slice', 'pizza slice pepperoni cheese italian food fast food takeaway lunch restaurant menu retail', (() => {
  const t = 'M92 120 L308 120 Q312 120 310 128 L206 346 Q200 358 194 346 L90 128 Q88 120 92 120 Z';
  const ch = 'M104 138 L296 138 L206 328 Q200 336 194 328 Z';
  return [
    blob(), shadow(200, 372, 90, 7),
    path(t, CD), clipDef('pz-c', ch),
    path(ch, IL),
    g(path('M204 130 L300 130 L204 330 Z', IM, { opacity: 0.35 }) + path('M100 130 L300 130 L300 160 Q250 178 200 166 Q150 178 100 160 Z', ID, { opacity: 0.25 }), { 'clip-path': 'url(#pz-c)' }),
    path('M104 150 L128 150 L128 172 Q118 184 110 172 Z M170 150 L196 150 L196 164 Q184 176 172 164 Z M238 150 L264 150 L264 170 Q250 182 238 170 Z', W, { opacity: 0.0 }),
    [[148, 186, 22], [240, 190, 22], [198, 252, 22]].map(p => circle(p[0], p[1], p[2], CD) + circle(p[0] - 2, p[1] - 3, p[2] - 5, C) + circle(p[0] - 8, p[1] - 8, 4, W, { opacity: 0.6 })).join(''),
    circle(204, 300, 7, W, { opacity: 0.9 }), circle(176, 222, 6, W, { opacity: 0.85 }), circle(262, 232, 6, W, { opacity: 0.0 }),
    rr(60, 90, 280, 56, 28, CD), rr(60, 90, 280, 42, 21, C), rr(74, 98, 150, 12, 6, W, { opacity: 0.45 }), rr(250, 100, 90, 40, 20, CD, { opacity: 0.45 }),
    line(110, 128, 120, 138, CD, 4), line(190, 130, 184, 140, CD, 4), line(270, 128, 276, 138, CD, 4),
    path('M112 146 Q112 168 124 168 Q136 168 136 148 Z', W), path('M184 146 Q184 176 198 176 Q212 176 212 148 Z', W), path('M262 146 Q262 164 272 164 Q282 164 282 146 Z', W)
  ].join('');
})());

/* 19 discount badge */
add('discount-badge', 'Discount starburst badge', 'discount badge starburst sale offer deal promotion label coupon off savings retail', [
  blob(),
  path(softStar(206, 208, 16, 176, 146, -90, 0.2), CD, { opacity: 0.9 }),
  path(softStar(200, 200, 16, 176, 146, -90, 0.2), C),
  path(softStar(200, 200, 16, 176, 146, -90, 0.2), W, { opacity: 0.0 }),
  circle(200, 200, 116, CD), circle(200, 200, 106, W),
  circle(200, 200, 106, 'none', { stroke: IP, 'stroke-width': 4 }),
  bar(130, 160, 140, 26, C), bar(150, 204, 100, 18, IL), bar(168, 238, 64, 14, IP),
  circle(120, 150, 8, W, { opacity: 0.7 })
].join(''));

/* 20 loyalty card */
add('loyalty-card', 'Loyalty punch card', 'loyalty card punch card stamp rewards points customer coffee shop membership retail', (() => {
  let dots = '';
  for (let r = 0; r < 2; r++) for (let c = 0; c < 5; c++) {
    const n = r * 5 + c, x = 102 + c * 49, y = 214 + r * 56;
    dots += n < 6 ? circle(x, y, 21, C) + softStar(x, y, 5, 11, 5, -90, 0.2).replace(/^/, '').replace(/^(.*)$/, (d) => path(d, W)) : circle(x, y, 21, IV) + circle(x, y, 21, 'none', { stroke: IL, 'stroke-width': 4 });
  }
  return [
    blob(), shadow(200, 346, 140, 8),
    g([
      rr(48, 82, 304, 236, 24, ID, { transform: 'translate(0 8)' }),
      rr(48, 82, 304, 236, 24, W), rr(48, 82, 304, 68, 24, I), rr(48, 120, 304, 30, 0, I),
      circle(90, 116, 18, C), bar(122, 104, 108, 12, IL), bar(122, 124, 70, 10, IP, { opacity: 0.7 }), bar(280, 108, 48, 14, W, { opacity: 0.9 }),
      dots, bar(76, 292, 100, 8, LG)
    ].join(''), { transform: 'rotate(-6 200 200)' })
  ].join('');
})());

module.exports = { pack: { id: 'gfx-lib-retail', title: 'Grocery and retail', group: 'design', tags: 'grocery retail store shop' }, items };
