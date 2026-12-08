'use strict';
/* Library: trades and home services (HVAC, roofing, plumbing, electrical). Flat SaaS style, light from the top left,
   no outlines, no text, no people. Each drawing is a 400 x 400 square with a pale backdrop circle. */
const K = require('../../kit');
const { f, svg, path, rect, circle, ellipse, line, g, stroke, poly, rrect, roundPoly, smooth, polar, around, rot } = K;

const C = {
  ind: '#4f46e5', indD: '#3730a3', indM: '#6366f1', indL: '#a5b4fc', blob: '#e0e7ff', pale: '#eef2ff',
  coral: '#ff7a59', coralD: '#f0583a', ink: '#1e2433', slate: '#2b3346', grey: '#94a3b8', lgrey: '#e2e8f0',
  panel: '#f1f5f9', cool: '#cbd5e1', wh: '#ffffff'
};
const WARM = '#ffa06b';   /* yellow-tinted coral */

const lin = (id, stops, x1, y1, x2, y2) => '<linearGradient id="' + id + '" x1="' + f(x1 || 0) + '" y1="' + f(y1 || 0) + '" x2="' + f(x2 == null ? 1 : x2) + '" y2="' + f(y2 || 0) + '">' +
  stops.map(s => '<stop offset="' + s[0] + '" stop-color="' + s[1] + '"/>').join('') + '</linearGradient>';
const defs = (s) => '<defs>' + s + '</defs>';
const url = (id) => 'url(#' + id + ')';
const clip = (id, d) => '<clipPath id="' + id + '"><path d="' + d + '"/></clipPath>';
const bg = (c) => circle(200, 200, 170, c || C.blob);
const shadow = (cx, cy, rx, ry, op) => ellipse(cx, cy, rx, ry, C.ink, { opacity: op == null ? 0.1 : op });
const items = [];
const add = (slug, title, tags, body) => items.push({ id: 'gx-lib-' + slug, title, tags, svg: svg(0, 0, body, '0 0 400 400') });

/* 1 split air conditioner */
add('split-ac', 'Wall split air conditioner', 'air conditioner ac split hvac cooling wall unit climate cool home', (() => {
  let b = bg();
  b += shadow(200, 262, 150, 8, 0.12);
  b += defs(lin('ac1', [[0, C.wh], [1, C.lgrey]], 0, 0, 0, 1) + clip('ac-c', rrect(46, 100, 308, 140, 30)));
  b += path(rrect(46, 100, 308, 140, 30), url('ac1'));
  b += g(rect(46, 200, 308, 40, C.cool, { opacity: 0.5 }), { 'clip-path': url('ac-c') });
  b += path(rrect(66, 126, 150, 14, 7), C.cool) + path(rrect(66, 150, 110, 14, 7), C.cool);
  b += path(rrect(268, 126, 64, 34, 10), C.slate) + circle(284, 143, 5, C.coral) + path(rrect(296, 138, 26, 10, 5), C.indL);
  b += path(rrect(64, 196, 272, 26, 13), C.slate);
  b += path(rrect(60, 212, 280, 24, 12), C.indM) + path(rrect(60, 212, 280, 9, 4.5), C.indL, { opacity: 0.7 });
  /* cool air */
  [[110, 0.9], [200, 1], [290, 0.9]].forEach(p => { b += stroke('M' + p[0] + ',262 q-14,22 0,44 q14,22 0,44', C.indL, 9, { opacity: p[1] }); });
  return b;
})());

/* 2 smart thermostat */
add('smart-thermostat', 'Round smart thermostat', 'thermostat smart home temperature dial heating cooling control hvac climate', (() => {
  let b = bg();
  b += shadow(200, 346, 110, 9, 0.12);
  b += circle(204, 206, 138, C.indD, { opacity: 0.35 });
  b += defs(lin('th1', [[0, C.indM], [1, C.indD]], 0, 0, 1, 1) + lin('th2', [[0, C.wh], [1, C.lgrey]], 0, 0, 1, 1));
  b += circle(200, 200, 138, url('th1'));
  b += circle(200, 200, 104, url('th2'));
  b += circle(200, 200, 78, C.panel);
  for (let i = 0; i < 9; i++) { const p = polar(200, 200, 91, 150 + i * 30); b += circle(p[0], p[1], 4, i < 5 ? C.ind : C.cool); }
  b += path(rrect(168, 178, 64, 20, 10), C.slate) + path(rrect(176, 212, 48, 12, 6), C.grey);
  const d = polar(200, 200, 121, -52);
  b += circle(d[0], d[1], 17, C.wh) + circle(d[0], d[1], 11, C.coral);
  return b;
})());

