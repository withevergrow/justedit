'use strict';
/* SaaS style trial (Sonnet): five scenes, flat vector, light from the top left, no outlines. Kit: ../kit.js */
const K = require('../kit');
const { svg, path, circle, ellipse, rect, line, g, stroke, rrect, smooth, shade, softStar, rng, f } = K;

const C = {
  ind: '#4f46e5', ind2: '#3730a3', mid: '#6366f1', lt: '#a5b4fc', pale: '#e0e7ff', vp: '#eef2ff',
  co: '#ff7a59', co2: '#f0583a', ink: '#1e2433', sl: '#2b3346', gr: '#94a3b8', lg: '#e2e8f0', bg: '#f1f5f9', cs: '#cbd5e1', w: '#ffffff',
  sk: '#f6c3a0', sk2: '#b97a58'
};
const R = (x, y, w, h, r, fill, a) => path(rrect(x, y, w, h, r), fill, a);
const card = (x, y, w, h, r) => R(x + 3, y + 5, w, h, r == null ? 12 : r, C.ind, { opacity: 0.13 }) + R(x, y, w, h, r == null ? 12 : r, C.w);
const check = (x, y, s, col, sw) => stroke('M' + f(x - 5 * s) + ' ' + f(y) + 'L' + f(x - 1 * s) + ' ' + f(y + 4.5 * s) + 'L' + f(x + 6 * s) + ' ' + f(y - 5 * s), col, sw || 3);
const checkBadge = (x, y, r, col) => circle(x, y, r, col) + check(x, y, r / 12, C.w, Math.max(2.4, r / 4.5));
const blob = (cx, cy, rx, ry, seed, fill) => {
  const rn = rng(seed), p = [];
  for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6, k = 0.92 + rn() * 0.12; p.push([cx + rx * k * Math.cos(a), cy + ry * k * Math.sin(a)]); }
  return path(smooth(p, true), fill);
};
const bars = (x, y, w, h, n, col) => { let s = ''; for (let i = 0; i < n; i++) s += R(x, y + i * 11, w * (i % 2 ? 0.65 : 1), h, h / 2, col); return s; };
const ring = (cx, cy, r, sw, pct, col, track) => circle(cx, cy, r, 'none', { stroke: track, 'stroke-width': sw }) +
  circle(cx, cy, r, 'none', { stroke: col, 'stroke-width': sw, 'stroke-linecap': 'round', 'stroke-dasharray': f(2 * Math.PI * r * pct) + ' ' + f(2 * Math.PI * r), transform: 'rotate(-90 ' + f(cx) + ' ' + f(cy) + ')' });

