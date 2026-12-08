'use strict';
/* Library: clothing, payments, WiFi stickers, office and app mockups. No people. Modern flat SaaS look, light from the top left. */
const K = require('../../kit');
const { f, pt, svg, path, rect, circle, ellipse, line, g, stroke, rrect, polar, roundPoly, mirrorX, mix, rng, star } = K;

const IN = '#4f46e5', DI = '#3730a3', MI = '#6366f1', LI = '#a5b4fc', PI = '#e0e7ff', VP = '#eef2ff';
const CO = '#ff7a59', DC = '#f0583a', INK = '#1e2433', SL = '#2b3346', GR = '#94a3b8', LG = '#e2e8f0', PN = '#f1f5f9', CG = '#cbd5e1', W = '#ffffff';

const items = [];
const add = (slug, title, tags, body) => items.push({ id: 'gx-lib-' + slug, title, tags, svg: svg(0, 0, body, '0 0 400 400') });
const bg = (c, r) => circle(200, 200, r || 172, c || PI);
const lin = (id, stops, x1, y1, x2, y2) => '<linearGradient id="' + id + '" x1="' + f(x1 || 0) + '" y1="' + f(y1 || 0) + '" x2="' + f(x2 == null ? 1 : x2) + '" y2="' + f(y2 == null ? 1 : y2) + '">' +
  stops.map(s => '<stop offset="' + s[0] + '" stop-color="' + s[1] + '"/>').join('') + '</linearGradient>';
const defs = (s) => '<defs>' + s + '</defs>';
const url = (id) => 'url(#' + id + ')';
const bar = (x, y, w, h, c, a) => path(rrect(x, y, w, h, h / 2), c, a);
const arc = (cx, cy, r, a0, a1) => { const p0 = polar(cx, cy, r, a0), p1 = polar(cx, cy, r, a1); return 'M' + pt(p0[0], p0[1]) + 'A' + f(r) + ' ' + f(r) + ' 0 0 1 ' + pt(p1[0], p1[1]); };
const shadowE = (cx, cy, rx, ry, op) => ellipse(cx, cy, rx, ry, INK, { opacity: op || 0.1 });

/* 1 t-shirt */
(function () {
  const body = 'M168 82L96 106L44 178L88 208L114 172V326Q114 338 126 338H274Q286 338 286 326V172L312 208L356 178L304 106L232 82Q200 124 168 82Z';
  const lsl = 'M168 82L96 106L44 178L88 208L114 172Z';
  const b = bg() + shadowE(200, 352, 120, 9, 0.1) +
    path(body, IN, { stroke: IN, 'stroke-width': 8, 'stroke-linejoin': 'round' }) +
    rect(236, 172, 50, 166, DI, { opacity: 0.3 }) +
    path(lsl, MI, { stroke: MI, 'stroke-width': 8, 'stroke-linejoin': 'round' }) +
    mirrorX(path('M168 82L96 106L44 178L88 208L114 172Z', DI, { stroke: DI, 'stroke-width': 8, 'stroke-linejoin': 'round', opacity: 0.55 }), 200) +
    line(46, 192, 90, 220, DI, 9, { opacity: 0.35 }) + line(354, 192, 310, 220, DI, 9, { opacity: 0.35 }) +
    rect(114, 190, 172, 30, CO) + rect(114, 214, 172, 6, DC) +
    path('M168 84Q200 62 232 84Q200 124 168 84Z', DI) +
    stroke('M168 84Q200 124 232 84', LI, 8) +
    rect(114, 322, 172, 16, DI, { opacity: 0.25 });
  add('tshirt', 'Flat-lay t-shirt', 'tshirt t-shirt shirt clothing apparel fashion tee merch brand clothes crew neck', b);
})();

