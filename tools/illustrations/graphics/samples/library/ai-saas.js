'use strict';
/* SaaS and AI: 20 flat product illustrations, no people. Palette: indigo family plus coral, light from the top left. */
const K = require('../../kit');
const { f, pt, svg, path, rect, circle, ellipse, line, g, stroke, rrect, circ, softStar, roundPoly, smooth, polar, rad, rng } = K;

const I4 = '#4f46e5', D = '#3730a3', M = '#6366f1', L = '#a5b4fc', P = '#e0e7ff', VP = '#eef2ff';
const C = '#ff7a59', DC = '#f0583a', INK = '#1e2433', SL = '#2b3346', GR = '#94a3b8', LG = '#e2e8f0', PN = '#f1f5f9', CG = '#cbd5e1', W = '#ffffff';

const items = [];
function add(slug, title, tags, body) {
  items.push({ id: 'gx-lib-' + slug, title, tags, svg: svg(0, 0, body, '0 0 400 400') });
}
const lin = (id, stops, x1, y1, x2, y2) => '<linearGradient id="' + id + '" x1="' + f(x1 || 0) + '" y1="' + f(y1 || 0) + '" x2="' + f(x2 == null ? 1 : x2) + '" y2="' + f(y2 || 0) + '">' +
  stops.map(s => '<stop offset="' + s[0] + '" stop-color="' + s[1] + '"/>').join('') + '</linearGradient>';
const defs = (s) => '<defs>' + s + '</defs>';
const url = (id) => 'url(#' + id + ')';
const bar = (x, y, w, h, fill, a) => path(rrect(x, y, w, h, h / 2), fill, a);
const rr = (x, y, w, h, r, fill, a) => path(rrect(x, y, w, h, r), fill, a);
/* soft drop shadow under a rounded card */
const shadow = (x, y, w, h, r, dy) => rr(x, y + (dy || 8), w, h, r, L, { opacity: 0.45 });
/* the pale backdrop blob */
const blob = (seed, cx, cy, r, col) => {
  const rd = rng(seed), p = [];
  for (let i = 0; i < 9; i++) p.push(polar(cx || 200, cy || 200, (r || 160) * (0.93 + rd() * 0.1), i * 40 + 10));
  return path(smooth(p, true), col || P);
};
const disc = (col) => circle(200, 200, 166, col || P);
/* four-point sparkle, k is the pinch (smaller = thinner) */
const sparkle = (cx, cy, R, k) => 'M' + pt(cx, cy - R) + 'Q' + pt(cx + k, cy - k) + ' ' + pt(cx + R, cy) + 'Q' + pt(cx + k, cy + k) + ' ' + pt(cx, cy + R) +
  'Q' + pt(cx - k, cy + k) + ' ' + pt(cx - R, cy) + 'Q' + pt(cx - k, cy - k) + ' ' + pt(cx, cy - R) + 'Z';
/* cloud made of three circles and a base, shifted by dx, dy */
const cloud = (fill, dx, dy) => circle(140 + dx, 215 + dy, 52, fill) + circle(205 + dx, 170 + dy, 68, fill) + circle(270 + dx, 208 + dy, 50, fill) + rr(100 + dx, 205 + dy, 210, 62, 31, fill);
const arrowHead = (x, y, ang, w, l) => {
  const c = Math.cos(rad(ang)), s = Math.sin(rad(ang));
  return roundPoly([[x - s * w, y + c * w], [x + c * l, y + s * l], [x + s * w, y - c * w]], 0.14);
};

/* 1. AI chip */
(function () {
  let b = disc();
  const ys = [144, 172, 200, 228, 256];
  ys.forEach(c => {
    b += rr(90, c - 7, 40, 14, 7, CG) + rr(270, c - 7, 40, 14, 7, GR);
    b += rr(c - 7, 90, 14, 40, 7, CG) + rr(c - 7, 270, 14, 40, 7, GR);
  });
  b += rr(120, 124, 160, 160, 30, D) + rr(120, 116, 160, 160, 30, I4);
  b += rr(128, 124, 144, 144, 24, M, { opacity: 0.55 });
  [172, 200, 228].forEach(c => {
    b += line(136, c, 154, c, L, 4) + circle(136, c, 5, W);
    b += line(246, c, 264, c, L, 4) + circle(264, c, 5, W);
    b += line(c, 132, c, 150, L, 4) + circle(c, 132, 5, W);
    b += line(c, 242, c, 260, L, 4) + circle(c, 260, 5, W);
  });
  b += rr(156, 156, 88, 88, 18, D) + rr(156, 152, 88, 88, 18, SL);
  b += path(sparkle(200, 196, 30, 7), W);
  b += circle(247, 237, 7, C);
  add('ai-chip', 'AI microchip with circuit pins', 'ai chip microchip processor cpu circuit hardware artificial intelligence tech', b);
})();

