'use strict';
/* Healthcare library set: flat SaaS style, no people. Light from the top left. */
const K = require('../../kit');
const { f, svg, path, rect, circle, ellipse, line, g, stroke, rrect, smooth, rot, polar, softStar } = K;

const I = '#4f46e5', D = '#3730a3', M = '#6366f1', L = '#a5b4fc', P = '#e0e7ff', V = '#eef2ff';
const C = '#ff7a59', DC = '#f0583a', INK = '#1e2433', SL = '#2b3346', GR = '#94a3b8', LG = '#e2e8f0', PN = '#f1f5f9', CG = '#cbd5e1', W = '#ffffff';

const items = [];
const add = (slug, title, tags, body) => items.push({ id: 'gx-lib-' + slug, title, tags, svg: svg(0, 0, body, '0 0 400 400') });
const bg = (c) => circle(200, 200, 168, c || V);
const rr = (x, y, w, h, r, fill, a) => path(rrect(x, y, w, h, r), fill, a);
const cross = (cx, cy, len, th, fill) => rr(cx - th / 2, cy - len / 2, th, len, th * 0.32, fill) + rr(cx - len / 2, cy - th / 2, len, th, th * 0.32, fill);
const shadow = (cx, cy, rx, ry, op) => ellipse(cx, cy, rx, ry, INK, { opacity: op || 0.08 });
const clip = (id, d) => '<clipPath id="' + id + '"><path d="' + d + '"/></clipPath>';
const hl = (d, w, op) => path(d, 'none', { stroke: W, 'stroke-width': w, 'stroke-linecap': 'round', opacity: op == null ? 0.6 : op });

/* 1 stethoscope */
add('stethoscope', 'Stethoscope', 'stethoscope doctor medical heart check clinic health exam hospital',
  bg() +
  stroke('M140,80 C140,175 160,222 200,232', D, 15) + stroke('M260,80 C260,175 240,222 200,232', I, 15) +
  stroke('M200,232 C200,270 275,240 275,272', I, 15) +
  rr(125, 52, 30, 40, 12, SL) + rr(245, 52, 30, 40, 12, SL) + circle(140, 50, 11, CG) + circle(260, 50, 11, CG) +
  circle(200, 232, 13, D) +
  circle(275, 318, 50, SL) + circle(275, 318, 40, CG) + circle(275, 318, 28, W) + circle(275, 318, 12, C) +
  hl('M246,300 A34,34 0 0 1 270,286', 6, 0.9) +
  rr(266, 262, 18, 20, 6, SL));

/* 2 heart with ECG */
const heart = 'M200,336 C84,260 60,178 98,126 C132,84 188,96 200,142 C212,96 268,84 302,126 C340,178 316,260 200,336Z';
const ecg = 'M52,212 H138 L162,158 L194,270 L226,186 L246,212 H348';
add('heart-ecg', 'Heart with heartbeat line', 'heart ecg heartbeat pulse cardiology health cardio medical love vital',
  bg() + shadow(200, 354, 90, 9) + path(heart, I) +
  clip('hc', heart) + g(rect(200, 60, 160, 300, D, { opacity: 0.35 }), { 'clip-path': 'url(#hc)' }) +
  hl('M104,150 C116,120 146,112 168,122', 9, 0.35) +
  stroke(ecg, W, 22) + stroke(ecg, C, 11));

/* 3 medical shield */
add('medical-shield', 'Shield with medical cross', 'shield medical cross protection insurance health safety secure care cover',
  bg() + path('M200,52 L78,98 V190 C78,268 130,322 200,352Z', M) + path('M200,52 L322,98 V190 C322,268 270,322 200,352Z', I) +
  path('M200,76 L100,114 V190 C100,252 142,298 200,326 C258,298 300,252 300,190 V114Z', 'none', { stroke: W, 'stroke-width': 4, opacity: 0.4, 'stroke-linejoin': 'round' }) +
  cross(200, 200, 104, 34, W));