/* ---------------------------------------------------------------- people */
function head(cx, cy, style, skin, hair) {
  const rx = 14.5, ry = 17, sh = shade(skin, -10);
  let s = '';
  if (style === 'long') s += path('M' + f(cx - 17) + ' ' + f(cy - 2) + 'Q' + f(cx - 22) + ' ' + f(cy + 24) + ' ' + f(cx - 14) + ' ' + f(cy + 38) + 'L' + f(cx + 14) + ' ' + f(cy + 38) + 'Q' + f(cx + 22) + ' ' + f(cy + 24) + ' ' + f(cx + 17) + ' ' + f(cy - 2) + 'Q' + f(cx) + ' ' + f(cy - 30) + ' ' + f(cx - 17) + ' ' + f(cy - 2) + 'Z', hair);
  if (style === 'bun') s += circle(cx, cy - ry - 7, 8, hair);
  /* neck */
  s += R(cx - 5.5, cy + ry - 9, 11, 18, 4, sh) + R(cx - 5.5, cy + ry - 9, 8, 14, 4, skin);
  s += circle(cx - rx, cy + 2, 3.6, sh) + circle(cx + rx, cy + 2, 3.6, sh);
  s += ellipse(cx, cy, rx, ry, skin);
  if (style === 'swept') {
    s += path('M' + f(cx - 15.5) + ' ' + f(cy - 1) + 'Q' + f(cx - 19) + ' ' + f(cy - 22) + ' ' + f(cx + 1) + ' ' + f(cy - 23) + 'Q' + f(cx + 20) + ' ' + f(cy - 22) + ' ' + f(cx + 16) + ' ' + f(cy - 3) + 'Q' + f(cx + 13) + ' ' + f(cy - 11) + ' ' + f(cx + 4) + ' ' + f(cy - 12) + 'Q' + f(cx - 8) + ' ' + f(cy - 11) + ' ' + f(cx - 15.5) + ' ' + f(cy - 1) + 'Z', hair);
    s += ellipse(cx + 3, cy - 22, 12, 5, hair, { transform: 'rotate(-12 ' + f(cx + 3) + ' ' + f(cy - 22) + ')' });
  } else if (style === 'long') {
    s += path('M' + f(cx - 15.5) + ' ' + f(cy + 4) + 'Q' + f(cx - 20) + ' ' + f(cy - 24) + ' ' + f(cx + 2) + ' ' + f(cy - 22) + 'Q' + f(cx + 19) + ' ' + f(cy - 20) + ' ' + f(cx + 15.5) + ' ' + f(cy + 4) + 'Q' + f(cx + 12) + ' ' + f(cy - 9) + ' ' + f(cx + 2) + ' ' + f(cy - 13) + 'Q' + f(cx - 10) + ' ' + f(cy - 8) + ' ' + f(cx - 15.5) + ' ' + f(cy + 4) + 'Z', hair);
  } else if (style === 'bun') {
    s += path('M' + f(cx - 15.5) + ' ' + f(cy) + 'Q' + f(cx - 18) + ' ' + f(cy - 22) + ' ' + f(cx) + ' ' + f(cy - 21) + 'Q' + f(cx + 18) + ' ' + f(cy - 22) + ' ' + f(cx + 15.5) + ' ' + f(cy) + 'Q' + f(cx + 11) + ' ' + f(cy - 11) + ' ' + f(cx) + ' ' + f(cy - 12) + 'Q' + f(cx - 11) + ' ' + f(cy - 11) + ' ' + f(cx - 15.5) + ' ' + f(cy) + 'Z', hair);
  }
  return s;
}
function arm(S, E, W, sleeve, skin, finger) {
  const dx = W[0] - E[0], dy = W[1] - E[1], l = Math.hypot(dx, dy) || 1;
  let s = line(E[0], E[1], W[0], W[1], skin, 9);
  s += circle(W[0], W[1], 5.6, skin);
  if (finger) s += line(W[0], W[1], W[0] + dx / l * 14, W[1] + dy / l * 14, skin, 3.8);
  s += line(S[0], S[1], E[0], E[1], sleeve, 13.5) + circle(S[0], S[1], 7, sleeve);
  return s;
}
/* a standing person, feet at (0,0), about 215 tall; o.ra = [elbow, wrist] of the pointing arm (right side) */
function standing(o) {
  const skin = o.skin || C.sk, sh = shade(skin, -10);
  let s = '';
  /* legs and shoes */
  s += path('M-21 -100Q-23 -52 -18 -11L-3 -11Q-1 -55 -1 -100Z', o.pants);
  s += path('M21 -100Q23 -52 18 -11L3 -11Q1 -55 1 -100Z', shade(o.pants, -5));
  s += R(-22, -108, 44, 22, 8, o.pants);
  s += path('M-19 -12L-3 -12L-2 -5Q-2 0 -6 0L-22 0Q-26 -4 -19 -12Z', o.shoes) + path('M19 -12L3 -12L2 -5Q2 0 6 0L22 0Q26 -4 19 -12Z', shade(o.shoes, -5));
  /* torso */
  s += path('M-24 -172Q0 -181 24 -172Q28 -140 22 -98L-22 -98Q-28 -140 -24 -172Z', o.shirt);
  s += path('M10 -176L24 -172Q28 -140 22 -98L9 -98Q16 -138 10 -176Z', shade(o.shirt, -7));
  /* arms */
  const la = o.la || [[-31, -134], [-29, -108]];
  s += arm([-22, -163], la[0], la[1], o.shirt, skin, false);
  const ra = o.ra || [[31, -134], [29, -108]];
  s += arm([22, -163], ra[0], ra[1], shade(o.shirt, -4), skin, !!o.point);
  s += head(0, -199, o.hairStyle, skin, C.ink);
  return g(s, { transform: 'translate(' + f(o.x) + ' ' + f(o.y) + ') scale(' + f((o.flip ? -1 : 1) * o.s) + ' ' + f(o.s) + ')' });
}
/* seated cross-legged with a laptop, one finger up (origin on the ground at the middle) */
function seated(x, y, s) {
  const pants = C.ink, shoe = '#3b4560';
  let b = '';
  b += ellipse(0, 2, 98, 9, C.ind, { opacity: 0.12 });
  /* legs */
  b += path(smooth([[-82, -14], [-70, -35], [-34, -42], [0, -36], [36, -42], [70, -35], [82, -14], [60, 0], [10, -4], [-34, -2], [-62, 0]], true), pants);
  b += line(-62, -18, 26, -10, shade(pants, 6), 24);
  b += line(62, -18, -26, -7, shade(pants, 12), 22);
  b += ellipse(36, -9, 17, 9, shoe, { transform: 'rotate(-6 36 -9)' }) + ellipse(-36, -7, 17, 9, shade(shoe, -6), { transform: 'rotate(6 -36 -7)' });
  /* torso and head */
  b += path('M-28 -122Q0 -132 28 -122Q34 -80 30 -30L-30 -30Q-34 -80 -28 -122Z', C.ind);
  b += path('M12 -126L28 -122Q34 -80 30 -30L11 -30Q19 -78 12 -126Z', shade(C.ind, -7));
  b += head(0, -153, 'swept', C.sk, C.ink);
  /* raised arm with a finger up */
  b += arm([-24, -114], [-54, -88], [-62, -122], C.ind, C.sk, false);
  b += line(-62, -122, -62, -140, C.sk, 3.8) + circle(-55, -118, 3.4, C.sk);
  /* laptop on the lap, back to us */
  b += R(-18, -66, 70, 48, 5, C.sl) + R(-18, -66, 70, 5, 2.5, '#3b4560') + circle(17, -42, 3.3, C.w, { opacity: 0.9 });
  b += arm([24, -114], [44, -84], [34, -64], shade(C.ind, -4), C.sk, false);
  return g(b, { transform: 'translate(' + f(x) + ' ' + f(y) + ') scale(' + f(s) + ')' });
}
function laptopFront(x, y, w, h) {
  return R(x - 16, y + h - 2, w + 32, 14, 6, C.cs) + R(x - 16, y + h - 2, w + 32, 5, 2.5, C.lg) + R(x + w / 2 - 20, y + h - 2, 40, 5, [0, 0, 5, 5], C.gr) +
    R(x, y, w, h, 9, C.sl) + R(x + 6, y + 6, w - 12, h - 12, 4, '#f8fafc');
}