/* 2. neural network */
(function () {
  const L1 = [130, 200, 270].map(y => [85, y]), L2 = [95, 165, 235, 305].map(y => [200, y]), L3 = [130, 200, 270].map(y => [315, y]);
  let b = disc(), ln = '';
  L1.forEach(a => L2.forEach(c => { ln += line(a[0], a[1], c[0], c[1], L, 3.5); }));
  L2.forEach(a => L3.forEach(c => { ln += line(a[0], a[1], c[0], c[1], L, 3.5); }));
  b += g(ln);
  const node = (p, col, hi, r) => circle(p[0], p[1], r + 5, W) + circle(p[0], p[1], r, col) + circle(p[0] - r * 0.3, p[1] - r * 0.3, r * 0.35, hi, { opacity: 0.8 });
  L1.forEach(p => { b += node(p, I4, L, 24); });
  L2.forEach(p => { b += node(p, M, W, 24); });
  L3.forEach((p, i) => { b += node(p, i === 1 ? C : D, i === 1 ? W : L, 24); });
  add('neural-network', 'Neural network of connected nodes', 'neural network ai machine learning deep learning nodes layers brain data model', b);
})();

/* 3. AI sparkle */
(function () {
  let b = blob(7, 200, 205, 165);
  b += defs(lin('sp-a', [[0, M], [1, D]], 0, 0, 1, 1));
  b += path(sparkle(172, 222, 128, 14), url('sp-a'));
  b += path(sparkle(172, 222, 128, 14), W, { opacity: 0 });
  b += path('M172 94 Q186 208 172 222 Q158 208 172 94Z', L, { opacity: 0.0 });
  b += path(sparkle(172, 222, 56, 8), L, { opacity: 0.5 });
  b += path(sparkle(300, 112, 52, 8), C) + path(sparkle(300, 112, 22, 4), '#ffffff', { opacity: 0.4 });
  b += path(sparkle(312, 290, 36, 6), L);
  add('ai-sparkle', 'Large AI sparkle with two small sparkles', 'ai sparkle magic generate star shine artificial intelligence assistant new feature', b);
})();

/* 4. chat bubbles */
(function () {
  const bub = (x, y, w, h, r, flip) => {
    const b = y + h, t = flip ? [x + w - 36, x + w - 12, x + w - 76] : [x + 36, x + 12, x + 76];
    return rrect(x, y, w, h, r) + 'M' + pt(t[0], b - 4) + 'Q' + pt(t[0] + (flip ? 4 : -4), b + 16) + ' ' + pt(t[1], b + 30) + 'Q' + pt((t[1] + t[2]) / 2, b + 24) + ' ' + pt(t[2], b - 4) + 'Z';
  };
  let b = blob(3, 200, 200, 165);
  b += path(bub(48, 62, 228, 128, 30, false), D, { transform: 'translate(0 8)', opacity: 0.35 });
  b += path(bub(48, 62, 228, 128, 30, false), I4);
  b += bar(78, 94, 150, 14, W) + bar(78, 120, 112, 14, L) + bar(78, 146, 70, 14, L, { opacity: 0.6 });
  b += path(bub(124, 212, 228, 118, 30, true), L, { transform: 'translate(0 8)', opacity: 0.55 });
  b += path(bub(124, 212, 228, 118, 30, true), W);
  b += bar(154, 240, 130, 13, CG) + bar(154, 264, 90, 13, LG);
  b += circle(168, 306, 8, I4) + circle(194, 306, 8, M) + circle(220, 306, 8, L);
  b += circle(312, 82, 14, C);
  add('chat-bubbles', 'Two chat bubbles', 'chat bubbles message conversation support chatbot talk comment reply messaging', b);
})();