/* 3 ceiling fan */
add('ceiling-fan', 'Ceiling fan with three blades', 'ceiling fan blades cooling air home appliance hvac ventilation summer', (() => {
  let b = bg();
  b += defs(lin('fn1', [[0, C.indL], [1, C.indM]], 0, 0, 0, 1) + lin('fn2', [[0, C.indM], [1, C.indD]], 0, 0, 0, 1) + lin('fn3', [[0, C.indM], [1, C.indD]], 0, 0, 0, 1));
  b += shadow(200, 352, 80, 7, 0.1);
  /* back blades: tapered, twisted (lit top face, darker edge) */
  b += path('M176,140 Q104,116 38,112 Q22,126 38,142 Q106,150 176,168Z', C.indM);
  b += path('M38,142 Q106,150 176,168 L176,156 Q108,140 30,130Z', C.indD, { opacity: 0.55 });
  b += path('M224,140 Q296,116 362,112 Q378,126 362,142 Q294,150 224,168Z', C.indD);
  b += path('M362,142 Q294,150 224,168 L224,156 Q292,140 370,130Z', C.ink, { opacity: 0.3 });
  /* near blade, wide and foreshortened, twisted shading */
  b += path('M172,170 Q158,250 146,318 Q148,338 200,340 Q252,338 254,318 Q242,250 228,170Z', url('fn1'));
  b += path('M204,170 L228,170 Q242,250 254,318 Q252,338 214,340 Q226,250 204,170Z', C.ind, { opacity: 0.55 });
  b += path('M162,226 Q154,278 150,318 Q160,326 172,326 Q172,276 180,226Z', C.wh, { opacity: 0.3 });
  b += path('M146,318 Q148,338 200,340 Q252,338 254,318 Q250,326 200,328 Q150,326 146,318Z', C.indD, { opacity: 0.6 });
  /* rod, canopy, motor housing, hub */
  b += path(rrect(168, 30, 64, 26, 12), C.slate) + path(rrect(168, 30, 64, 9, 4.5), C.grey, { opacity: 0.5 });
  b += path(rrect(190, 52, 20, 52, 4), C.indD);
  b += path(rrect(150, 98, 100, 52, 24), url('fn2'));
  b += path(rrect(160, 104, 52, 10, 5), C.indL, { opacity: 0.55 });
  b += path(rrect(156, 128, 88, 6, 3), C.ink, { opacity: 0.25 });
  b += ellipse(200, 152, 46, 15, C.slate) + ellipse(200, 150, 40, 12, C.indL) + circle(200, 150, 8, C.coral) + circle(197, 147, 3, C.wh, { opacity: 0.6 });
  return b;
})());

/* 4 furnace or boiler */
add('furnace-boiler', 'Furnace boiler unit with dial', 'furnace boiler heating heater hvac gas central heating pipe dial home', (() => {
  let b = bg();
  b += shadow(200, 352, 120, 8, 0.12);
  b += path(rrect(118, 70, 164, 276, 20), C.lgrey);
  b += defs(lin('fb1', [[0, C.wh], [0.55, C.panel], [1, C.cool]], 0, 0, 1, 0));
  b += path(rrect(110, 70, 164, 276, 20), url('fb1'));
  b += path(rrect(100, 50, 184, 34, 14), C.cool) + path(rrect(100, 50, 184, 12, 6), C.wh, { opacity: 0.6 });
  b += path(rrect(176, 24, 44, 30, 6), C.indD);
  b += path(rrect(124, 340, 30, 16, 5), C.slate) + path(rrect(230, 340, 30, 16, 5), C.slate);
  /* control panel */
  b += path(rrect(134, 104, 116, 96, 14), C.indD) + path(rrect(134, 104, 116, 96, 14), C.ind, { opacity: 0.5 });
  b += circle(192, 150, 38, C.wh) + circle(192, 150, 30, C.pale);
  for (let i = 0; i < 7; i++) { const p = polar(192, 150, 24, 150 + i * 40); b += circle(p[0], p[1], 2.8, C.grey); }
  b += line(192, 150, 212, 130, C.coral, 6) + circle(192, 150, 7, C.slate);
  /* burner window */
  b += path(rrect(134, 222, 116, 92, 14), C.slate);
  b += path('M192,238 C204,258 220,262 220,284 C220,300 208,306 192,306 C176,306 164,300 164,284 C164,266 182,260 192,238Z', C.coral);
  b += path('M192,268 C198,278 204,282 204,292 C204,300 198,302 192,302 C186,302 180,300 180,292 C180,284 188,280 192,268Z', WARM);
  /* pipes on the right */
  b += path(rrect(274, 118, 76, 22, 6), C.indM) + path(rrect(274, 118, 76, 8, 4), C.indL, { opacity: 0.7 });
  b += path(rrect(328, 118, 22, 212, 6), C.indM) + path(rrect(328, 118, 8, 212, 4), C.indL, { opacity: 0.7 });
  b += path(rrect(322, 160, 34, 12, 4), C.indD) + path(rrect(322, 280, 34, 12, 4), C.indD);
  b += path(rrect(268, 112, 14, 34, 5), C.indD);
  return b;
})());