/* 2 hoodie */
(function () {
  const slv = 'M138 112L90 130Q58 142 54 174L44 292L96 304L120 196Z';
  const cuff = 'M44 292L96 304L92 332L38 320Z';
  const side = path(slv, MI, { stroke: MI, 'stroke-width': 6, 'stroke-linejoin': 'round' }) +
    path('M84 134Q60 148 58 180L50 262Q78 250 104 226L118 196Z', DI, { opacity: 0.22 }) +
    stroke('M56 206Q86 214 112 246', DI, 6, { opacity: 0.7 }) +
    stroke('M60 232Q82 238 100 258', DI, 4, { opacity: 0.4 }) +
    stroke('M96 130Q76 150 70 190', LI, 4, { opacity: 0.6 }) +
    path(cuff, DI, { stroke: DI, 'stroke-width': 4, 'stroke-linejoin': 'round' }) +
    line(52, 296, 48, 322, IN, 3) + line(64, 300, 60, 326, IN, 3) + line(76, 302, 72, 328, IN, 3) + line(88, 304, 84, 330, IN, 3);
  const b = bg(PI) + shadowE(200, 364, 134, 8, 0.12) +
    path('M138 120Q126 30 200 28Q274 30 262 120Z', W, { stroke: LI, 'stroke-width': 6, 'stroke-linejoin': 'round' }) +
    stroke('M160 118Q152 62 200 58Q248 62 240 118', LI, 5) +
    path(rrect(116, 100, 168, 258, 24), IN) +
    side + mirrorX(side, 200) +
    rect(124, 108, 14, 232, W, { opacity: 0.12 }) +
    path(rrect(116, 334, 168, 26, [0, 0, 20, 20]), DI) +
    stroke('M140 346H260', IN, 3) +
    path('M158 108Q196 150 242 108Q252 128 238 150Q200 170 160 150Q148 128 158 108Z', PI, { stroke: LI, 'stroke-width': 4, 'stroke-linejoin': 'round' }) +
    path('M164 112Q198 152 238 112', 'none', { stroke: LI, 'stroke-width': 5, 'stroke-linecap': 'round' }) +
    stroke('M176 152V212', W, 6) + stroke('M224 152V212', W, 6) + rect(172, 208, 8, 16, CO) + rect(220, 208, 8, 16, CO) +
    path('M144 252H256L276 326H124Z', DI) +
    stroke('M146 256L128 322', MI, 4) + stroke('M254 256L272 322', MI, 4) +
    path('M146 252H254', 'none', { stroke: MI, 'stroke-width': 4 }) +
    stroke('M154 262Q176 296 154 322', IN, 4, { opacity: 0.8 }) + stroke('M246 262Q224 296 246 322', IN, 4, { opacity: 0.8 });
  add('hoodie', 'Flat-lay hoodie', 'hoodie sweatshirt hood clothing apparel pullover streetwear fashion merch clothes', b);
})();

/* 3 sneaker */
(function () {
  const upper = 'M64 284L58 196Q56 160 84 154L128 150Q146 170 178 176Q214 204 256 218L306 232Q358 244 360 272L360 284Z';
  const laces = [0, 1, 2, 3, 4].map(i => {
    const x = 196 + i * 20, y = 186 + i * 9.6;
    return line(x - 6, y + 10, x + 6, y - 10, W, 7) + circle(x - 6, y + 10, 3, INK) + circle(x + 6, y - 10, 3, INK);
  }).join('');
  const b = defs('<clipPath id="sn-up"><path d="' + upper + '"/></clipPath>') +
    bg(VP) + shadowE(204, 330, 164, 9, 0.14) +
    path('M158 176Q140 118 168 108Q198 100 206 124L214 204Z', W, { stroke: GR, 'stroke-width': 4, 'stroke-linejoin': 'round' }) +
    path('M162 150Q150 116 170 108Q192 102 200 120Q184 112 162 150Z', LG) +
    path(upper, CO) +
    g(path('M62 150H122Q108 220 124 286H56Z', DC) +
      path('M296 226Q352 236 366 262V290H282Q312 262 296 226Z', DC) +
      stroke('M72 258Q150 232 238 262', W, 9) +
      0, { 'clip-path': url('sn-up') }) +
    stroke('M188 188Q228 208 274 228', DC, 24) +
    laces +
    stroke('M84 154Q108 148 128 150Q146 170 178 176', DI, 9) +
    stroke('M86 158Q108 154 126 156', LI, 3, { opacity: 0.6 }) +
    path('M58 164Q44 130 60 118Q74 112 84 126L84 156Z', DC) +
    stroke('M316 250Q344 256 350 270', W, 4, { opacity: 0.5 }) +
    path('M44 286Q44 276 56 276H336Q366 278 366 298Q366 302 360 302H54Q44 302 44 292Z', W) +
    stroke('M50 292H356', LG, 3) +
    path('M46 302H360Q368 302 364 312Q360 320 346 320H64Q46 320 46 306Z', INK) +
    [0, 1, 2, 3, 4, 5, 6, 7].map(i => line(76 + i * 32, 308, 84 + i * 32, 308, SL, 3)).join('');
  add('sneaker', 'Side-view sneaker', 'sneaker shoe trainer footwear running sports fashion sole laces coral shop', b);
})();

/* 4 clothes hanger */
(function () {
  const shirt = 'M168 120L96 150L52 218L96 242L124 204V336Q124 346 134 346H266Q276 346 276 336V204L304 242L348 218L304 150L232 120Q200 156 168 120Z';
  const b = bg() +
    path(shirt, IN, { stroke: IN, 'stroke-width': 8, 'stroke-linejoin': 'round' }) +
    path('M168 120L96 150L52 218L96 242L124 204Z', MI, { stroke: MI, 'stroke-width': 8, 'stroke-linejoin': 'round' }) +
    rect(240, 204, 36, 142, DI, { opacity: 0.3 }) +
    mirrorX(path('M168 120L96 150L52 218L96 242L124 204Z', DI, { opacity: 0.5, stroke: DI, 'stroke-width': 8, 'stroke-linejoin': 'round' }), 200) +
    path('M168 122Q200 104 232 122Q200 158 168 122Z', DI) +
    stroke('M168 122Q200 158 232 122', LI, 8) +
    rect(142, 220, 40, 38, CO) + rect(142, 252, 40, 6, DC) +
    stroke('M200 150V340', DI, 4, { opacity: 0.4 }) +
    stroke('M70 164L200 104L330 164', SL, 7) +
    stroke('M200 106V92Q200 78 214 76Q236 72 234 54Q230 34 210 36Q190 38 190 56', SL, 7);
  add('clothes-hanger', 'Shirt on a hanger', 'hanger shirt clothes wardrobe closet clothing boutique shop laundry fashion store', b);
})();