const items = [];
const add = (id, title, tags, body) => items.push({ id: 'gx-sonnet-' + id, title, tags, svg: svg(0, 0, body, '0 0 600 440') });

/* ---------------------------------------------------------------- 1. analytics dashboard */
(function () {
  let b = blob(300, 228, 275, 188, 7, C.pale);
  b += ellipse(240, 398, 210, 11, C.ind, { opacity: 0.1 });
  /* desk */
  b += R(86, 264, 10, 132, 3, C.gr) + R(354, 264, 10, 132, 3, C.gr) + R(58, 252, 334, 13, 6, C.cs) + R(58, 252, 334, 4, 2, C.lg);
  /* plant on the floor */
  b += path('M30 352L66 352L60 396L36 396Z', C.co) + path('M30 352L48 352L44 396L36 396Z', C.co2, { opacity: 0.0 }) + R(27, 346, 42, 10, 5, C.co2);
  b += path('M48 348Q26 332 24 296Q46 306 48 348Z', C.ind) + path('M48 348Q70 330 74 292Q50 304 48 348Z', C.mid) + path('M48 348Q40 316 48 280Q58 314 48 348Z', C.lt) + path('M48 348Q34 340 12 336Q28 326 48 348Z', C.mid);
  /* laptop */
  b += laptopFront(120, 100, 220, 138);
  b += R(126, 106, 34, 126, [4, 0, 0, 4], C.ind) + circle(143, 119, 5.5, C.w, { opacity: 0.95 });
  for (let i = 0; i < 4; i++) b += R(133, 135 + i * 10, 20 - (i % 2) * 5, 4, 2, C.lt, { opacity: i === 0 ? 1 : 0.55 });
  b += R(168, 112, 54, 6, 3, C.lg) + circle(322, 115, 5, C.lt) + circle(308, 115, 5, C.cs);
  const tc = [C.ind, C.co, C.mid];
  for (let i = 0; i < 3; i++) { const x = 168 + i * 56; b += R(x, 124, 50, 24, 5, C.vp) + circle(x + 9, 133, 4, tc[i]) + R(x + 17, 130, 22, 4, 2, C.cs) + R(x + 8, 139, 26, 5, 2.5, C.sl, { opacity: 0.85 }); }
  b += R(168, 154, 82, 72, 6, C.w);
  const hs = [18, 28, 22, 38, 30, 48];
  hs.forEach((h, i) => { b += R(177 + i * 11.5, 216 - h, 8, h, 2.5, i === 5 ? C.ind : C.lt); });
  b += stroke('M176 202Q200 190 214 194T244 176', C.co, 2.4);
  b += R(256, 154, 74, 72, 6, C.w) + ring(293, 188, 17, 9, 0.55, C.ind, C.lt);
  b += circle(293, 188, 17, 'none', { stroke: C.co, 'stroke-width': 9, 'stroke-dasharray': f(2 * Math.PI * 17 * 0.25) + ' ' + f(2 * Math.PI * 17), transform: 'rotate(108 293 188)' });
  b += R(266, 213, 20, 4, 2, C.cs) + R(290, 213, 28, 4, 2, C.lg);
  /* floating cards */
  b += card(14, 62, 92, 66) + R(26, 74, 30, 6, 3, C.cs) + R(26, 85, 44, 9, 4.5, C.ink);
  b += path('M26 118Q40 108 52 112T76 104T94 98L94 120L26 120Z', C.pale) + stroke('M26 118Q40 108 52 112T76 104T94 98', C.ind, 3) + circle(94, 98, 4.5, C.co);
  b += R(372, 54, 92, 36, 18, C.co) + R(374, 54, 88, 12, 8, C.w, { opacity: 0.14 }) + stroke('M395 80V64M388 71L395 64L402 71', C.w, 3.6) + R(414, 66, 36, 8, 4, C.w, { opacity: 0.92 }) + R(414, 78, 24, 5, 2.5, C.w, { opacity: 0.6 });
  b += card(396, 112, 160, 66) + circle(419, 134, 11, C.pale) + stroke('M413 135L418 140L426 130', C.ind, 3) + R(438, 127, 70, 6, 3, C.cs) + R(438, 138, 40, 5, 2.5, C.lg);
  b += R(412, 156, 130, 8, 4, C.lg) + R(412, 156, 94, 8, 4, C.mid);
  b += seated(496, 404, 1.0);
  add('dashboard', 'Analytics dashboard with a person on a laptop', 'saas analytics dashboard laptop chart kpi growth startup software metrics report', b);
})();