/* 4 pill bottle */
const tab = (cx, cy, r) => circle(cx, cy + 4, r, CG) + circle(cx, cy, r, W) + stroke('M' + f(cx - r * 0.7) + ',' + f(cy) + ' H' + f(cx + r * 0.7), CG, 5) +
  hl('M' + f(cx - r * 0.6) + ',' + f(cy - r * 0.45) + ' A' + f(r * 0.75) + ',' + f(r * 0.75) + ' 0 0 1 ' + f(cx - r * 0.1) + ',' + f(cy - r * 0.78), 4, 1);
add('pill-bottle', 'Pill bottle with tablets', 'pill bottle medicine tablets pharmacy prescription drug capsule medication chemist',
  bg() + shadow(190, 352, 120, 10) +
  rr(95, 128, 130, 214, 26, I) + rr(95, 128, 44, 214, [26, 0, 0, 26], M, { opacity: 0.85 }) + rr(190, 128, 35, 214, [0, 26, 26, 0], D, { opacity: 0.45 }) +
  rect(95, 190, 130, 100, W) + rect(195, 190, 30, 100, PN) +
  rr(113, 208, 70, 12, 6, I) + rr(113, 232, 94, 10, 5, CG) + rr(113, 252, 80, 10, 5, CG) + rr(113, 270, 40, 10, 5, C) +
  rr(88, 70, 144, 70, 16, W) + rr(196, 70, 36, 70, [0, 16, 16, 0], LG) +
  [112, 134, 156, 178].map(x => rr(x, 82, 8, 46, 4, LG)).join('') +
  tab(290, 314, 30) + tab(334, 262, 26) +
  g(rr(-44, -20, 88, 40, 20, C) + rr(0, -20, 44, 40, [0, 20, 20, 0], W) + rr(-36, -14, 70, 9, 4.5, W, { opacity: 0.35 }), { transform: 'translate(300 200) ' + rot(-40, 0, 0) }));

/* 5 capsules and tablets */
const capsule = (len, wd, c1, c2) => {
  const h = wd / 2, x = -len / 2;
  return rr(x, -h, len / 2, wd, [h, 0, 0, h], c1) + rr(0, -h, len / 2, wd, [0, h, h, 0], c2) + rr(x + 14, -h + 9, len - 28, 9, 4.5, W, { opacity: 0.35 });
};
add('capsule-tablets', 'Capsules and tablets', 'capsule tablets pills medicine pharmacy drug vitamins supplement tablet medication dose',
  bg() + shadow(200, 352, 130, 9) +
  g(capsule(170, 70, C, W), { transform: 'translate(140 150) ' + rot(-35) }) +
  g(capsule(170, 70, I, P), { transform: 'translate(250 285) ' + rot(28) }) +
  circle(312, 142, 46, CG) + circle(312, 134, 46, W) + circle(312, 134, 34, PN) + stroke('M284,134 H340', CG, 6) +
  hl('M286,112 A34,34 0 0 1 308,100', 6, 1) +
  circle(100, 292, 40, M) + circle(100, 284, 40, L) + circle(100, 284, 28, P) + stroke('M76,284 H124', L, 6) +
  hl('M78,266 A28,28 0 0 1 96,256', 5, 1));

/* 6 first aid kit */
const kitBody = rrect(58, 146, 284, 196, 28);
add('first-aid-kit', 'First aid kit', 'first aid kit emergency medical box safety bandage rescue health supplies case',
  bg() + shadow(200, 354, 130, 9) +
  stroke('M148,150 V122 Q148,100 170,100 H230 Q252,100 252,122 V150', SL, 15) +
  path(kitBody, W) + clip('kitc', kitBody) +
  g(rect(300, 140, 50, 210, LG) + rect(58, 296, 290, 50, PN, { opacity: 0.8 }) + rect(58, 244, 290, 34, I) + rect(58, 244, 290, 8, M) + rect(300, 244, 50, 34, D), { 'clip-path': 'url(#kitc)' }) +
  rr(172, 232, 56, 58, 12, W) + rr(180, 242, 40, 8, 4, CG) +
  cross(200, 195, 82, 28, I) +
  circle(100, 261, 9, C) + circle(300, 261, 9, C));