/* 5 air vent */
add('air-vent', 'Square ceiling air vent', 'air vent grille ceiling register ventilation duct hvac airflow slats', (() => {
  let b = bg();
  b += shadow(204, 366, 120, 6, 0.1);
  b += defs(lin('av1', [[0, C.wh], [1, C.lgrey]], 0, 0, 1, 1) + clip('av-c', rrect(86, 86, 228, 228, 14)));
  b += path(rrect(54, 54, 296, 296, 34), C.cool);
  b += path(rrect(48, 48, 296, 296, 34), url('av1'));
  b += path(rrect(76, 76, 240, 240, 20), C.slate);
  let s = '';
  for (let i = 0; i < 7; i++) {
    const y = 74 + i * 38;
    s += g(path(rrect(40, y + 4, 330, 24, 12), C.ink, { opacity: 0.5 }) + path(rrect(40, y, 330, 24, 12), i % 2 ? C.indM : C.ind) + path(rrect(40, y, 330, 8, 4), C.indL, { opacity: 0.8 }), { transform: 'rotate(-20 200 200)' });
  }
  b += g(s, { 'clip-path': url('av-c') });
  [[70, 70], [318, 70], [70, 318], [318, 318]].forEach(p => { b += circle(p[0] + 6, p[1] + 6, 5.5, C.grey) + line(p[0] + 3, p[1] + 3, p[0] + 9, p[1] + 9, C.wh, 2.5); });
  return b;
})());

/* 6 snowflake cooling badge */
add('snowflake-cool', 'Snowflake cooling badge', 'snowflake cool cooling cold freeze winter ice badge air conditioning hvac', (() => {
  let b = circle(200, 200, 172, C.blob) + circle(200, 200, 146, C.pale) + circle(200, 200, 146, 'none', { stroke: C.indL, 'stroke-width': 5 });
  const arm = (col, w, dx, dy) => g(
    line(200, 200, 200, 84, col, w) +
    line(200, 140, 168, 108, col, w * 0.8) + line(200, 140, 232, 108, col, w * 0.8) +
    line(200, 112, 178, 90, col, w * 0.7) + line(200, 112, 222, 90, col, w * 0.7), { transform: 'translate(' + dx + ' ' + dy + ')' });
  const all = (col, w, dx, dy) => around(6, 200, 200, () => arm(col, w, 0, 0)).replace(/^/, '');
  b += g(around(6, 200, 200, () => arm(C.indL, 14, 0, 0)), { transform: 'translate(4 6)' });
  b += around(6, 200, 200, () => arm(C.ind, 13, 0, 0));
  b += circle(200, 200, 26, C.ind) + circle(200, 200, 14, C.wh);
  b += circle(200, 200, 7, C.indL);
  return b;
})());

/* 7 flame heating badge */
add('flame-heat', 'Flame heating badge', 'flame fire heat heating warm hot burner furnace badge coral', (() => {
  let b = circle(200, 200, 172, C.blob) + circle(200, 200, 146, C.pale) + circle(200, 200, 146, 'none', { stroke: C.indL, 'stroke-width': 5 });
  const flame = 'M204,52 C214,100 282,130 282,218 C282,282 248,334 200,334 C152,334 118,282 118,218 C118,172 144,150 160,112 C172,140 182,152 192,154 C198,116 196,86 204,52Z';
  b += path(flame, C.coral);
  b += path('M118,218 C118,172 144,150 160,112 C172,140 182,152 192,154 C190,200 160,250 160,300 C130,280 118,250 118,218Z', C.coralD, { opacity: 0.35 });
  b += g(path(flame, WARM), { transform: 'translate(200 334) scale(0.64) translate(-200 -334)' });
  b += g(path(flame, C.coralD), { transform: 'translate(200 334) scale(0.32) translate(-200 -334)' });
  b += path('M150,230 C146,200 160,184 172,168', 'none', { stroke: C.wh, 'stroke-width': 8, 'stroke-linecap': 'round', opacity: 0.55 });
  return b;
})());