/* 5 tote bag */
(function () {
  const b = defs(lin('tb-g', [[0, MI], [0.55, IN], [1, DI]], 0, 0, 1, 0.3)) +
    bg(VP) + shadowE(200, 366, 118, 8, 0.1) +
    stroke('M152 168C152 64 248 64 248 168', DI, 13) +
    path('M86 150H314L322 346Q322 362 306 362H94Q78 362 78 346Z', url('tb-g')) +
    path('M86 150H314L316 190H84Z', DI, { opacity: 0.35 }) +
    rect(84, 190, 232, 4, DI, { opacity: 0.4 }) +
    path('M298 194L322 346Q322 362 306 362H280Z', DI, { opacity: 0.3 }) +
    stroke('M138 168C138 52 262 52 262 168', MI, 14) +
    stroke('M141 120C150 76 170 62 200 62', LI, 4, { opacity: 0.6 }) +
    circle(138, 170, 11, LI) + circle(262, 170, 11, LI) + circle(138, 170, 4, IN) + circle(262, 170, 4, IN) +
    path(rrect(150, 236, 100, 78, 12), CO) +
    path(rrect(150, 236, 100, 20, [12, 12, 0, 0]), W, { opacity: 0.18 }) +
    path(rrect(158, 244, 84, 62, 8), 'none', { stroke: W, 'stroke-width': 3, 'stroke-dasharray': '8 7', 'stroke-linecap': 'round', opacity: 0.8 }) +
    bar(172, 262, 56, 10, W) + bar(172, 282, 38, 9, W, { opacity: 0.75 });
  add('tote-bag', 'Fashion tote bag', 'tote bag shopping bag fashion handbag carry canvas eco shop retail brand merch', b);
})();

/* 6 wifi sticker */
(function () {
  const cx = 200, cy = 262;
  const b = circle(206, 208, 172, DI, { opacity: 0.18 }) + circle(200, 200, 172, PI) + circle(200, 200, 152, W) +
    circle(200, 200, 138, 'none', { stroke: PI, 'stroke-width': 3, 'stroke-dasharray': '2 9', 'stroke-linecap': 'round' }) +
    stroke(arc(cx, cy, 128, -135, -45), IN, 20) + stroke(arc(cx, cy, 86, -135, -45), IN, 20) + stroke(arc(cx, cy, 44, -135, -45), IN, 20) +
    circle(cx, cy, 16, CO);
  add('wifi-sticker', 'Round WiFi sticker', 'wifi sticker wireless internet signal cafe hotspot free wifi network sign decal', b);
})();

/* 7 contactless card */
(function () {
  const b = defs(lin('cc-g', [[0, MI], [1, DI]])) + bg() +
    g(path(rrect(80, 118, 250, 160, 22), CO), { transform: 'rotate(-6 200 200)' }) +
    g(path(rrect(70, 120, 260, 164, 22), DC, { opacity: 0.0 }) + path(rrect(68, 124, 264, 164, 22), DI, { opacity: 0.35 }) +
      path(rrect(70, 118, 260, 164, 22), url('cc-g')) +
      path(rrect(70, 118, 260, 60, [22, 22, 0, 0]), W, { opacity: 0.08 }) +
      path(rrect(94, 158, 46, 36, 8), LI) + rect(94, 174, 46, 3, MI) + rect(114, 158, 3, 36, MI) + path(rrect(106, 168, 22, 14, 4), 'none', { stroke: MI, 'stroke-width': 3 }) +
      stroke(arc(238, 204, 20, -50, 50), W, 7) + stroke(arc(238, 204, 38, -50, 50), W, 7) + stroke(arc(238, 204, 56, -50, 50), W, 7) +
      bar(94, 240, 70, 11, W, { opacity: 0.85 }) + bar(176, 240, 40, 11, W, { opacity: 0.5 }) +
      circle(290, 246, 12, CO) + circle(304, 246, 12, LI, { opacity: 0.9 }),
      { transform: 'rotate(-16 200 200)' });
  add('contactless-card', 'Contactless payment card', 'contactless card tap pay nfc payment debit credit chip wireless bank checkout', b);
})();