/* 7 hospital */
add('hospital-building', 'Hospital building with cross', 'hospital building clinic medical centre health emergency care city architecture',
  bg() + rr(34, 336, 332, 16, 8, CG) +
  rr(52, 172, 100, 168, 8, PN) + rr(248, 172, 100, 168, 8, PN) + rr(52, 172, 100, 14, [8, 8, 0, 0], I) + rr(248, 172, 100, 14, [8, 8, 0, 0], I) +
  rr(140, 70, 120, 270, 10, W) + rr(228, 70, 32, 270, [0, 10, 10, 0], LG) + rr(132, 62, 136, 18, 9, I) + rr(132, 62, 50, 18, [9, 0, 0, 9], M) +
  circle(200, 128, 40, V) + cross(200, 128, 52, 18, C) +
  [0, 1, 2].map(r => [0, 1].map(c => rr(164 + c * 46, 176 + r * 36, 30, 24, 7, L)).join('')).join('') +
  [0, 1, 2].map(r => rr(68, 202 + r * 44, 32, 26, 7, L) + rr(112, 202 + r * 44, 26, 26, 7, L) + rr(262, 202 + r * 44, 26, 26, 7, L) + rr(302, 202 + r * 44, 32, 26, 7, L)).join('') +
  path('M174,340 V296 A26,26 0 0 1 226,296 V340Z', I) + path('M200,270 A26,26 0 0 1 226,296 V340 H200Z', D) + rect(196, 296, 8, 44, W, { opacity: 0.5 }));

/* 8 ambulance */
add('ambulance', 'Ambulance', 'ambulance emergency vehicle van rescue paramedic hospital transport siren health',
  bg() + shadow(205, 346, 170, 9, 0.1) +
  rr(40, 140, 238, 164, 20, W) + rr(40, 258, 238, 46, [0, 0, 20, 20], PN) +
  path('M270,166 H318 Q338,166 348,190 L368,236 Q372,246 372,258 V300 H270Z', W) +
  rect(40, 242, 332, 26, I) + rect(40, 242, 332, 8, M) +
  path('M290,182 H316 Q328,182 334,196 L348,226 H290Z', L) + path('M290,182 H304 L292,226 H290Z', P) +
  rr(40, 300, 332, 16, 8, SL) + rr(356, 276, 16, 12, 6, C) +
  cross(145, 190, 80, 28, C) +
  rr(204, 118, 66, 24, 12, C) + rr(214, 124, 30, 8, 4, W, { opacity: 0.55 }) +
  circle(120, 308, 38, SL) + circle(120, 308, 30, INK) + circle(120, 308, 17, CG) + circle(120, 308, 7, W) +
  circle(316, 308, 38, SL) + circle(316, 308, 30, INK) + circle(316, 308, 17, CG) + circle(316, 308, 7, W));

/* 9 thermometer */
const thermo =
  rr(170, 44, 60, 270, 30, W) + rr(204, 44, 26, 270, [0, 30, 30, 0], LG) + rr(170, 44, 60, 52, [30, 30, 0, 0], I) + rr(170, 44, 24, 52, [30, 0, 0, 0], M) +
  rr(190, 112, 20, 190, 10, PN) + rr(190, 168, 20, 140, 10, C) +
  [0, 1, 2, 3, 4].map(i => rr(214, 124 + i * 26, i % 2 ? 10 : 16, 5, 2.5, GR)).join('') +
  circle(200, 328, 40, W) + circle(200, 328, 28, C) + circle(190, 320, 7, W, { opacity: 0.6 });
add('thermometer', 'Thermometer', 'thermometer temperature fever health medical clinic heat check body measure',
  bg() + g(thermo, { transform: 'translate(20 -8) ' + rot(32, 200, 206) }));