/* 8 toolbox */
add('toolbox', 'Indigo toolbox with tray', 'toolbox tool box tools repair handyman carry kit trades maintenance', (() => {
  let b = bg();
  b += shadow(200, 340, 150, 9, 0.12);
  b += defs(lin('tb1', [[0, C.indM], [1, C.ind]], 0, 0, 0, 1));
  b += path('M130,170 V120 Q130,92 158,92 H242 Q270,92 270,120 V170', 'none', { stroke: C.indD, 'stroke-width': 22, 'stroke-linejoin': 'round' });
  b += path('M130,170 V120 Q130,92 158,92 H242 Q270,92 270,120 V170', 'none', { stroke: C.indL, 'stroke-width': 8, 'stroke-linejoin': 'round', opacity: 0.6, transform: 'translate(-3 -3)' });
  /* tray */
  b += path(rrect(64, 150, 272, 44, 12), C.panel);
  b += path(rrect(80, 136, 14, 40, 7), C.coral) + path(rrect(104, 126, 12, 50, 6), C.grey) + path(rrect(126, 140, 16, 36, 8), C.indL);
  b += path(rrect(64, 168, 272, 28, 10), C.cool);
  /* body */
  b += path(rrect(48, 188, 304, 156, 24), C.indD);
  b += path(rrect(48, 188, 296, 150, 24), url('tb1'));
  b += path(rrect(48, 188, 296, 20, [24, 24, 0, 0]), C.indL, { opacity: 0.5 });
  b += rect(48, 244, 304, 8, C.indD, { opacity: 0.6 });
  /* latches */
  [96, 268].forEach(x => { b += path(rrect(x, 224, 38, 56, 10), C.indD) + path(rrect(x + 3, 224, 32, 52, 9), C.cool) + path(rrect(x + 9, 232, 20, 18, 6), C.slate) + circle(x + 19, 262, 5, C.coral); });
  /* highlight and rivets */
  b += path(rrect(64, 296, 18, 18, 9), C.indL, { opacity: 0.55 }) + path(rrect(318, 296, 18, 18, 9), C.indD);
  return b;
})());

/* 9 wrench */
add('wrench', 'Open-ended wrench', 'wrench spanner tool repair plumbing mechanic fix maintenance hardware', (() => {
  let b = bg();
  b += defs(lin('wr1', [[0, C.indL], [0.5, C.indM], [1, C.indD]], 0, 0, 1, 0));
  const w = path('M176,52 A62,62 0 1 0 224,52 L224,104 L176,104 Z', url('wr1')) +
    path(rrect(176, 150, 48, 214, 24), url('wr1')) +
    path('M184,40 A62,62 0 0 0 150,100', 'none', { stroke: C.wh, 'stroke-width': 7, opacity: 0.45, 'stroke-linecap': 'round' }) +
    circle(200, 340, 11, C.blob) +
    path(rrect(206, 160, 6, 160, 3), C.indD, { opacity: 0.4 });
  /* head circle centre at 200,112 with jaw slot */
  b += g(w.replace(/<path d="M176,52 A62,62 0 1 0 224,52 L224,104 L176,104 Z"[^>]*\/>/, path('M177,60 A62,62 0 1 0 223,60 L223,112 L177,112 Z', url('wr1'))), { transform: 'translate(200 206) rotate(-45) translate(-200 -206)' });
  return b;
})());

/* 10 hammer and screwdriver */
add('hammer-screwdriver', 'Hammer and screwdriver crossed', 'hammer screwdriver tools crossed repair diy carpenter handyman trades fix', (() => {
  let b = bg();
  const T = (a) => 'translate(200 200) scale(0.9) rotate(' + a + ') translate(-200 -205)';
  /* screwdriver */
  b += g(
    path(rrect(194, 150, 12, 190, 6), C.grey) + path('M192,330 H208 L205,362 H195Z', C.cool) +
    path(rrect(176, 60, 48, 104, 22), C.ind) + path(rrect(176, 60, 20, 104, 10), C.indL, { opacity: 0.55 }) +
    [84, 108, 132].map(y => line(182, y, 218, y, C.indD, 4, { opacity: 0.5 })).join('') +
    path(rrect(176, 150, 48, 18, 8), C.coral), { transform: T(-45) });
  /* hammer */
  b += g(
    path(rrect(184, 100, 32, 262, 16), C.cool) + path(rrect(184, 100, 12, 262, 6), C.wh, { opacity: 0.6 }) +
    path(rrect(182, 280, 36, 82, 16), C.coral) + path(rrect(182, 280, 12, 82, 6), WARM, { opacity: 0.8 }) +
    path('M130,74 Q92,74 70,108 Q104,98 134,104Z', C.slate) +
    path(rrect(124, 62, 150, 52, 12), C.slate) + path(rrect(124, 62, 150, 14, 7), C.grey, { opacity: 0.55 }) +
    path(rrect(246, 62, 32, 52, 10), C.ink), { transform: T(45) });
  return b;
})());