/* 8 credit card */
(function () {
  const b = defs(lin('cr-g', [[0, MI], [1, DI]])) + bg() +
    g(path(rrect(60, 112, 296, 184, 24), CO), { transform: 'rotate(8 200 200)' }) +
    path(rrect(48, 120, 296, 184, 24), DI, { opacity: 0.3 }) +
    path(rrect(44, 108, 296, 184, 24), url('cr-g')) +
    rect(44, 140, 296, 38, INK) +
    path(rrect(70, 198, 46, 36, 8), LI) + rect(70, 214, 46, 3, MI) + rect(90, 198, 3, 36, MI) +
    bar(70, 252, 50, 12, W) + bar(130, 252, 50, 12, W) + bar(190, 252, 50, 12, W, { opacity: 0.7 }) +
    circle(282, 256, 18, CO) + circle(304, 256, 18, LI, { opacity: 0.9 }) +
    bar(236, 206, 70, 9, W, { opacity: 0.5 });
  add('credit-card', 'Credit card', 'credit card bank payment debit chip stripe money checkout finance shopping plastic', b);
})();

/* 9 card terminal */
(function () {
  const keys = [];
  for (let r = 0; r < 4; r++) for (let c = 0; c < 3; c++) keys.push(circle(160 + c * 40, 224 + r * 33, 10, r === 3 && c === 2 ? CO : (r === 3 && c === 0 ? DC : GR)));
  const b = bg() + shadowE(200, 372, 90, 7, 0.12) +
    g(path(rrect(158, 24, 84, 120, 12), IN) + path(rrect(172, 50, 30, 24, 5), LI), { transform: 'rotate(0)' }) +
    path(rrect(106, 76, 188, 292, 28), INK) +
    path(rrect(106, 76, 100, 292, [28, 0, 0, 28]), SL) +
    path(rrect(150, 78, 100, 12, 6), INK) +
    path(rrect(128, 104, 144, 92, 12), PN) +
    path(rrect(128, 104, 144, 92, 12), 'none', { stroke: GR, 'stroke-width': 3 }) +
    bar(142, 120, 70, 10, CG) + bar(142, 138, 46, 9, LG) +
    circle(246, 160, 17, CO) + stroke('M238 160L244 166L255 154', W, 4.5) + bar(142, 170, 56, 12, IN) +
    keys.join('') +
    path(rrect(128, 210, 144, 4, 2), SL, { opacity: 0.0 });
  add('card-terminal', 'Card payment terminal', 'card terminal pos machine payment reader tap swipe checkout shop retail point of sale', b);
})();

/* 10 qr code */
(function () {
  const N = 21, m = 14, o = 53, r = rng(7);
  const grid = [];
  for (let y = 0; y < N; y++) { grid.push([]); for (let x = 0; x < N; x++) grid[y].push(r() > 0.5); }
  const inFinder = (x, y) => (x < 8 && y < 8) || (x > N - 9 && y < 8) || (x < 8 && y > N - 9);
  let d = '';
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    if (inFinder(x, y)) continue;
    let on = grid[y][x];
    if (y === 6) on = x % 2 === 0; if (x === 6) on = y % 2 === 0;
    if (on) d += 'M' + f(o + x * m) + ' ' + f(o + y * m) + 'h' + m + 'v' + m + 'h-' + m + 'Z';
  }
  const finder = (fx, fy) => path(rrect(o + fx * m, o + fy * m, 7 * m, 7 * m, 12), INK) + path(rrect(o + (fx + 1) * m, o + (fy + 1) * m, 5 * m, 5 * m, 8), W) + path(rrect(o + (fx + 2) * m, o + (fy + 2) * m, 3 * m, 3 * m, 5), CO === 'x' ? CO : INK);
  const b = bg() + path(rrect(40, 42, 330, 330, 30), DI, { opacity: 0.18 }) + path(rrect(30, 30, 340, 340, 30), W) +
    path(d, INK) + finder(0, 0) + finder(N - 7, 0) + finder(0, N - 7) +
    path(rrect(o + 15 * m, o + 15 * m, 4 * m, 4 * m, 8), CO, { opacity: 0 });
  add('qr-code', 'QR code', 'qr code scan square code payment link menu scan to pay barcode pattern upi checkout', b);
})();

/* 11 coin stack */
(function () {
  const rx = 78, ry = 30, th = 34;
  const sym = (cx, cy, c) => g(path(star(0, 0, 5, 36, 16), c), { transform: 'matrix(1 0 0 0.38 ' + f(cx) + ' ' + f(cy) + ')' });
  const coin = (cx, cy, c, dk, lt) =>
    path('M' + f(cx - rx) + ' ' + f(cy) + 'V' + f(cy + th) + 'A' + rx + ' ' + ry + ' 0 0 0 ' + f(cx + rx) + ' ' + f(cy + th) + 'V' + f(cy) + 'A' + rx + ' ' + ry + ' 0 0 1 ' + f(cx - rx) + ' ' + f(cy) + 'Z', dk) +
    path('M' + f(cx - rx) + ' ' + f(cy) + 'V' + f(cy + th) + 'A' + rx + ' ' + ry + ' 0 0 0 ' + f(cx - rx + 26) + ' ' + f(cy + th + 24) + 'V' + f(cy + 22) + 'Z', c, { opacity: 0.45 }) +
    ellipse(cx, cy, rx, ry, lt) + ellipse(cx, cy, rx - 14, ry - 10, c);
  const base = 296;
  const cs = [[base - th - 64 + 64 - 64, 0]];
  const y1 = base - th - ry, y2 = y1 - th, y3 = y2 - th;
  const b = bg() + shadowE(190, 326, 190, 12, 0.1) +
    coin(126, y1, IN, DI, MI) + coin(126, y2, CO, DC, '#ff9a7e') + coin(126, y3, IN, DI, MI) + sym(126, y3, LI) +
    circle(306, 268, 64, DC) + circle(300, 260, 64, CO) + circle(300, 260, 46, 'none', { stroke: '#ff9a7e', 'stroke-width': 6 }) + path(star(300, 260, 5, 28, 12), W) +
    path(star(70, 96, 4, 20, 6), CO) + path(star(334, 110, 4, 14, 4), IN) + circle(190, 104, 6, LI);
  add('coin-stack', 'Stack of coins', 'coins stack money savings cash finance payment gold coin bank investment wealth', b);
})();