/* 10 syringe */
const syr =
  rr(30, 197, 82, 7, 3.5, GR) +
  rr(104, 184, 28, 32, 6, M) + rr(104, 184, 28, 12, [6, 6, 0, 0], L, { opacity: 0.7 }) +
  rr(126, 168, 176, 64, 14, W) + rr(126, 208, 176, 24, [0, 0, 14, 14], LG) +
  rr(138, 180, 98, 40, 8, C) + rr(138, 180, 98, 11, [8, 8, 0, 0], W, { opacity: 0.3 }) +
  [0, 1, 2, 3, 4].map(i => rr(246 + i * 11, 176, 4, i % 2 ? 12 : 18, 2, I)).join('') +
  rr(296, 150, 16, 100, 8, I) + rr(296, 150, 16, 40, 8, M) +
  rr(308, 193, 70, 14, 7, CG) + rr(372, 170, 18, 60, 9, I) + rr(372, 170, 18, 24, 9, M);
add('syringe', 'Syringe', 'syringe injection needle vaccine vaccination shot medicine nurse clinic dose medical',
  bg() + shadow(200, 356, 120, 8, 0.07) + g(syr, { transform: 'translate(-7 0) ' + rot(-38, 205, 200) }));

/* 11 dna helix */
(function () {
  const A = 62, N = 4, y0 = 58, y1 = 342, H = (y1 - y0) / N;
  const xa = (y) => 200 + A * Math.sin((y - y0) / H * Math.PI);
  const seg = (xf, ya, yb) => { const p = []; for (let i = 0; i <= 12; i++) { const y = ya + (yb - ya) * i / 12; p.push([xf(y), y]); } return smooth(p, false); };
  let body = '';
  for (let h = 0; h < N; h++) {
    const ya = y0 + h * H, yb = ya + H, aFront = h % 2 === 0;
    const back = aFront ? (y) => 400 - xa(y) : xa, front = aFront ? xa : (y) => 400 - xa(y);
    body += stroke(seg(back, ya, yb), aFront ? C : I, 17);
    for (let k = 1; k < 4; k++) { const y = ya + H * k / 4, a = xa(y), b = 400 - a; body += line(a, y, b, y, L, 6); }
    body += stroke(seg(front, ya, yb), aFront ? I : C, 17);
  }
  add('dna-helix', 'DNA double helix', 'dna helix genetics biology science genome gene lab research chromosome medical',
    bg() + g(body, { transform: rot(24, 200, 200) }));
})();

/* 12 microscope */
add('microscope', 'Microscope', 'microscope lab science research laboratory biology magnify slide medical analysis',
  bg() + shadow(200, 354, 130, 8) +
  rr(96, 318, 190, 32, 16, I) + rr(96, 318, 190, 12, [16, 16, 0, 0], M) +
  stroke('M268,322 C344,310 344,190 262,148', D, 38) + stroke('M268,322 C338,308 338,196 262,152', I, 28) +
  stroke('M262,142 L196,128', D, 28) + stroke('M262,142 L196,128', I, 18) + rr(146, 262, 196, 20, 10, SL) + rr(300, 252, 48, 40, 10, D) + rr(165, 252, 80, 12, 4, P) + rr(176, 255, 36, 6, 3, W, { opacity: 0.8 }) +
  g(rr(162, 64, 54, 128, 12, M) + rr(162, 64, 20, 128, [12, 0, 0, 12], L, { opacity: 0.55 }) + rr(206, 64, 10, 128, [0, 12, 12, 0], I, { opacity: 0.7 }) +
    rr(170, 34, 38, 36, 8, SL) + rr(174, 24, 30, 14, 7, CG) + rr(172, 190, 38, 14, 4, CG) + rr(176, 202, 30, 30, 8, SL) + rr(183, 230, 16, 14, 4, GR), { transform: rot(22, 190, 150) + ' translate(-6 0)' }) +
  circle(310, 242, 17, C) + circle(310, 242, 7, W));