/* 11 ladder */
add('ladder', 'Leaning straight ladder', 'ladder climb rungs roofing painter maintenance steps height access trades', (() => {
  let b = bg();
  const y0 = 38, y1 = 366, lx = (y) => 172 - 30 * (y - y0) / (y1 - y0), rx = (y) => 228 + 30 * (y - y0) / (y1 - y0);
  let l = '';
  l += path(roundPoly([[150, y0], [174, y0], [144, y1], [112, y1]], 0.14), C.indD);
  for (let i = 0; i < 7; i++) {
    const y = 76 + i * 46;
    l += path(rrect(lx(y) - 3, y, rx(y) - lx(y) + 6, 20, 10), C.indL) + path(rrect(lx(y) - 3, y, rx(y) - lx(y) + 6, 7, 3.5), C.wh, { opacity: 0.5 });
  }
  l += path(roundPoly([[226, y0], [250, y0], [288, y1], [256, y1]], 0.14), C.ind);
  l += path(roundPoly([[150, y0], [162, y0], [132, y1], [112, y1]], 0.2), C.indM);
  l += path(rrect(104, y1 - 6, 48, 16, 8), C.ink) + path(rrect(250, y1 - 6, 48, 16, 8), C.ink);
  b += shadow(210, 372, 110, 6, 0.1);
  b += g(l, { transform: 'translate(200 200) scale(0.92) rotate(8) translate(-200 -204)' });
  return b;
})());

/* 12 roof house */
add('roof-house', 'House with shingled roof', 'house roof home shingles chimney door roofing real estate building repair', (() => {
  let b = bg();
  b += path(rrect(250, 96, 40, 90, 6), C.coralD) + path(rrect(244, 86, 52, 20, 7), C.indD);
  b += path(rrect(84, 198, 232, 150, 6), C.wh);
  b += path('M200,198 H316 V344 H200Z', C.lgrey, { opacity: 0.8 });
  b += rect(60, 340, 280, 14, C.cool, { opacity: 0.0 });
  b += path(rrect(52, 342, 296, 18, 9), C.indL);
  const rl = 'M44,214 L200,80 V214Z', rr = 'M200,80 L356,214 H200Z';
  b += defs(clip('rf-l', rl) + clip('rf-r', rr));
  b += path(rl, C.indM) + path(rr, C.ind);
  const rows = (cc) => [124, 152, 180, 208].map(y => path('M30,' + y + ' H370', 'none', { stroke: cc, 'stroke-width': 4, opacity: 0.55 })).join('') +
    [124, 152, 180, 208].map((y, i) => { let s = ''; for (let x = 60 + (i % 2) * 20; x < 360; x += 40) s += line(x, y, x, y + 28, cc, 3.5, { opacity: 0.45 }); return s; }).join('');
  b += g(rows(C.indD), { 'clip-path': url('rf-l') }) + g(rows(C.indD), { 'clip-path': url('rf-r') });
  b += path('M44,214 L200,80 L356,214', 'none', { stroke: C.indL, 'stroke-width': 8, 'stroke-linejoin': 'round', 'stroke-linecap': 'round', opacity: 0.0 });
  b += path(rrect(36, 208, 328, 16, 8), C.indD);
  b += path(rrect(172, 262, 56, 84, [28, 28, 0, 0]), C.coral) + path(rrect(172, 262, 22, 84, [22, 0, 0, 0]), WARM, { opacity: 0.7 }) + circle(215, 306, 5, C.wh);
  [[106, 246], [256, 246]].forEach(p => { b += path(rrect(p[0], p[1], 44, 44, 8), C.indL) + line(p[0] + 22, p[1] + 5, p[0] + 22, p[1] + 39, C.wh, 4) + line(p[0] + 5, p[1] + 22, p[0] + 39, p[1] + 22, C.wh, 4); });
  return b;
})());

/* 13 roof shingles */
add('roof-shingles', 'Roof shingles with curled corner', 'roof shingles roofing tiles asphalt rows corner curl roofer material repair', (() => {
  let b = bg();
  const outline = 'M66,96 Q66,66 96,66 H304 Q334,66 334,96 V232 L252,324 H96 Q66,324 66,294 Z';
  b += g(path(outline, C.ink, { opacity: 0.12 }), { transform: 'translate(8 10)' });
  b += defs(clip('sh-c', outline) + lin('sh-f', [[0, C.wh], [1, C.indL]], 0, 0, 1, 1));
  let s = rect(60, 60, 280, 270, C.pale);
  for (let r = 0; r < 5; r++) {
    const y = 68 + r * 52;
    for (let c = -1; c < 6; c++) {
      const x = 68 + c * 52 + (r % 2 ? 26 : 0);
      const col = (r + c) % 2 ? C.ind : C.indM;
      s += path(rrect(x, y, 48, 48, [0, 0, 10, 10]), col) + path(rrect(x, y, 48, 8, 0), C.indD, { opacity: 0.35 });
    }
  }
  b += g(s, { 'clip-path': url('sh-c') });
  /* curled corner */
  b += path('M334,232 L252,324 L296,324Z', C.ink, { opacity: 0.0 });
  b += path('M334,236 Q304,298 262,330 L330,330Z', C.ink, { opacity: 0.1 });
  b += path('M334,232 Q300,290 252,324 Q236,282 244,238Z', C.ink, { opacity: 0.2, transform: 'translate(6 6)' });
  b += path('M334,232 Q300,290 252,324 Q236,282 244,238Z', url('sh-f'));
  b += path('M334,232 Q300,290 252,324 Q282,286 318,240Z', C.indL);
  b += path('M334,232 Q300,290 252,324', 'none', { stroke: C.indD, 'stroke-width': 3, 'stroke-linecap': 'round', opacity: 0.4 });
  return b;
})());