/* 12 receipt */
(function () {
  const top = 46, left = 100, right = 300, teeth = 10, tw = 20, bot = 326, dp = 16;
  let d = 'M' + (left + 16) + ' ' + top + 'H' + (right - 16) + 'Q' + right + ' ' + top + ' ' + right + ' ' + (top + 16) + 'V' + bot;
  for (let i = 0; i < teeth; i++) d += 'L' + (right - i * tw - tw / 2) + ' ' + (bot + dp) + 'L' + (right - (i + 1) * tw) + ' ' + bot;
  d += 'V' + (top + 16) + 'Q' + left + ' ' + top + ' ' + (left + 16) + ' ' + top + 'Z';
  const sh = (dx) => g(path(d, INK, { opacity: 0.1 }), { transform: 'translate(' + dx + ' 8)' });
  let code = '';
  const w = [4, 2, 5, 3, 2, 6, 3, 2, 4, 5, 2, 3, 6, 2, 4, 3, 5, 2];
  let x = 134; w.forEach((v, i) => { if (i % 1 === 0 && x < 268) code += rect(x, 262, v, 36, INK); x += v + 4; });
  const rows = [];
  [130, 156, 182].forEach((y, i) => { rows.push(bar(126, y, [70, 56, 80][i], 10, CG) + bar(236, y, 38, 10, GR)); });
  const b = bg() + sh(8) + path(d, W) + rect(left, top, 36, bot - top, PN, { opacity: 0 }) +
    circle(200, 90, 20, CO) + bar(158, 122 - 2, 84, 0.01, W, { opacity: 0 }) +
    rows.join('') +
    line(126, 212, 274, 212, CG, 3, { 'stroke-dasharray': '3 8' }) +
    bar(126, 228, 50, 14, IN) + bar(222, 228, 52, 14, IN) +
    code;
  add('receipt', 'Paper receipt', 'receipt bill invoice paper purchase shopping payment order slip ticket store checkout', b);
})();

/* 13 mobile wallet */
(function () {
  const b = defs(lin('mw-g', [[0, MI], [1, DI]])) + bg() + shadowE(200, 372, 100, 8, 0.12) +
    path(rrect(116, 30, 168, 338, 32), INK) + path(rrect(116, 30, 90, 338, [32, 0, 0, 32]), SL) +
    path(rrect(126, 42, 148, 314, 24), VP) +
    bar(176, 52, 48, 10, INK) +
    g(path(rrect(158, 88, 88, 62, 10), CO), { transform: 'rotate(-6 200 120)' }) +
    path(rrect(140, 104, 120, 78, 12), url('mw-g')) +
    path(rrect(154, 118, 26, 20, 5), LI) + bar(154, 158, 56, 9, W, { opacity: 0.85 }) + circle(238, 160, 8, CO) + circle(246, 160, 8, LI) +
    path(rrect(140, 198, 120, 40, 10), W) + circle(160, 218, 10, CO) + bar(178, 210, 52, 8, CG) + bar(178, 224, 32, 7, LG) +
    path(rrect(140, 246, 120, 40, 10), W) + circle(160, 266, 10, LI) + bar(178, 258, 52, 8, CG) + bar(178, 272, 32, 7, LG) +
    path(rrect(140, 304, 120, 34, 17), IN) + bar(172, 318, 56, 8, W) +
    circle(296, 318, 36, CO) + circle(296, 318, 36, 'none', { stroke: W, 'stroke-width': 5 }) + stroke('M281 318L292 329L312 306', W, 7);
  add('mobile-wallet', 'Mobile wallet', 'mobile wallet phone pay app card digital payment smartphone upi tap contactless fintech', b);
})();