/* 5. cloud storage */
(function () {
  let b = disc();
  b += cloud(L, 0, 25) + cloud(W, 0, 16);
  b += circle(160, 160, 14, W, { opacity: 0 });
  b += defs(lin('cs-a', [[0, M], [1, D]], 0, 0, 1, 1));
  b += rr(184, 166, 32, 62, 10, url('cs-a'));
  b += path(roundPoly([[150, 218], [250, 218], [200, 272]], 0.14), url('cs-a'));
  b += rr(150, 288, 100, 12, 6, C);
  add('cloud-storage', 'Cloud with a download arrow', 'cloud storage download save backup file hosting saas upload online drive', b);
})();

/* 6. cloud sync */
(function () {
  let b = disc();
  b += cloud(M, 0, 25) + cloud(I4, 0, 16);
  b += path(smooth([polar(205, 202, 68, 205), polar(205, 202, 68, 235), polar(205, 202, 68, 262)], false), W, { opacity: 0 });
  const cx = 200, cy = 222, r = 44;
  const arc = (a0, a1) => { const p0 = polar(cx, cy, r, a0), p1 = polar(cx, cy, r, a1); return 'M' + pt(p0[0], p0[1]) + 'A' + r + ' ' + r + ' 0 0 1 ' + pt(p1[0], p1[1]); };
  b += stroke(arc(200, 318), W, 14) + stroke(arc(20, 138), W, 14);
  [[318, 'a'], [138, 'b']].forEach(a => { const p = polar(cx, cy, r, a[0]); b += path(arrowHead(p[0], p[1], a[0] + 90, 22, 26), W); });
  b += circle(318, 120, 12, C);
  add('cloud-sync', 'Cloud with two circular sync arrows', 'cloud sync refresh update backup synchronise reload cloud computing saas data transfer', b);
})();

/* 7. server rack */
(function () {
  let b = disc();
  b += ellipse(200, 356, 118, 12, D, { opacity: 0.18 });
  b += rr(70, 54, 260, 296, 22, GR) + rr(70, 48, 260, 296, 22, CG);
  b += rr(84, 62, 232, 272, 14, SL);
  [0, 1, 2].forEach(i => {
    const y = 74 + i * 86;
    b += rr(94, y + 4, 212, 74, 14, INK) + rr(94, y, 212, 74, 14, i === 1 ? D : '#3d4760');
    b += rr(102, y + 6, 196, 8, 4, W, { opacity: 0.12 });
    [0, 1, 2, 3].forEach(k => { b += rr(106 + k * 30, y + 24, 24, 38, 7, INK) + bar(110 + k * 30, y + 32, 16, 6, GR) + circle(118 + k * 30, y + 52, 3.5, k === 1 && i === 1 ? C : L); });
    b += circle(274, y + 34, 9, i === 2 ? C : W) + circle(274, y + 34, 15, i === 2 ? C : L, { opacity: 0.3 });
    b += bar(238, y + 54, 56, 8, GR);
  });
  add('server-rack', 'Server rack with three units', 'server rack hosting data center hardware network storage devops backend infrastructure', b);
})();

/* 8. database */
(function () {
  let b = disc();
  const cx = 200, rx = 108, ry = 34, h = 64;
  b += defs(lin('db-s', [[0, M], [0.45, I4], [1, D]]));
  const cyl = (top, col) => path('M' + pt(cx - rx, top) + 'V' + f(top + h) + 'A' + rx + ' ' + ry + ' 0 0 0 ' + pt(cx + rx, top + h) + 'V' + f(top) + 'Z', url('db-s')) +
    ellipse(cx, top, rx, ry, col || L) + ellipse(cx, top, rx - 22, ry - 9, W, { opacity: 0.35 });
  [270, 192, 114].forEach((t, i) => {
    b += cyl(t, i === 2 ? P : L);
    b += circle(cx - 60, t + h - 12 + 8, 7, W, { opacity: 0.9 }) + circle(cx - 36, t + h - 4, 7, i === 1 ? C : L);
    b += bar(cx + 8, t + h - 6, 60, 9, W, { opacity: 0.7 });
  });
  add('database', 'Stack of three database cylinders', 'database stack data storage sql server records db backend cylinder tables', b);
})();