/* ---------------------------------------------------------------- 2. team around a big screen */
(function () {
  let b = blob(300, 232, 280, 190, 3, C.pale);
  b += ellipse(300, 414, 250, 11, C.ind, { opacity: 0.1 });
  /* stand */
  b += line(300, 336, 232, 398, C.sl, 11) + line(300, 336, 368, 398, C.sl, 11) + line(300, 336, 300, 402, C.sl, 11) + R(291, 246, 18, 96, 5, C.gr);
  /* screen */
  b += R(130, 34, 330, 214, 12, C.sl) + R(130, 34, 330, 6, 3, '#3b4560') + R(139, 44, 312, 196, 6, '#f8fafc');
  b += R(150, 54, 64, 7, 3.5, C.lg) + circle(420, 58, 4.5, C.co) + circle(407, 58, 4.5, C.lt) + circle(434, 58, 4.5, C.cs);
  b += R(150, 72, 196, 160, 8, C.w);
  for (let i = 0; i < 4; i++) b += line(162, 100 + i * 28, 334, 100 + i * 28, C.lg, 1.4);
  const hs = [30, 44, 38, 58, 52, 74, 68, 98];
  hs.forEach((h, i) => { b += R(163 + i * 21, 212 - h, 14, h, 4, i > 5 ? C.ind : C.lt); });
  b += stroke('M170 188Q196 170 216 176T258 148T300 134T328 108', C.co, 3.4) + circle(328, 108, 5, C.co);
  b += R(354, 72, 92, 76, 8, C.w) + ring(392, 110, 19, 9, 0.66, C.ind, C.lt) + R(418, 96, 24, 5, 2.5, C.cs) + R(418, 108, 18, 5, 2.5, C.lg);
  b += R(354, 156, 92, 76, 8, C.w);
  const av = [C.co, C.ind, C.lt];
  for (let i = 0; i < 3; i++) b += circle(370, 174 + i * 22, 6.5, av[i]) + R(384, 171 + i * 22, 50 - i * 8, 5, 2.5, C.cs);
  /* floating cards */
  b += card(14, 56, 116, 54) + circle(44, 83, 17, C.w) + circle(44, 83, 14, C.co) + circle(66, 83, 17, C.w) + circle(66, 83, 14, C.ind) + circle(88, 83, 17, C.w) + circle(88, 83, 14, C.lt);
  b += R(86, 79, 18, 8, 4, C.pale, { opacity: 0 }) + circle(44, 79, 4.5, C.w) + path('M36 91Q44 84 52 91Z', C.w) + circle(66, 79, 4.5, C.w) + path('M58 91Q66 84 74 91Z', C.w);
  b += path('M506 108L498 128L526 108Z', C.ind) + R(486, 52, 94, 58, 18, C.ind) + R(486, 52, 94, 14, 9, C.w, { opacity: 0.12 }) + circle(512, 82, 5, C.w) + circle(533, 82, 5, C.w) + circle(554, 82, 5, C.w, { opacity: 0.6 });
  /* people */
  b += standing({ x: 168, y: 412, s: 0.95, shirt: C.co, pants: C.sl, shoes: C.ink, hairStyle: 'long', la: [[-30, -138], [-24, -112]], ra: [[32, -132], [28, -106]] });
  b += standing({ x: 300, y: 414, s: 0.98, shirt: C.ind, pants: C.ink, shoes: '#3b4560', hairStyle: 'swept', point: true, ra: [[43, -176], [62, -204]], la: [[-31, -134], [-29, -108]] });
  b += standing({ x: 432, y: 412, s: 0.94, skin: C.sk2, shirt: C.lt, pants: C.sl, shoes: C.ink, hairStyle: 'bun', la: [[-31, -134], [-29, -108]], ra: [[32, -132], [29, -106]] });
  add('team-screen', 'Team presenting around a big screen', 'saas team meeting presentation screen chart people standing office collaboration report', b);
})();