/* 14 office tower */
(function () {
  const r = rng(11);
  const fx0 = 100, fx1 = 250, sx = 46, sy = 20, top = 108, bot = 360;
  const P = (u, v) => [fx1 + sx * u, top + (bot - top) * v - sy * u];
  const face = (u0, u1, v0, v1) => 'M' + P(u0, v0).map(f).join(' ') + 'L' + P(u1, v0).map(f).join(' ') + 'L' + P(u1, v1).map(f).join(' ') + 'L' + P(u0, v1).map(f).join(' ') + 'Z';
  let fw = '', sw = '';
  for (let rI = 0; rI < 7; rI++) for (let c = 0; c < 4; c++) {
    if (rI === 6 && (c === 1 || c === 2)) continue;
    const x = 112 + c * 34, y = 164 + rI * 26;
    fw += rect(x, y, 26, 18, r() > 0.7 ? W : (r() > 0.5 ? PI : LI), { opacity: 1 });
  }
  for (let rI = 0; rI < 7; rI++) for (let c = 0; c < 2; c++) {
    const v0 = (164 + rI * 26 - top) / (bot - top), v1 = v0 + 18 / (bot - top), u0 = 0.14 + c * 0.45, u1 = u0 + 0.34;
    sw += path(face(u0, u1, v0, v1), r() > 0.6 ? LI : MI);
  }
  const b = bg(VP) +
    path(rrect(48, 214, 72, 148, [10, 0, 0, 0]), LI) + path(rrect(296, 190, 60, 172, [0, 10, 0, 0]), CG) +
    [0, 1, 2, 3, 4].map(i => rect(60 + (i % 2) * 28, 230 + Math.floor(i / 2) * 30 + 0, 16, 14, PI)).join('') +
    [0, 1, 2, 3, 4, 5].map(i => rect(308 + (i % 2) * 24, 206 + Math.floor(i / 2) * 30, 14, 14, PI)).join('') +
    stroke('M190 74V42', GR, 5) + circle(190, 38, 8, CO) +
    path('M' + fx0 + ' ' + top + 'L' + (fx0 + sx) + ' ' + (top - sy) + 'H' + (fx1 + sx) + 'L' + fx1 + ' ' + top + 'Z', LI) +
    path('M' + fx1 + ' ' + top + 'L' + (fx1 + sx) + ' ' + (top - sy) + 'V' + (bot - sy) + 'L' + fx1 + ' ' + bot + 'Z', DI) +
    path('M' + fx0 + ' ' + top + 'H' + fx1 + 'V' + bot + 'H' + fx0 + 'Z', IN) +
    rect(fx0, top, 150, 36, CO) + path('M' + fx1 + ' ' + top + 'L' + (fx1 + sx) + ' ' + (top - sy) + 'V' + (top + 36 - sy) + 'L' + fx1 + ' ' + (top + 36) + 'Z', DC) +
    bar(120, 118, 70, 10, W) + bar(120, 134, 40, 8, W, { opacity: 0.7 }) +
    fw + sw +
    path(rrect(172, 316, 46, 44, [8, 8, 0, 0]), PI) + rect(194, 316, 3, 44, LI) +
    path(rrect(30, 356, 340, 14, 7), LI);
  add('office-tower', 'Glass office tower', 'office tower building skyscraper business corporate company city real estate headquarters', b);
})();

/* 15 location pin */
(function () {
  const pin = 'M200 304C170 262 138 220 138 172A62 62 0 0 1 262 172C262 220 230 262 200 304Z';
  const b = bg(VP, 176) + path(rrect(40, 56, 320, 288, 30), PN) +
    path(rrect(56, 72, 100, 76, 14), PI) + path(rrect(250, 72, 94, 56, 14), PI) + path(rrect(56, 250, 96, 76, 14), PI) + path(rrect(256, 232, 88, 94, 14), PI) +
    stroke('M40 200H360', W, 16) + stroke('M168 56V344', W, 16) + stroke('M60 330L340 70', W, 12) + stroke('M240 56V200', W, 10, { opacity: 0.0 }) +
    stroke('M40 200H360', LG, 3, { 'stroke-dasharray': '10 12', opacity: 0.0 }) +
    ellipse(200, 306, 40, 11, INK, { opacity: 0.18 }) +
    path(pin, CO) +
    path('M200 304C230 262 262 220 262 172A62 62 0 0 0 200 110Z', DC) +
    path('M148 160Q150 124 176 116', 'none', { stroke: W, 'stroke-width': 6, 'stroke-linecap': 'round', opacity: 0.45 }) +
    circle(200, 172, 27, W);
  add('location-pin', 'Map pin on a map', 'location pin map marker gps place address navigation store locator directions destination', b);
})();