/* 14 gutter and downspout */
add('gutter-downspout', 'Rain gutter with downspout', 'gutter downspout rain water drainage roof eavestrough drain house pipe roofing', (() => {
  let b = bg();
  b += defs(lin('gt1', [[0, C.indL], [1, C.indM]], 0, 0, 0, 1) + lin('ds1', [[0, C.indL], [0.45, C.indM], [1, C.indD]], 0, 0, 1, 0));
  /* fascia board under the roof edge */
  b += path(rrect(52, 66, 280, 46, [10, 10, 0, 0]), C.indD);
  b += path(rrect(52, 66, 280, 10, [10, 10, 0, 0]), C.ind, { opacity: 0.7 });
  /* gutter channel: dark open top, rolled front lip, curved belly */
  b += path(rrect(60, 112, 262, 22, 8), C.indD);
  b += path('M60,128 H322 V142 Q322,176 290,176 H92 Q60,176 60,142Z', url('gt1'));
  b += path(rrect(56, 124, 270, 12, 6), C.indL);
  b += path(rrect(60, 154, 262, 8, 4), C.ind, { opacity: 0.5 });
  /* outlet and downspout with two collars */
  b += path(rrect(264, 170, 52, 16, 6), C.indD);
  b += path(rrect(268, 184, 44, 118, 4), url('ds1'));
  [212, 266].forEach(y => { b += path(rrect(262, y, 56, 12, 5), C.indD) + path(rrect(262, y, 56, 4, 2), C.indL, { opacity: 0.5 }); });
  /* elbow kicking out at the bottom */
  b += path('M268,296 H312 V322 Q312,346 288,346 H214 V318 H256 Q268,318 268,306Z', C.ind);
  b += path('M214,318 H256 Q268,318 268,306 V296 H282 V310 Q282,332 258,332 H214Z', C.indD, { opacity: 0.35 });
  b += path(rrect(206, 314, 14, 36, 5), C.indD);
  /* water */
  [[110, 196], [172, 236], [128, 276]].forEach(p => { b += path('M' + p[0] + ',' + p[1] + ' q-11,18 -11,27 a11,11 0 0 0 22,0 q0,-9 -11,-27Z', C.indL); });
  return b;
})());

/* 15 hard hat */
add('hard-hat', 'Coral safety hard hat', 'hard hat helmet safety construction site worker protection ppe roofing trades', (() => {
  let b = bg();
  b += shadow(200, 322, 150, 9, 0.12);
  const dome = 'M62,262 C62,150 124,92 200,92 C276,92 338,150 338,262Z';
  b += defs(clip('hh-c', dome) + lin('hh1', [[0, C.coral], [1, C.coralD]], 0, 0, 1, 0));
  b += path(dome, url('hh1'));
  b += g(rect(210, 80, 140, 200, C.coralD, { opacity: 0.45 }), { 'clip-path': url('hh-c') });
  /* ridge */
  b += path(rrect(168, 70, 64, 200, [30, 30, 0, 0]), C.coralD) + path(rrect(168, 70, 28, 200, [28, 0, 0, 0]), C.coral) + path(rrect(176, 78, 10, 80, 5), WARM, { opacity: 0.8 });
  [-1, 1].forEach(s => { b += path(rrect(200 + s * 66 - 8, 120, 16, 70, 8), C.coralD, { opacity: 0.5 }); });
  /* band and brim */
  b += path(rrect(58, 232, 284, 30, 8), C.coralD, { opacity: 0.7 });
  b += path(rrect(36, 250, 328, 46, 23), C.coralD) + path(rrect(36, 250, 328, 18, [23, 23, 6, 6]), C.coral) + path(rrect(36, 268, 328, 28, [4, 4, 23, 23]), C.coralD);
  b += path('M92,170 Q112,128 156,114', 'none', { stroke: C.wh, 'stroke-width': 8, 'stroke-linecap': 'round', opacity: 0.5 });
  return b;
})());