/* ---------------------------------------------------------------- 3. cloud sync and security */
(function () {
  let b = blob(300, 226, 275, 184, 11, C.vp);
  b += ellipse(300, 388, 276, 17, C.pale);
  /* cloud */
  const cloud = (dx, dy, col) => g(R(190, 112, 232, 62, 31, col) + circle(252, 116, 40, col) + circle(312, 94, 54, col) + circle(372, 120, 42, col), { transform: 'translate(' + dx + ' ' + dy + ')' });
  b += cloud(3, 7, C.mid) + cloud(0, 0, C.lt);
  b += ellipse(290, 76, 28, 12, C.pale, { opacity: 0.55, transform: 'rotate(-14 290 76)' }) + ellipse(238, 108, 16, 8, C.pale, { opacity: 0.5, transform: 'rotate(-20 238 108)' });
  /* shield */
  const sh = 'M300 98Q326 113 350 116Q352 180 300 216Q248 180 250 116Q274 113 300 98Z';
  b += path(sh, C.ind2, { transform: 'translate(4 6)', opacity: 0.25 }) + path(sh, C.ind);
  b += path('M300 98Q274 113 250 116Q248 180 300 216Z', C.mid) + path('M300 108Q320 120 340 123Q340 172 300 204Q260 172 260 123Q280 120 300 108Z', C.ind, { opacity: 0.0 });
  b += stroke('M276 158L293 175L326 138', C.w, 11);
  /* laptop, phone, sync */
  b += laptopFront(82, 262, 160, 98);
  b += R(92, 274, 140, 8, 4, C.lg) + circle(112, 302, 9, C.pale) + stroke('M107 302L111 306L118 298', C.ind, 2.4) + R(128, 297, 60, 6, 3, C.cs) + circle(112, 326, 9, C.pale) + stroke('M107 326L111 330L118 322', C.ind, 2.4) + R(128, 321, 44, 6, 3, C.cs);
  b += R(332, 368, 80, 9, 4.5, C.gr) + R(346, 256, 52, 114, 10, C.sl) + R(351, 262, 42, 102, 6, '#f8fafc');
  b += R(364, 267, 16, 4, 2, C.cs) + circle(372, 296, 8, C.lt) + circle(380, 294, 6, C.lt) + circle(364, 298, 5.5, C.lt) + R(356, 296, 32, 7, 3.5, C.lt) + R(358, 318, 28, 5, 2.5, C.lg) + R(361, 328, 22, 5, 2.5, C.lg);
  b += circle(372, 348, 9, C.co) + stroke('M367.5 348L371 351.5L377 345', C.w, 2.4);
  b += stroke('M250 298Q294 214 338 298', C.ind, 3.2, { 'stroke-dasharray': '0.1 9' });
  b += circle(294, 256, 18, C.ind, { opacity: 0 }) + circle(296, 261, 19, C.ind, { opacity: 0.13 }) + circle(293, 256, 19, C.w);
  b += stroke('M284 253A10 10 0 0 1 301 249', C.ind, 3) + path('M301 243L308 252L297 254Z', C.ind) + stroke('M302 260A10 10 0 0 1 285 264', C.ind, 3) + path('M285 270L278 261L289 259Z', C.ind);
  /* cards */
  b += card(32, 92, 112, 56) + checkBadge(60, 120, 15, C.ind) + R(84, 109, 44, 7, 3.5, C.cs) + R(84, 122, 30, 6, 3, C.lg);
  b += card(436, 84, 120, 58) + circle(465, 113, 16, C.co) + R(458, 113, 14, 11, 3, C.w) + stroke('M461 113V110A4 4 0 0 1 469 110V113', C.w, 2.8) + R(490, 103, 48, 7, 3.5, C.cs) + R(490, 117, 32, 6, 3, C.lg);
  /* person on the right */
  b += standing({ x: 508, y: 414, s: 0.96, flip: true, shirt: C.mid, pants: C.sl, shoes: C.ink, hairStyle: 'swept', point: true, ra: [[44, -146], [68, -130]] });
  add('cloud-sync', 'Cloud sync and security with a person pointing at a phone', 'saas cloud sync security shield lock backup devices phone laptop privacy protection', b);
})();