/* 9. api code window */
(function () {
  let b = blob(11, 200, 205, 168);
  b += rr(50, 92, 304, 238, 22, L, { opacity: 0.55 });
  b += rr(50, 82, 300, 236, 22, INK);
  b += path(rrect(50, 82, 300, 46, [22, 22, 0, 0]), SL);
  b += circle(80, 105, 7, C) + circle(102, 105, 7, L) + circle(124, 105, 7, CG);
  b += bar(210, 99, 100, 12, '#3d4760');
  const row = (y, x, w, col, w2, col2, x2) => bar(x, y, w, 12, col) + (w2 ? bar(x2, y, w2, 12, col2) : '');
  b += row(150, 82, 40, C, 90, L, 130);
  b += row(176, 106, 76, M, 56, P, 190);
  b += row(202, 106, 52, L, 102, W, 164);
  b += row(228, 106, 94, CG, 40, C, 208);
  b += stroke('M92 254 L74 267 L92 280', L, 7) + stroke('M130 254 L148 267 L130 280', L, 7) + stroke('M118 252 L104 282', C, 7);
  b += bar(168, 261, 92, 12, GR);
  [150, 176, 202, 228].forEach(y => { b += bar(64, y, 10, 12, '#3d4760'); });
  add('api-code-window', 'Code editor window with bracket lines', 'code editor window api developer programming software ide terminal brackets dev coding', b);
})();

/* 10. analytics dashboard */
(function () {
  let b = disc();
  b += rr(185, 292, 30, 36, 6, GR) + rr(136, 322, 128, 18, 9, CG) + rr(136, 322, 128, 6, 3, W, { opacity: 0.4 });
  b += rr(52, 70, 296, 232, 24, SL);
  b += rr(52, 70, 296, 12, 6, W, { opacity: 0.12 });
  b += rr(66, 84, 268, 204, 14, W);
  b += bar(84, 98, 70, 10, CG) + circle(300, 103, 6, C) + circle(318, 103, 6, L);
  const hs = [36, 56, 46, 78, 64, 96], cols = [L, M, L, M, L, I4];
  hs.forEach((hh, i) => { b += rr(92 + i * 38, 268 - hh, 26, hh, 7, cols[i]); });
  const pts = hs.map((hh, i) => [105 + i * 38, 268 - hh - 22 - (i % 2) * 6]);
  b += stroke(smooth(pts, false), C, 6);
  pts.forEach((p, i) => { if (i === 5) b += circle(p[0], p[1], 10, W) + circle(p[0], p[1], 6.5, C); });
  b += line(84, 272, 316, 272, LG, 3);
  add('analytics-dashboard', 'Monitor with a bar chart and trend line', 'analytics dashboard monitor chart graph bar line growth report metrics data kpi statistics', b);
})();

/* 11. kanban board */
(function () {
  let b = disc();
  b += shadow(48, 70, 304, 262, 26, 9);
  b += rr(48, 70, 304, 262, 26, W);
  b += path(rrect(48, 70, 304, 42, [26, 26, 0, 0]), I4);
  b += circle(76, 91, 6, W) + circle(96, 91, 6, L) + circle(116, 91, 6, C) + bar(250, 85, 76, 12, L);
  const xs = [62, 156, 250], hc = [I4, C, M];
  xs.forEach((x, i) => {
    b += rr(x, 124, 88, 194, 14, PN) + bar(x + 10, 136, 44, 9, hc[i]);
  });
  const card = (x, y, h, col, hl) => {
    let s = rr(x + 8, y + 3, 72, h, 10, CG, { opacity: 0.8 }) + rr(x + 8, y, 72, h, 10, hl ? C : W);
    s += bar(x + 18, y + 12, 32, 8, hl ? W : col) + bar(x + 18, y + 27, 50, 7, hl ? P : CG);
    if (h > 44) s += bar(x + 18, y + 40, 36, 7, hl ? P : LG);
    return s;
  };
  b += card(xs[0], 158, 44, I4) + card(xs[0], 210, 44, L) + card(xs[0], 262, 44, M);
  b += g(card(xs[1], 160, 54, C, true), { transform: 'rotate(4 200 187)' }) + card(xs[1], 228, 44, L);
  b += card(xs[2], 158, 54, M) + card(xs[2], 224, 44, I4);
  add('kanban-board', 'Kanban board with three columns', 'kanban board tasks project management columns cards agile to do sprint workflow scrum', b);
})();