/* 16 desk setup */
(function () {
  const leaf = (x, y, ang, len, c) => g(path('M0 0Q-' + (len * 0.32) + ' -' + (len * 0.5) + ' 0 -' + len + 'Q' + (len * 0.32) + ' -' + (len * 0.5) + ' 0 0Z', c), { transform: 'translate(' + x + ' ' + y + ') rotate(' + ang + ')' });
  const scene = rect(66, 276, 18, 62, DI) + rect(316, 276, 18, 62, DI) +
    shadowE(200, 340, 160, 7, 0.12) +
    path(rrect(34, 254, 332, 24, 12), IN) + path(rrect(34, 254, 332, 10, [12, 12, 0, 0]), MI) +
    leaf(66, 214, -34, 60, DI) + leaf(66, 214, 34, 60, DI) + leaf(66, 214, -12, 74, IN) + leaf(66, 214, 12, 70, MI) + leaf(66, 214, 0, 56, LI) +
    path('M42 214H90L84 254H48Z', CO) + path(rrect(38, 206, 56, 14, 6), DC) +
    path(rrect(104, 238, 204, 16, 8), CG) + path(rrect(184, 238, 44, 7, [0, 0, 6, 6]), GR) +
    path(rrect(122, 124, 168, 118, 12), SL) + path(rrect(131, 133, 150, 98, 6), PN) +
    rect(131, 133, 34, 98, IN, { opacity: 1 }) +
    bar(142, 146, 12, 12, W, { opacity: 0.9 }) + bar(142, 170, 14, 7, LI) + bar(142, 186, 14, 7, LI) + bar(142, 202, 14, 7, LI) +
    bar(176, 145, 56, 8, CG) + path(rrect(176, 162, 46, 24, 6), W) + path(rrect(228, 162, 46, 24, 6), W) +
    rect(180, 214, 10, 12, LI) + rect(196, 202, 10, 24, IN) + rect(212, 208, 10, 18, LI) + rect(228, 196, 10, 30, IN) + rect(244, 206, 10, 20, CO) +
    g(path(rrect(326, 214, 38, 42, 9), CO) + path(rrect(326, 214, 18, 42, [9, 0, 0, 9]), '#ff9a7e', { opacity: 0.5 }) +
    stroke('M362 224Q382 226 380 240Q378 252 360 250', DC, 6) +
    stroke('M338 202Q330 190 338 180', GR, 5, { opacity: 0.8 }) +
    stroke('M352 202Q344 190 352 178', GR, 5, { opacity: 0.8 }), { transform: 'translate(-14 0)' });
  const b = bg() + g(scene, { transform: 'translate(200 200) scale(0.94) translate(-200 -232)' });
  add('desk-setup', 'Desk with laptop, mug and plant', 'desk workspace laptop mug plant office home office work from home coffee study setup', b);
})();

/* 17 potted plant */
(function () {
  const leaf = (ang, len, w, c, c2) => g(path('M0 0Q' + (-w) + ' ' + (-len * 0.5) + ' 0 ' + (-len) + 'Q' + w + ' ' + (-len * 0.5) + ' 0 0Z', c) + path('M0 0Q' + (-w) + ' ' + (-len * 0.5) + ' 0 ' + (-len) + 'Q' + (-w * 0.1) + ' ' + (-len * 0.5) + ' 0 0Z', c2, { opacity: 0.0 }) + line(0, -6, 0, -len * 0.78, W, 3.5, { opacity: 0.35 }), { transform: 'translate(200 250) rotate(' + ang + ')' });
  const b = bg() + shadowE(200, 366, 100, 9, 0.12) +
    leaf(-64, 120, 28, DI) + leaf(64, 120, 28, DI) + leaf(-38, 170, 32, IN) + leaf(38, 170, 32, IN) + leaf(-14, 196, 34, MI) + leaf(14, 150, 30, LI) + leaf(0, 120, 24, IN) +
    path('M122 262H278L260 344Q258 362 240 362H160Q142 362 140 344Z', CO) +
    path('M200 262H278L260 344Q258 362 240 362H200Z', DC, { opacity: 0.55 }) +
    path(rrect(108, 236, 184, 36, 14), '#ff9a7e') + path(rrect(108, 236, 184, 12, [14, 14, 0, 0]), W, { opacity: 0.2 }) +
    rect(150, 300, 100, 8, W, { opacity: 0.25 });
  add('potted-plant', 'Potted plant', 'plant potted plant pot leaves houseplant indoor office decor green nature home garden', b);
})();

/* 18 browser mockup */
(function () {
  const b = bg() + path(rrect(44, 78, 328, 270, 20), DI, { opacity: 0.18 }) +
    path(rrect(36, 62, 328, 270, 20), W) +
    path(rrect(36, 62, 328, 44, [20, 20, 0, 0]), PN) +
    circle(62, 84, 7, CO) + circle(82, 84, 7, LI) + circle(102, 84, 7, CG) +
    path(rrect(126, 74, 212, 22, 11), W) + circle(142, 85, 5, LI) + bar(154, 81, 90, 8, CG) +
    path(rrect(52, 122, 296, 84, 12), PI) + bar(70, 142, 120, 12, IN) + bar(70, 164, 84, 8, LI) + path(rrect(70, 180, 54, 16, 8), CO) +
    path('M262 206V150Q262 132 280 132H330Q348 132 348 150V206Z', LI, { opacity: 0.7 }) + circle(300, 160, 12, W, { opacity: 0.8 }) + path('M262 206L296 176L322 196L348 178V206Z', MI, { opacity: 0.8 }) +
    [0, 1, 2].map(i => { const x = 52 + i * 104; return path(rrect(x, 222, 92, 94, 10), PN) + path(rrect(x + 8, 230, 76, 40, 7), [LI, PI, MI][i]) + bar(x + 8, 280, 60, 8, CG) + bar(x + 8, 296, 38, 7, LG); }).join('');
  add('browser-mockup', 'Browser window mockup', 'browser window website mockup web page chrome safari app screen internet landing page template', b);
})();