/* ---------------------------------------------------------------- 4. sign-up onboarding on a phone */
(function () {
  let b = blob(260, 226, 262, 190, 5, C.pale);
  b += ellipse(240, 424, 120, 8, C.ind, { opacity: 0.12 });
  b += R(150, 24, 170, 394, 28, C.ink) + R(150, 24, 170, 394, 28, C.sl, { opacity: 0.0 }) + R(152, 26, 8, 390, 4, '#3b4560', { opacity: 0.0 });
  b += R(158, 32, 154, 378, 21, C.w) + R(214, 38, 42, 9, 4.5, C.ink);
  b += R(174, 66, 122, 8, 4, C.lg) + R(174, 66, 76, 8, 4, C.ind);
  b += circle(235, 122, 31, C.pale) + circle(235, 113, 11, C.ind) + path('M215 144Q215 128 235 128Q255 128 255 144Q246 152 235 152Q224 152 215 144Z', C.ind);
  b += circle(257, 144, 9, C.w) + circle(257, 144, 7, C.co) + stroke('M253 144H261M257 140V148', C.w, 2);
  b += R(191, 170, 88, 11, 5.5, C.ink) + R(205, 190, 60, 6, 3, C.cs);
  b += R(174, 212, 122, 36, 11, '#f8fafc', { stroke: C.cs, 'stroke-width': 1.6 }) + circle(192, 230, 6, C.lt) + R(206, 227, 56, 6, 3, C.cs);
  b += R(174, 258, 122, 36, 11, C.w, { stroke: C.ind, 'stroke-width': 2.2 }) + circle(192, 276, 6, C.lt) + [0, 1, 2, 3, 4].map(i => circle(208 + i * 11, 276, 3.2, C.ink)).join('');
  b += R(174, 316, 122, 42, 13, C.ind) + R(176, 317, 118, 14, 9, C.w, { opacity: 0.1 }) + check(235, 337, 1.6, C.w, 5);
  b += R(205, 374, 60, 5, 2.5, C.cs) + R(210, 398, 50, 5, 2.5, C.ink);
  /* cards */
  b += card(20, 104, 108, 56) + checkBadge(48, 132, 15, C.ind) + R(72, 121, 44, 7, 3.5, C.cs) + R(72, 134, 30, 6, 3, C.lg);
  b += card(346, 50, 108, 92) + ring(400, 88, 22, 9, 0.75, C.ind, C.pale) + circle(400, 88, 9, C.co) + R(374, 122, 52, 6, 3, C.cs);
  b += path('M352 220L344 238L374 220Z', C.co) + R(338, 168, 140, 54, 18, C.co) + R(338, 168, 140, 14, 9, C.w, { opacity: 0.14 }) + R(356, 186, 72, 8, 4, C.w) + R(356, 201, 44, 7, 3.5, C.w, { opacity: 0.7 });
  b += path(softStar(454, 195, 4, 10, 4, -90, 0.2), C.w);
  b += standing({ x: 530, y: 414, s: 0.96, flip: true, shirt: C.co, pants: C.ink, shoes: C.sl, hairStyle: 'long', skin: C.sk2, point: true, ra: [[44, -146], [68, -132]] });
  add('onboarding', 'Sign-up onboarding on a phone with a person pointing', 'saas onboarding signup register account phone mobile app welcome progress form profile', b);
})();