/* 12. calendar */
(function () {
  let b = disc();
  b += shadow(72, 82, 256, 256, 28, 10);
  b += rr(72, 82, 256, 256, 28, W);
  b += path(rrect(72, 82, 256, 70, [28, 28, 0, 0]), I4);
  b += bar(104, 108, 90, 14, W, { opacity: 0.9 }) + bar(104, 129, 56, 10, L);
  b += circle(296, 117, 12, C);
  [128, 272].forEach(x => { b += rr(x - 8, 62, 16, 44, 8, SL) + rr(x - 4, 66, 5, 30, 2.5, W, { opacity: 0.2 }); });
  for (let j = 0; j < 4; j++) for (let i = 0; i < 5; i++) {
    const x = 112 + i * 44, y = 188 + j * 38;
    if (i === 2 && j === 1) b += rr(x - 19, y - 17, 38, 34, 11, C) + circle(x, y, 7, W);
    else b += circle(x, y, 8, i === 4 && j === 3 ? LG : CG);
  }
  add('calendar-schedule', 'Calendar page with one highlighted day', 'calendar schedule date planner event booking appointment month agenda deadline', b);
})();

/* 13. notification bell */
(function () {
  let b = disc();
  b += defs(lin('bl-a', [[0, L], [0.5, M], [1, I4]], 0, 0, 1, 1));
  b += circle(200, 78, 16, D);
  b += path('M200 92C142 92 122 142 122 200C122 246 106 262 92 274L308 274C294 262 278 246 278 200C278 142 258 92 200 92Z', url('bl-a'));
  b += path('M200 92C142 92 122 142 122 200C122 246 106 262 92 274L110 274C124 258 140 236 140 200C140 140 160 106 200 92Z', W, { opacity: 0.0 });
  b += stroke('M146 170C150 134 170 112 196 106', W, 8, { opacity: 0.45 });
  b += rr(84, 262, 232, 30, 15, D);
  b += rr(84, 262, 232, 12, 6, M, { opacity: 0.6 });
  b += path('M168 298H232A32 32 0 0 1 168 298Z', I4) + path('M168 298H232A32 32 0 0 1 168 298Z', D, { opacity: 0.3 });
  b += circle(290, 112, 44, W) + circle(290, 112, 34, C) + circle(280, 102, 9, W, { opacity: 0.5 });
  add('notification-bell', 'Notification bell with a coral badge', 'notification bell alert reminder notify badge ring message alarm unread update', b);
})();

/* 14. shield check */
(function () {
  const sh = 'M200 56C242 84 288 96 328 98C328 210 296 296 200 346C104 296 72 210 72 98C112 96 158 84 200 56Z';
  let b = disc();
  b += defs(lin('sh-a', [[0, M], [1, D]], 0, 0, 1, 1) + '<clipPath id="sh-clip"><path d="' + sh + '"/></clipPath>');
  b += path(sh, D, { transform: 'translate(0 8)', opacity: 0.35 });
  b += path(sh, L);
  b += g(path(sh, url('sh-a')), { transform: 'translate(200 204) scale(0.86) translate(-200 -204)' });
  b += g(rect(200, 40, 140, 320, D, { opacity: 0.35 }), { 'clip-path': url('sh-clip') });
  b += stroke('M142 200L184 242L262 158', W, 26);
  add('shield-check', 'Shield with a check mark', 'shield check security protect safe verified secure trust privacy protection approved', b);
})();

/* 15. padlock */
(function () {
  let b = disc();
  b += defs(lin('pl-a', [[0, M], [1, D]], 0, 0, 1, 1));
  b += stroke('M138 190V138A62 62 0 0 1 262 138V190', GR, 30);
  b += stroke('M138 190V138A62 62 0 0 1 262 138V190', CG, 18, { transform: 'translate(-3 -3)' });
  b += rr(92, 180, 216, 164, 36, D, { transform: 'translate(0 7)' });
  b += rr(92, 172, 216, 164, 36, url('pl-a'));
  b += rr(104, 182, 192, 40, 20, W, { opacity: 0.14 });
  b += circle(200, 240, 26, INK) + path('M188 246L212 246L218 292Q200 298 182 292Z', INK);
  b += circle(200, 240, 12, SL);
  b += circle(280, 316, 7, C);
  add('padlock-secure', 'Padlock with a keyhole', 'padlock lock secure security private password protected locked access safe encryption', b);
})();