/* 13 test tubes */
(function () {
  const tube = (cx, top, lt, lc) => {
    const w = 34, x = cx - w / 2, bot = 308, r = w / 2, d = 'M' + f(x) + ',' + top + ' V' + (bot - r) + ' A' + r + ',' + r + ' 0 0 0 ' + f(x + w) + ',' + (bot - r) + ' V' + top + 'Z';
    return path(d, W) + clip('tt' + cx, d) +
      g(rect(x, lt, w, 330 - lt, lc) + rect(x, lt, w, 7, W, { opacity: 0.45 }) + rect(x + w * 0.64, top, w * 0.36, 280, INK, { opacity: 0.08 }), { 'clip-path': 'url(#tt' + cx + ')' }) +
      rr(x + 6, top + 12, 5, 64, 2.5, W, { opacity: 0.9 }) + rr(x - 5, top - 8, w + 10, 13, 6.5, LG);
  };
  add('test-tubes', 'Test tubes in a rack', 'test tubes lab laboratory chemistry science rack sample blood test research medical',
    bg(P) + shadow(200, 350, 140, 8, 0.1) +
    rr(70, 214, 14, 112, 5, D) + rr(316, 214, 14, 112, 5, D) + rr(60, 310, 280, 22, 11, I) + rr(60, 310, 280, 8, [11, 11, 0, 0], M) +
    tube(130, 60, 112, C) + tube(200, 48, 96, I) + tube(270, 74, 134, L) +
    circle(196, 150, 4, W, { opacity: 0.8 }) + circle(204, 130, 3, W, { opacity: 0.8 }) + circle(130, 170, 4, W, { opacity: 0.7 }) + circle(272, 190, 3, W, { opacity: 0.7 }) +
    rr(56, 196, 288, 14, 7, M) + rr(56, 200, 288, 44, [4, 4, 14, 14], I) + rr(56, 200, 288, 8, 4, L, { opacity: 0.5 }) + rr(306, 200, 38, 44, [0, 0, 14, 0], D, { opacity: 0.45 }) +
    [130, 200, 270].map(x => ellipse(x, 204, 21, 6, D) + ellipse(x, 206, 17, 4, INK, { opacity: 0.55 })).join(''));
})();

/* 14 tooth */
const tooth = 'M116,118 C112,70 166,58 200,86 C234,58 288,70 284,118 C284,166 270,196 266,240 C264,300 254,346 230,346 C212,346 208,298 200,264 C192,298 188,346 170,346 C146,346 136,300 134,240 C130,196 116,166 116,118Z';
add('tooth', 'Tooth', 'tooth molar dental dentist teeth oral care clinic smile hygiene dentistry',
  bg(P) + circle(200, 200, 168, L, { opacity: 0.4 }) + shadow(200, 360, 80, 7, 0.12) + path(tooth, W) + clip('tc', tooth) +
  g(path('M280,70 C262,130 246,190 252,250 C256,300 248,336 244,370 H320 V60Z', CG, { opacity: 0.7 }), { 'clip-path': 'url(#tc)' }) +
  path('M146,110 C146,92 164,86 178,94', 'none', { stroke: L, 'stroke-width': 8, 'stroke-linecap': 'round', opacity: 0.8 }) +
  path('M140,150 C138,176 144,196 150,216', 'none', { stroke: V, 'stroke-width': 8, 'stroke-linecap': 'round' }) +
  path(softStar(330, 96, 4, 22, 5, -90, 0.2), I) + path(softStar(86, 270, 4, 14, 3.5, -90, 0.2), C));