/* ---------------------------------------------------------------- 5. customer support chat */
(function () {
  let b = blob(300, 226, 280, 190, 9, C.pale);
  /* chat window */
  b += card(52, 34, 310, 376, 18) + R(52, 34, 310, 58, [18, 18, 0, 0], C.ind) + R(52, 34, 310, 14, [18, 18, 0, 0], C.w, { opacity: 0.1 });
  b += circle(86, 63, 17, C.pale) + circle(86, 58, 6, C.ind) + path('M75 73Q75 65 86 65Q97 65 97 73Q92 77 86 77Q80 77 75 73Z', C.ind) + circle(99, 75, 5, C.co) + R(112, 54, 74, 8, 4, C.w) + R(112, 68, 46, 6, 3, C.lt);
  b += circle(326, 63, 3.2, C.w) + circle(336, 63, 3.2, C.w) + circle(346, 63, 3.2, C.w);
  b += R(70, 108, 164, 44, [16, 16, 16, 4], C.bg) + R(84, 120, 110, 6, 3, C.cs) + R(84, 133, 70, 6, 3, C.cs);
  b += R(146, 164, 200, 36, [16, 16, 4, 16], C.ind) + R(162, 176, 140, 6, 3, C.w) + R(162, 187, 80, 5, 2.5, C.lt);
  b += R(70, 212, 124, 36, [16, 16, 16, 4], C.bg) + R(84, 224, 90, 6, 3, C.cs) + R(84, 235, 50, 5, 2.5, C.cs);
  b += R(186, 260, 160, 36, [16, 16, 4, 16], C.ind) + R(202, 272, 110, 6, 3, C.w) + R(202, 283, 60, 5, 2.5, C.lt);
  b += R(70, 308, 64, 32, [16, 16, 16, 4], C.bg) + circle(88, 324, 4, C.gr) + circle(102, 324, 4, C.gr, { opacity: 0.7 }) + circle(116, 324, 4, C.gr, { opacity: 0.4 });
  b += R(68, 354, 234, 40, 20, C.bg) + R(86, 370, 84, 7, 3.5, C.cs) + circle(326, 374, 21, C.co) + path('M318 365L337 374L318 383L322 374Z', C.w);
  /* rating card */
  b += card(386, 42, 184, 90, 14);
  for (let i = 0; i < 5; i++) b += path(softStar(414 + i * 30, 76, 5, 13, 6.2, -90, 0.2), C.co);
  b += R(404, 104, 78, 7, 3.5, C.cs) + R(490, 104, 46, 7, 3.5, C.lg);
  /* agent bust, clipped to a disc */
  const dcx = 470, dcy = 302, dr = 108;
  b += circle(dcx, dcy, dr, C.vp) + '<clipPath id="clipdisc"><circle cx="' + dcx + '" cy="' + dcy + '" r="' + dr + '"/></clipPath>';
  let a = '';
  a += path('M440 262Q432 304 444 330L498 330Q510 304 500 262Z', C.ink);
  a += R(464, 296, 12, 24, 5, shade(C.sk, -10));
  a += path('M392 420Q392 346 424 330Q445 322 470 330Q495 322 516 330Q548 346 548 420Z', C.ind);
  a += path('M492 326Q520 334 538 352Q548 372 548 420L520 420Q520 366 492 326Z', shade(C.ind, -8));
  a += path('M448 326Q470 346 492 326L486 322Q470 334 454 322Z', C.w);
  a += path('M452 322Q470 346 488 322L484 318Q470 332 456 318Z', C.sk);
  a += circle(470 - 27, 268, 4, shade(C.sk, -10)) + circle(470 + 27, 268, 4, shade(C.sk, -10));
  a += ellipse(470, 264, 27, 32, C.sk);
  a += path('M442 270Q436 232 470 231Q504 232 498 270Q496 250 482 246Q462 250 442 270Z', C.ink);
  a += ellipse(470, 238, 22, 7, C.ink, { transform: 'rotate(-8 470 238)' });
  a += stroke('M441 266Q438 226 470 224Q502 226 499 266', C.sl, 5);
  a += R(434, 258, 11, 26, 5, C.co) + R(495, 258, 11, 26, 5, C.co2);
  a += stroke('M500 282Q500 304 484 306', C.sl, 3.4) + circle(482, 306, 5, C.co);
  a += path('M456 282Q470 292 484 282', 'none', { stroke: C.sk2, 'stroke-width': 2.6, 'stroke-linecap': 'round' });
  b += g(a, { 'clip-path': 'url(#clipdisc)' });
  add('support-chat', 'Customer support chat with a headset agent', 'saas customer support chat help desk agent headset rating stars live chat service messages', b);
})();

module.exports = { pack: { id: 'gfx-saas-sonnet', title: 'SaaS samples (Sonnet)', group: 'design', tags: 'saas' }, items };