/* 16. workflow nodes */
(function () {
  let b = disc();
  const node = (x, y, hi, ic) => {
    let s = shadow(x, y, 100, 74, 18, 7) + rr(x, y, 100, 74, 18, hi ? I4 : W);
    s += circle(x + 28, y + 37, 17, hi ? W : ic) + circle(x + 28, y + 37, 7, hi ? I4 : W);
    s += bar(x + 54, y + 27, 34, 10, hi ? L : CG) + bar(x + 54, y + 45, 24, 10, hi ? M : LG);
    return s;
  };
  b += stroke('M184 133H266V150', M, 7);
  b += stroke('M266 237V267H206', M, 7);
  b += path(arrowHead(266, 141, 90, 15, 22), M) + path(arrowHead(206, 267, 180, 15, 22), M);
  b += node(84, 96, false, M) + node(216, 163, true, C) + node(84, 230, false, I4);
  b += circle(184, 133, 8, C) + circle(266, 237, 8, W) + circle(266, 237, 4, M);
  add('workflow-nodes', 'Three connected workflow boxes', 'workflow automation flow process steps pipeline nodes arrows diagram connect sequence', b);
})();

/* 17. settings gear */
(function () {
  const pts = [];
  for (let i = 0; i < 8; i++) { const a = i * 45 - 90; [[-14, 100], [-8, 136], [8, 136], [14, 100]].forEach(t => pts.push(polar(200, 200, t[1], a + t[0]))); }
  const gear = roundPoly(pts, 0.2);
  let b = disc();
  b += defs(lin('ge-a', [[0, M], [1, D]], 0, 0, 1, 1));
  b += path(gear, D, { transform: 'translate(0 8)', opacity: 0.3 });
  b += path(gear, url('ge-a'));
  b += circle(200, 200, 84, M, { opacity: 0.6 }) + circle(200, 200, 84, W, { opacity: 0.0 });
  b += circle(200, 205, 46, D) + circle(200, 200, 46, L) + circle(200, 200, 32, P);
  b += stroke('M118 150A90 90 0 0 1 160 118', W, 8, { opacity: 0.5 });
  b += circle(318, 308, 10, C);
  add('settings-gear', 'Settings gear with a centre hole', 'settings gear cog configuration options preferences setup admin control mechanism', b);
})();

/* 18. pricing cards */
(function () {
  let b = disc();
  const card = (x, y, w, h, hi, rows, hdr, btn) => {
    let s = shadow(x, y, w, h, 18, 8) + rr(x, y, w, h, 18, hi ? I4 : W);
    s += path(rrect(x, y, w, 42, [18, 18, 0, 0]), hdr);
    s += bar(x + 20, y + 15, w - 40, 12, hi ? W : P, { opacity: hi ? 0.9 : 1 });
    s += bar(x + 16, y + 58, w - 32, 20, hi ? W : INK) + bar(x + 28, y + 88, w - 56, 8, hi ? L : CG);
    for (let i = 0; i < rows; i++) { const yy = y + 112 + i * 25; s += circle(x + 21, yy + 5, 5.5, hi ? C : L) + bar(x + 34, yy, w - 52 - (i % 2) * 10, 10, hi ? M : LG); }
    s += bar(x + 14, y + h - 40, w - 28, 26, btn);
    return s;
  };
  b += card(45, 112, 98, 218, false, 3, M, I4);
  b += card(257, 112, 98, 218, false, 3, L, I4);
  b += card(151, 84, 98, 258, true, 4, D, C);
  b += circle(200, 84, 20, C) + circle(200, 84, 20, W, { opacity: 0.0 }) + path(softStar(200, 84, 4, 13, 5, -90, 0.2), W);
  add('pricing-cards', 'Three pricing plan cards', 'pricing plans cards subscription tiers packages cost compare saas premium plan', b);
})();