/* 15 clipboard */
add('clipboard-health', 'Clipboard with medical cross', 'clipboard checklist medical record chart report patient health form notes clinic',
  bg() + shadow(200, 362, 100, 7) +
  rr(92, 56, 216, 304, 24, I) + rr(92, 56, 70, 304, [24, 0, 0, 24], M, { opacity: 0.7 }) + rr(264, 56, 44, 304, [0, 24, 24, 0], D, { opacity: 0.45 }) +
  rr(112, 90, 176, 250, 12, W) + rr(250, 90, 38, 250, [0, 12, 12, 0], PN) +
  rr(146, 36, 108, 50, 14, SL) + rr(170, 48, 60, 14, 7, CG) +
  circle(200, 160, 40, V) + cross(200, 160, 50, 18, I) +
  [0, 1, 2].map(i => circle(140, 238 + i * 34, 9, i < 2 ? I : L) + rr(160, 233 + i * 34, 108 - i * 22, 10, 5, i < 2 ? CG : LG)).join('') +
  stroke('M135,238 L139,242 L146,233', W, 3) + stroke('M135,272 L139,276 L146,267', W, 3));

/* 16 appointment calendar */
add('appointment-calendar', 'Appointment calendar', 'calendar appointment schedule booking date doctor visit clinic planner health day',
  bg() + shadow(204, 352, 110, 8) +
  rr(72, 84, 256, 264, 26, W) + rr(264, 84, 64, 264, [0, 26, 26, 0], PN) + rr(72, 84, 256, 72, [26, 26, 0, 0], I) + rr(72, 84, 100, 72, [26, 0, 0, 0], M, { opacity: 0.6 }) +
  rr(126, 58, 22, 52, 11, SL) + rr(252, 58, 22, 52, 11, SL) + cross(200, 120, 38, 14, W) +
  [0, 1, 2].map(r => [0, 1, 2, 3].map(c => {
    const hot = r === 1 && c === 2, sel = r === 0 && c === 0;
    return rr(98 + c * 62, 178 + r * 52, 44, 38, 10, hot ? C : sel ? L : LG);
  }).join('')).join(''));

/* 17 blood drop */
const drop = 'M200,52 C226,98 290,168 290,238 C290,292 250,332 200,332 C150,332 110,292 110,238 C110,168 174,98 200,52Z';
add('blood-drop', 'Blood drop', 'blood drop donation donor transfusion plasma water liquid health red cross lab',
  bg() + ellipse(200, 350, 74, 9, L, { opacity: 0.6 }) + path(drop, C) + clip('bd', drop) +
  g(path('M214,60 C260,140 300,190 300,250 C300,300 250,336 200,336 C230,300 250,250 230,160Z', DC), { 'clip-path': 'url(#bd)' }) +
  hl('M146,214 C140,244 150,274 170,292', 13, 0.85) +
  ellipse(238, 290, 14, 9, W, { opacity: 0.4, transform: rot(-30, 238, 290) }) +
  circle(150, 186, 7, W, { opacity: 0.6 }));

/* 18 bandage roll */
(function () {
  const rings = [[106, W], [94, LG], [82, W], [70, LG], [58, W], [46, L]];
  const strip = 'M150,270 C226,274 252,304 306,304 H350 A23,23 0 0 1 350,350 H306 C252,350 214,302 176,284Z';
  const flap = 'M330,304 H350 A23,23 0 0 1 350,350 H306Z';
  add('bandage-roll', 'Roll of bandage', 'bandage roll gauze dressing first aid wound care medical wrap injury health supplies',
    bg(P) + shadow(215, 358, 140, 7, 0.1) +
    path(strip, CG, { transform: 'translate(0 5)' }) + path(strip, W) + clip('bs', strip) +
    g(path(flap, LG) + path('M330,304 L306,350 L322,350 L344,304Z', CG, { opacity: 0.6 }) + rect(168, 340, 190, 14, CG, { opacity: 0.35 }), { 'clip-path': 'url(#bs)' }) +
    stroke('M330,304 L306,350', GR, 2.5, { opacity: 0.7 }) +
    rr(236, 326, 44, 6, 3, L, { opacity: 0.8 }) +
    circle(166, 178, 108, CG) + rings.map(r => circle(164, 170, r[0], r[1])).join('') +
    circle(164, 170, 30, I) + circle(164, 170, 18, D) + circle(158, 164, 6, M) +
    [0, 1, 2, 3, 4].map(i => { const p = polar(164, 170, 74, -200 + i * 40); return circle(p[0], p[1], 4, CG, { opacity: 0.9 }); }).join(''));
})();