/* 19 phone app mockup */
(function () {
  const card = (y, c) => path(rrect(134, y, 132, 56, 12), W) + circle(160, y + 28, 14, c) + bar(184, y + 17, 66, 9, CG) + bar(184, y + 33, 42, 7, LG);
  const b = bg() +
    path(rrect(112, 30, 176, 340, 32), INK) + path(rrect(112, 30, 96, 340, [32, 0, 0, 32]), SL) +
    path(rrect(122, 42, 156, 316, 24), VP) +
    path(rrect(122, 42, 156, 66, [24, 24, 0, 0]), IN) + bar(176, 48, 48, 8, INK, { opacity: 0.6 }) +
    circle(148, 82, 14, W) + circle(148, 78, 5, LI) + path('M138 90Q148 82 158 90Z', LI) + bar(172, 74, 64, 9, W) + bar(172, 90, 40, 7, W, { opacity: 0.6 }) +
    card(120, CO) + card(184, IN) + card(248, LI) +
    path(rrect(122, 314, 156, 44, [0, 0, 24, 24]), W) +
    [0, 1, 2, 3].map(i => { const x = 141 + i * 39; return i === 0 ? path(rrect(x - 11, 326, 22, 22, 7), IN) : circle(x, 337, 10, CG); }).join('') +
    path(rrect(36, 134, 104, 52, 14), W) + circle(58, 160, 11, IN) + stroke('M53 160L57 164L64 156', W, 3.5) + bar(76, 152, 52, 8, CG) + bar(76, 166, 34, 7, LG) +
    path(rrect(260, 86, 104, 40, 14), CO) + bar(276, 98, 60, 8, W) + bar(276, 111, 40, 7, W, { opacity: 0.7 });
  add('phone-app-mockup', 'Phone app screen mockup', 'phone app mockup mobile screen ui ux smartphone interface design template android ios', b);
})();

/* 20 laptop mockup */
(function () {
  const donut = (cx, cy) => circle(cx, cy, 20, 'none', { stroke: LI, 'stroke-width': 10 }) + circle(cx, cy, 20, 'none', { stroke: IN, 'stroke-width': 10, 'stroke-dasharray': '78 126', transform: 'rotate(-90 ' + cx + ' ' + cy + ')' }) + circle(cx, cy, 20, 'none', { stroke: CO, 'stroke-width': 10, 'stroke-dasharray': '22 126', 'stroke-dashoffset': -80, transform: 'rotate(-90 ' + cx + ' ' + cy + ')' });
  const b = bg() + shadowE(200, 318, 170, 8, 0.1) +
    path(rrect(60, 78, 280, 208, 18), INK) + path(rrect(60, 78, 140, 208, [18, 0, 0, 18]), SL) +
    path(rrect(72, 90, 256, 184, 8), PN) +
    path(rrect(72, 90, 40, 184, [8, 0, 0, 8]), IN) + circle(92, 110, 8, W) + bar(82, 134, 20, 7, LI) + bar(82, 152, 20, 7, LI) + bar(82, 170, 20, 7, LI) + bar(82, 188, 20, 7, LI) +
    bar(124, 102, 80, 9, CG) + circle(300, 106, 6, CO) + circle(316, 106, 6, LI) +
    [0, 1, 2].map(i => path(rrect(124 + i * 66, 124, 58, 36, 8), W) + bar(132 + i * 66, 134, 28, 7, i === 2 ? CO : IN) + bar(132 + i * 66, 146, 40, 6, CG)).join('') +
    path(rrect(124, 170, 122, 92, 8), W) +
    rect(138, 226, 16, 24, LI) + rect(160, 206, 16, 44, IN) + rect(182, 216, 16, 34, LI) + rect(204, 190, 16, 60, IN) + rect(226, 200, 12, 50, CO, { opacity: 0 }) +
    path(rrect(254, 170, 74, 92, 8), W) + donut(291, 206) + bar(268, 240, 46, 7, CG) +
    path(rrect(28, 286, 344, 20, [2, 2, 14, 14]), CG) + path(rrect(28, 286, 344, 8, [2, 2, 0, 0]), LG) + path(rrect(164, 286, 72, 8, [0, 0, 8, 8]), GR);
  add('laptop-mockup', 'Laptop with dashboard mockup', 'laptop mockup computer dashboard screen analytics notebook device website app template workspace', b);
})();

module.exports = { pack: { id: 'gfx-lib-general', title: 'Clothing, payments and mockups', group: 'design', tags: 'clothing payments wifi mockup office' }, items };