/* 19. rocket launch */
(function () {
  const body = 'M200 48C252 88 266 160 260 232L140 232C134 160 148 88 200 48Z';
  let b = disc();
  b += defs('<clipPath id="rk-clip"><path d="' + body + '"/></clipPath>');
  b += circle(124, 340, 24, W) + circle(150, 350, 20, W) + circle(276, 340, 24, W) + circle(250, 350, 20, W);
  b += path('M168 246C162 296 184 330 200 342C216 330 238 296 232 246Z', C);
  b += path('M184 246C182 280 192 302 200 310C208 302 218 280 216 246Z', W);
  b += path('M142 190L100 252L100 288L148 250Z', DC) + path('M258 190L300 252L300 288L252 250Z', C);
  b += path(body, W);
  b += g(rect(200, 30, 90, 220, CG, { opacity: 0.8 }), { 'clip-path': url('rk-clip') });
  b += g(rect(100, 30, 200, 90, I4), { 'clip-path': url('rk-clip') });
  b += g(rect(200, 30, 100, 90, D), { 'clip-path': url('rk-clip') });
  b += circle(200, 168, 34, D) + circle(200, 168, 27, M) + circle(200, 168, 19, L) + circle(192, 160, 6, W, { opacity: 0.8 });
  b += rr(166, 228, 68, 20, 8, SL);
  b += rr(104, 352, 192, 20, 10, GR) + rr(104, 352, 192, 8, 4, CG);
  add('rocket-launch', 'Rocket launching from a pad', 'rocket launch startup boost growth fast release ship space go live speed success', b);
})();

/* 20. integration puzzle */
(function () {
  const R = 14, KN = 21, NK = 14;
  /* a piece: x, y, w, h and, for each side clockwise from the top, a list of [type, fraction] (1 knob, -1 socket) */
  function piece(x, y, w, h, sides) {
    const cs = [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
    let d = '';
    for (let s = 0; s < 4; s++) {
      const p0 = cs[s], p1 = cs[(s + 1) % 4], L2 = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
      const ux = (p1[0] - p0[0]) / L2, uy = (p1[1] - p0[1]) / L2;
      const at = (t) => [p0[0] + ux * t, p0[1] + uy * t];
      const s0 = at(R);
      d += (s ? 'L' : 'M') + pt(s0[0], s0[1]);
      (sides[s] || []).forEach(k => {
        const m = L2 * k[1], sg = k[0] > 0 ? 1 : -1;
        const q = (t, h) => { const a = at(t); return pt(a[0] + uy * h * sg, a[1] - ux * h * sg); };
        const a = at(m - 16);
        d += 'L' + pt(a[0], a[1]) + 'C' + q(m - 14, 10) + ' ' + q(m - 25, 12) + ' ' + q(m - 25, 25) +
          'C' + q(m - 25, 40) + ' ' + q(m + 25, 40) + ' ' + q(m + 25, 25) +
          'C' + q(m + 25, 12) + ' ' + q(m + 14, 10) + ' ' + q(m + 16, 0);
      });
      const e = at(L2 - R), nx = cs[(s + 1) % 4], n0 = [nx[0] + ((cs[(s + 2) % 4][0] - nx[0]) / Math.hypot(cs[(s + 2) % 4][0] - nx[0], cs[(s + 2) % 4][1] - nx[1])) * R, nx[1] + ((cs[(s + 2) % 4][1] - nx[1]) / Math.hypot(cs[(s + 2) % 4][0] - nx[0], cs[(s + 2) % 4][1] - nx[1])) * R];
      d += 'L' + pt(e[0], e[1]) + 'Q' + pt(nx[0], nx[1]) + ' ' + pt(n0[0], n0[1]);
    }
    return d + 'Z';
  }
  let b = disc();
  const pa = piece(62, 66, 130, 130, [null, [[1, 0.5]], [[1, 0.5]], null]);
  const pb = piece(192, 66, 130, 130, [null, null, [[1, 0.5]], [[-1, 0.5]]]);
  const pc = piece(62, 196, 260, 128, [[[-1, 0.25], [-1, 0.75]], null, null, null]);
  const hal = { stroke: W, 'stroke-width': 7, 'stroke-linejoin': 'round' };
  const sh2 = (p) => path(p, D, { transform: 'translate(0 8)', opacity: 0.3 });
  b += sh2(pc) + path(pc, C, hal) + sh2(pb) + path(pb, L, hal) + sh2(pa) + path(pa, I4, hal);
  b += rr(88, 92, 54, 12, 6, W, { opacity: 0.4 }) + rr(220, 92, 54, 12, 6, W, { opacity: 0.6 });
  b += rr(90, 292, 150, 12, 6, W, { opacity: 0.5 });
  b += circle(332, 92, 11, M);
  add('integration-puzzle', 'Three puzzle pieces fitting together', 'puzzle pieces integration plugin extension connect app marketplace add on api partner', b);
})();

module.exports = { pack: { id: 'gfx-lib-ai-saas', title: 'SaaS and AI', group: 'design', tags: 'saas ai software' }, items };