/* 19 lungs */
const lungL = 'M176,126 C128,114 84,196 78,284 C74,330 140,344 168,318 C186,300 190,200 184,142Z';
const lungHi = 'M176,126 C128,114 84,196 78,284 C76,312 100,330 126,332 C104,296 120,190 176,126Z';
add('lungs', 'Lungs', 'lungs breathing respiratory chest organ pulmonary health anatomy asthma medical breath',
  bg(P) + stroke('M200,150 L158,184', I, 14) + stroke('M200,150 L242,184', I, 14) +
  path(lungL, M) + path(lungHi, L, { opacity: 0.5 }) +
  K.mirrorX(path(lungL, I), 200) +
  stroke('M170,184 C150,208 134,236 126,276', W, 7, { opacity: 0.85 }) + stroke('M156,208 C176,228 176,254 172,282', W, 6, { opacity: 0.85 }) + stroke('M146,236 C130,244 118,256 108,274', W, 6, { opacity: 0.85 }) +
  stroke('M230,184 C250,208 266,236 274,276', W, 7, { opacity: 0.85 }) + stroke('M244,208 C224,228 224,254 228,282', W, 6, { opacity: 0.85 }) + stroke('M254,236 C270,244 282,256 292,274', W, 6, { opacity: 0.85 }) +
  rr(186, 48, 28, 118, 14, W) + [0, 1, 2, 3, 4].map(i => rr(186, 62 + i * 20, 28, 7, 3.5, L)).join(''));

/* 20 mortar and pestle */
(function () {
  const leaf = (x, y, a, s, c1) => g(path('M0,0 C14,-30 56,-30 76,0 C56,30 14,30 0,0Z', c1) + stroke('M6,0 H62', W, 3.5, { opacity: 0.7 }), { transform: 'translate(' + x + ' ' + y + ') ' + rot(a) + ' scale(' + s + ')' });
  const bowl = 'M82,208 H318 C318,296 270,340 200,340 C130,340 82,296 82,208Z';
  add('mortar-pestle', 'Mortar and pestle with leaves', 'mortar pestle pharmacy herbs medicine apothecary ayurveda natural remedy grind leaves herbal',
    bg() + shadow(200, 356, 120, 8, 0.1) +
    leaf(96, 196, -150, 0.9, L) + leaf(314, 190, -30, 0.85, M) + leaf(86, 262, 170, 0.7, M) + leaf(322, 262, 10, 0.75, L) +
    rr(150, 330, 100, 24, 12, D) +
    ellipse(200, 208, 124, 26, D) + path(bowl, I) + clip('mb', bowl) +
    g(path('M82,208 H150 C140,260 150,320 190,340 C130,340 82,296 82,208Z', M, { opacity: 0.9 }) + path('M268,208 H320 C320,300 260,340 200,340 C250,320 270,270 268,208Z', D, { opacity: 0.55 }), { 'clip-path': 'url(#mb)' }) +
    stroke('M104,236 C108,262 120,284 138,300', W, 7, { opacity: 0.35 }) +
    ellipse(200, 208, 108, 18, SL) + ellipse(200, 214, 98, 11, INK, { opacity: 0.5 }) +
    g(rr(-17, -170, 34, 188, 17, W) + rr(3, -170, 14, 188, [0, 17, 17, 0], LG) + rr(-22, -178, 44, 44, 22, C) + circle(-8, -164, 7, W, { opacity: 0.5 }), { transform: 'translate(222 205) ' + rot(26) }));
})();

module.exports = { pack: { id: 'gfx-lib-healthcare', title: 'Healthcare', group: 'design', tags: 'healthcare medical clinic' }, items };