/* 16 paint roller and tray */
add('paint-roller', 'Paint roller with tray of paint', 'paint roller tray painting decorating wall coral painter home improvement diy', (() => {
  let b = bg();
  b += shadow(200, 360, 140, 8, 0.12);
  b += defs(lin('pr1', [[0, C.indL], [0.5, C.indM], [1, C.ind]], 0, 0, 0, 1) + lin('pr2', [[0, C.lgrey], [1, C.cool]], 0, 0, 0, 1));
  b += path(rrect(66, 62, 240, 80, 36), url('pr1'));
  b += path(rrect(66, 62, 240, 22, [36, 36, 0, 0]), C.wh, { opacity: 0.3 });
  b += path(rrect(250, 62, 56, 80, [0, 36, 36, 0]), C.coral, { opacity: 0.0 });
  b += path(rrect(262, 66, 44, 72, 28), C.coral) + path(rrect(262, 66, 14, 72, 10), WARM, { opacity: 0.6 });
  b += path('M306,102 H336 Q348,102 348,114 V152 Q348,164 336,164 H206 V200', 'none', { stroke: C.slate, 'stroke-width': 10, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' });
  b += path(rrect(188, 196, 36, 100, 14), C.slate) + path(rrect(188, 196, 12, 100, 6), C.grey, { opacity: 0.6 }) + path(rrect(188, 214, 36, 14, 5), C.coral);
  /* tray */
  b += path('M60,296 H340 L316,354 Q314,360 306,360 H94 Q86,360 84,354Z', C.indD);
  b += path('M60,296 H340 L330,320 H70Z', C.ind);
  b += ellipse(200, 306, 130, 14, C.coral) + ellipse(186, 303, 90, 7, WARM, { opacity: 0.8 });
  b += path(rrect(60, 292, 280, 12, 6), 'none', { stroke: C.indL, 'stroke-width': 3, opacity: 0.0 });
  return b;
})());

/* 17 water heater */
add('water-heater', 'Water heater tank with gauge', 'water heater tank boiler hot water plumbing gauge pipes geyser home appliance', (() => {
  let b = bg();
  b += shadow(200, 352, 110, 8, 0.12);
  b += defs(lin('wh1', [[0, C.wh], [0.5, C.panel], [1, C.cool]], 0, 0, 1, 0));
  /* pipes */
  b += path(rrect(140, 30, 20, 60, 5), C.ind) + path(rrect(140, 30, 8, 60, 4), C.indL, { opacity: 0.7 });
  b += path(rrect(240, 30, 20, 60, 5), C.coral) + path(rrect(240, 30, 8, 60, 4), WARM, { opacity: 0.8 });
  b += path(rrect(132, 78, 36, 14, 5), C.indD) + path(rrect(232, 78, 36, 14, 5), C.coralD);
  /* tank */
  b += path(rrect(112, 76, 176, 270, [58, 58, 24, 24]), url('wh1'));
  b += path(rrect(112, 76, 176, 54, [58, 58, 0, 0]), C.wh, { opacity: 0.45 });
  b += path(rrect(112, 130, 176, 12, 0), C.cool, { opacity: 0.8 }) + path(rrect(112, 270, 176, 10, 0), C.cool, { opacity: 0.8 });
  /* gauge */
  b += circle(200, 190, 40, C.indD) + circle(200, 190, 32, C.wh);
  for (let i = 0; i < 7; i++) { const p = polar(200, 190, 24, 150 + i * 40); b += circle(p[0], p[1], 3, i > 4 ? C.coral : C.grey); }
  b += line(200, 190, 218, 172, C.coralD, 6) + circle(200, 190, 7, C.slate);
  /* control */
  b += path(rrect(160, 288, 80, 34, 10), C.slate) + circle(182, 305, 6, C.coral) + path(rrect(198, 300, 30, 10, 5), C.grey);
  b += path(rrect(104, 338, 192, 18, 9), C.slate);
  b += path(rrect(284, 250, 28, 16, 6), C.indM) + path(rrect(300, 246, 12, 24, 5), C.indD);
  return b;
})());

/* 18 pipe fittings */
add('pipe-fittings', 'Plumbing tee and elbow fittings', 'pipe fittings elbow tee joint plumbing plumber pipework connector assembly water', (() => {
  let b = bg();
  const pipe = (d, w) => path(d, 'none', { stroke: C.indD, 'stroke-width': w, 'stroke-linejoin': 'round' }) +
    path(d, 'none', { stroke: C.ind, 'stroke-width': w * 0.78, 'stroke-linejoin': 'round' }) +
    path(d, 'none', { stroke: C.indL, 'stroke-width': w * 0.2, 'stroke-linejoin': 'round', 'stroke-linecap': 'round', opacity: 0.7, transform: 'translate(-6 -6)' });
  const collar = (x, y, vertical) => vertical ? path(rrect(x - 32, y - 9, 64, 18, 6), C.indD) + path(rrect(x - 32, y - 9, 64, 7, 3.5), C.indL, { opacity: 0.6 })
    : path(rrect(x - 9, y - 32, 18, 64, 6), C.indD) + path(rrect(x - 9, y - 32, 7, 64, 3.5), C.indL, { opacity: 0.6 });
  const W = 44;
  let s = '';
  s += pipe('M100,150 H300', W);
  s += pipe('M200,150 V270', W);
  s += pipe('M100,150 H80 A40,40 0 0 0 40,190 V250', W);
  s += pipe('M300,150 H320 A40,40 0 0 1 360,190 V250', W);
  s += pipe('M200,230 V260 A40,40 0 0 0 160,300 H130', W);
  /* collars at the joints */
  s += collar(112, 150, false) + collar(288, 150, false) + collar(200, 200, true);
  s += collar(40, 238, true) + collar(360, 238, true) + collar(142, 300, false);
  s += path(rrect(176, 170, 48, 24, 8), C.coral) + path(rrect(176, 170, 48, 8, 4), WARM, { opacity: 0.8 });
  b += g(s, { transform: 'translate(200 200) scale(0.88) translate(-200 -178)' });
  b += shadow(200, 330, 130, 7, 0.0);
  return b;
})());

/* 19 power outlet */
add('power-outlet', 'Wall power socket plate with switch', 'power outlet socket plug switch electrical electrician wall plate wiring electricity', (() => {
  let b = bg();
  b += defs(lin('po1', [[0, C.wh], [1, C.lgrey]], 0, 0, 1, 1));
  b += path(rrect(112, 52, 188, 304, 34), C.cool);
  b += path(rrect(104, 44, 188, 304, 34), url('po1'));
  b += path(rrect(104, 44, 188, 12, [34, 34, 0, 0]), C.wh);
  /* switch */
  b += path(rrect(140, 76, 116, 100, 16), C.panel) + path(rrect(158, 86, 80, 80, 12), C.ind);
  b += path(rrect(158, 86, 80, 38, [12, 12, 0, 0]), C.indL) + path(rrect(158, 86, 80, 10, [12, 12, 0, 0]), C.wh, { opacity: 0.4 });
  b += circle(198, 145, 7, C.coral);
  /* two outlets */
  [196, 270].forEach(y => {
    b += path(rrect(140, y, 116, 62, 16), C.panel) + path(rrect(140, y + 52, 116, 10, [0, 0, 16, 16]), C.cool, { opacity: 0.6 });
    b += path(rrect(164, y + 12, 10, 24, 5), C.ink) + path(rrect(222, y + 12, 10, 24, 5), C.ink) + circle(198, y + 42, 7, C.ink);
  });
  /* screws */
  [[198, 62], [198, 336]].forEach(p => { b += circle(p[0], p[1], 8, C.cool) + line(p[0] - 4, p[1] - 4, p[0] + 4, p[1] + 4, C.wh, 3); });
  return b;
})());

/* 20 cordless drill */
add('cordless-drill', 'Cordless drill with battery and bit', 'cordless drill power tool battery bit electric driver diy construction hardware', (() => {
  let b = bg();
  b += shadow(200, 358, 140, 8, 0.12);
  let s = '';
  s += path(roundPoly([[216, 180], [298, 180], [292, 304], [228, 310]], 0.14), C.indD);
  s += path(roundPoly([[216, 180], [250, 180], [244, 308], [228, 310]], 0.12), C.ind, { opacity: 0.7 });
  [214, 240, 266].forEach(y => { s += line(264, y, 290, y - 1, C.indL, 5, { opacity: 0.5 }); });
  s += path(rrect(214, 204, 18, 44, 9), C.coral);
  s += path(rrect(178, 300, 172, 52, 16), C.slate) + path(rrect(178, 300, 172, 16, [16, 16, 0, 0]), C.grey, { opacity: 0.5 }) + path(rrect(200, 330, 90, 10, 5), C.coral);
  s += path(rrect(130, 100, 206, 92, 42), C.ind) + path(rrect(130, 100, 206, 40, [42, 42, 0, 0]), C.indM) + path(rrect(150, 108, 120, 12, 6), C.indL, { opacity: 0.7 });
  [270, 288, 306].forEach(x => { s += line(x, 150, x, 176, C.indD, 5, { opacity: 0.6 }); });
  s += path(rrect(96, 122, 44, 48, 8), C.cool) + path(rrect(96, 122, 44, 14, 6), C.wh, { opacity: 0.7 });
  s += path(rrect(66, 132, 36, 28, 8), C.grey) + line(62, 146, 92, 146, C.slate, 8, { opacity: 0.0 });
  s += path(rrect(26, 140, 50, 14, 7), C.cool) + path(rrect(26, 140, 50, 5, 2.5), C.wh, { opacity: 0.7 });
  b += g(s, { transform: 'translate(6 -22)' });
  return b;
})());

module.exports = { pack: { id: 'gfx-lib-trades', title: 'Trades and home services', group: 'design', tags: 'hvac roofing plumbing electrical trades' }, items };
