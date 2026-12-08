'use strict';
/* SaaS landing-page style samples: a style trial, not shipped (this folder is outside sets/, so the build never reads it).
   Flat vector: one brand hue in tonal shades (indigo), one accent (coral), neutrals (slate and white). Light from the top left,
   no outlines, no text. Each drawing sits in a 600 x 440 viewBox. People are drawn with smooth tapered shapes: swept hair,
   a slim neck, sleeves to the elbow with skin forearms, hands with a raised finger, tapered trousers and shoes. */
const K = require('../kit');
const { f, svg, path, circle, line, stroke, rrect, smooth, rot, rng, softStar, shade, g, ellipse } = K;

const C = {
  b: '#4f46e5', bd: '#3730a3', bm: '#6366f1', bl: '#a5b4fc', bp: '#e0e7ff', bx: '#eef2ff',
  a: '#ff7a59', ad: '#f0583a',
  ink: '#1e2433', sl: '#2b3346', gr: '#94a3b8', lg: '#e2e8f0', bg: '#f1f5f9', cs: '#cbd5e1', wh: '#ffffff',
  sk: '#f6c3a0', sk2: '#b97a58'
};

/* shape helpers: each returns an SVG fragment */
const RR = (x, y, w, h, r, fill, a) => path(rrect(x, y, w, h, r), fill, a);
const CI = (x, y, r, fill, a) => circle(x, y, r, fill, a);
const LN = (x1, y1, x2, y2, c, w, a) => line(x1, y1, x2, y2, c, w, a);
const SK = (d, c, w, a) => stroke(d, c, w, a);
/* a soft drop shadow for a floating card */
const SH = (x, y, w, h, r) => RR(x + 4, y + 12, w, h, r, C.ink, { opacity: 0.08 });
/* a closed smooth shape through points, filled */
const BLOB = (pts, fill, a) => path(smooth(pts, true), fill, a);

/* a soft organic blob behind the subject (a pale brand tint) */
function blob(cx, cy, rx, ry, seed) {
  const r = rng(seed), n = 9, pts = [];
  for (let i = 0; i < n; i++) {
    const a = i * 2 * Math.PI / n, k = 1 + (r() - 0.5) * 0.12;
    pts.push([cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k]);
  }
  return path(smooth(pts, true), C.bp);
}

/* a tapered limb along the centreline p[] with half-widths w[]; rounded ends. Returns a path (fill it). */
function limbD(p, w) {
  const n = p.length, L = [], R = [];
  for (let i = 0; i < n; i++) {
    const a = p[Math.max(0, i - 1)], b = p[Math.min(n - 1, i + 1)];
    const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len * w[i], ny = dx / len * w[i];
    L.push([p[i][0] + nx, p[i][1] + ny]);
    R.push([p[i][0] - nx, p[i][1] - ny]);
  }
  const d0 = [p[0][0] - p[1][0], p[0][1] - p[1][1]], l0 = Math.hypot(d0[0], d0[1]) || 1;
  const e = n - 1, d1 = [p[e][0] - p[e - 1][0], p[e][1] - p[e - 1][1]], l1 = Math.hypot(d1[0], d1[1]) || 1;
  const cap0 = [p[0][0] + d0[0] / l0 * w[0], p[0][1] + d0[1] / l0 * w[0]];
  const capN = [p[e][0] + d1[0] / l1 * w[e], p[e][1] + d1[1] / l1 * w[e]];
  return smooth([cap0].concat(L, [capN], R.reverse()), true);
}
const limb = (p, w, fill, a) => path(limbD(p, w), fill, a);
const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

/* the head outline and the swept hair, relative to the head centre (0, 0) */
const FACE = [[0, -27], [17, -23], [23, -8], [22, 8], [14, 22], [0, 28], [-14, 22], [-22, 8], [-23, -8], [-17, -23]];
const HAIR = [[22, -10], [12, -16], [0, -18], [-10, -15], [-18, -8], [-21, 2],
  [-25, 2], [-26, -10], [-18, -25], [-2, -32], [14, -30], [25, -18], [27, -4]];
const at = (pts, cx, cy) => pts.map(p => [cx + p[0], cy + p[1]]);
/* a head at (cx, cy): skin, then swept hair over the top */
function head(cx, cy, skin, hair) {
  return BLOB(at(FACE, cx, cy), skin) + BLOB(at(HAIR, cx, cy), hair);
}

/* a standing figure with feet on (x, fy). o: shirt, pants, skin, hair ('short' | 'bun' | 'long'),
   point: [x, y] to raise the right arm towards a target (with a raised finger). */
function person(x, fy, o) {
  const skin = o.skin || C.sk, pants = o.pants || C.ink, dark = shade(o.shirt, -10);
  const hipY = fy - 92, shY = fy - 150, hy = fy - 186;
  let s = '';
  if (o.hair === 'long') s += BLOB(at([[-27, -6], [-31, 14], [-27, 36], [0, 42], [27, 36], [31, 14], [27, -6], [0, -22]], x, hy), C.ink);
  /* legs: tapered, with a shoe each */
  const leg = (sx) => limbD([[x + sx * 13, hipY + 6], [x + sx * 15, fy - 52], [x + sx * 14, fy - 16]], [14, 11, 9]);
  s += path(leg(-1), pants) + path(leg(1), pants);
  s += BLOB([[x - 27, fy - 3], [x - 18, fy - 12], [x - 4, fy - 10], [x - 3, fy - 2], [x - 14, fy]], C.ink);
  s += BLOB([[x + 27, fy - 3], [x + 18, fy - 12], [x + 4, fy - 10], [x + 3, fy - 2], [x + 14, fy]], C.ink);
  /* neck, then the torso (shoulders, narrow waist, hips) with a shaded right half */
  s += RR(x - 9, hy + 18, 18, 22, 7, skin);
  s += BLOB([[x - 30, shY + 10], [x - 17, shY - 3], [x, shY - 4], [x + 17, shY - 3], [x + 30, shY + 10], [x + 31, shY + 38],
    [x + 27, hipY + 4], [x + 30, hipY + 14], [x + 26, hipY + 20], [x - 26, hipY + 20], [x - 30, hipY + 14], [x - 27, hipY + 4], [x - 31, shY + 38]], o.shirt);
  s += BLOB([[x + 3, shY - 4], [x + 17, shY - 3], [x + 30, shY + 10], [x + 31, shY + 38], [x + 27, hipY + 4], [x + 30, hipY + 14],
    [x + 26, hipY + 20], [x + 3, hipY + 20]], dark);
  /* head and hair */
  if (o.hair === 'bun') s += CI(x - 7, hy - 31, 9, C.ink);
  s += head(x, hy, skin, C.ink);
  /* arms: sleeves to the elbow, then skin forearms and hands */
  const arm = (S, E, W, sleeveOn) => {
    const Q = lerp(S, E, 0.55);
    return limb([S, Q], [11, 10], o.shirt) + limb([Q, E, W], [9, 8, 6.5], skin);
  };
  /* the pointing arm is the shoulder on the target's side, so it never crosses the torso */
  const side = o.point && o.point[0] < x ? -1 : 1;
  const hang = (sd) => {
    const S = [x + sd * 28, shY + 12], E = [x + sd * 37, shY + 44], W = [x + sd * 41, hipY + 8];
    return arm(S, E, W) + CI(W[0], W[1] + 4, 7.5, skin);
  };
  if (o.point) {
    const S = [x + side * 28, shY + 12], W = o.point, E = [(S[0] + W[0]) / 2 + side * -4, (S[1] + W[1]) / 2 + 16];
    s += arm(S, E, W);
    const d = [W[0] - E[0], W[1] - E[1]], l = Math.hypot(d[0], d[1]) || 1;
    s += limb([W, [W[0] + d[0] / l * 11, W[1] + d[1] / l * 11]], [3.6, 2.6], skin) + CI(W[0], W[1], 7.5, skin);
    s += hang(-side);
  } else {
    s += hang(-1) + hang(1);
  }
  return s;
}

/* a bust (head and shoulders, cut off at the bottom edge yb) for the support agent */
function bust(cx, cy, yb, o) {
  let s = RR(cx - 10, cy + 20, 20, 40, 8, o.skin);
  /* shoulders with rounded tops and a flat base on the edge yb */
  s += path(`M${cx - 56} ${yb}V${cy + 92}C${cx - 56} ${cy + 66} ${cx - 40} ${cy + 48} ${cx - 14} ${cy + 44}H${cx + 14}C${cx + 40} ${cy + 48} ${cx + 56} ${cy + 66} ${cx + 56} ${cy + 92}V${yb}Z`, o.shirt);
  s += path(`M${cx + 2} ${cy + 44}H${cx + 14}C${cx + 40} ${cy + 48} ${cx + 56} ${cy + 66} ${cx + 56} ${cy + 92}V${yb}H${cx + 2}Z`, shade(o.shirt, -10));
  s += head(cx, cy, o.skin, C.ink);
  return s;
}

/* a sleeve-to-elbow arm with a skin forearm and hand, from shoulder S through elbow E to wrist W */
function armOf(S, E, W, shirt, skin) {
  const Q = lerp(S, E, 0.55);
  return limb([S, Q], [11, 10], shirt) + limb([Q, E, W], [9, 8, 6.5], skin) + CI(W[0], W[1], 7.5, skin);
}

/* a seated figure, cross-legged on the ground at (cx, gy), with a laptop on the lap. The right hand rests on the laptop and the
   left arm is raised with one finger up. */
function sitter(cx, gy, o) {
  const skin = o.skin || C.sk, shirt = o.shirt, dark = shade(shirt, -10), hy = gy - 138;
  let s = BLOB([[cx - 64, gy - 14], [cx - 42, gy - 42], [cx, gy - 34], [cx + 42, gy - 42], [cx + 66, gy - 16], [cx + 58, gy - 2], [cx, gy - 4], [cx - 58, gy - 2]], o.pants);
  s += ellipse(cx - 60, gy - 6, 13, 6.5, C.ink) + ellipse(cx + 60, gy - 6, 13, 6.5, C.ink);
  s += RR(cx - 9, hy + 18, 18, 24, 7, skin);
  s += BLOB([[cx - 30, gy - 92], [cx - 16, gy - 101], [cx, gy - 103], [cx + 16, gy - 101], [cx + 30, gy - 92], [cx + 31, gy - 62],
    [cx + 28, gy - 36], [cx - 28, gy - 36], [cx - 31, gy - 62]], shirt);
  s += BLOB([[cx + 3, gy - 103], [cx + 16, gy - 101], [cx + 30, gy - 92], [cx + 31, gy - 62], [cx + 28, gy - 36], [cx + 3, gy - 36]], dark);
  s += head(cx, hy, skin, C.ink);
  s += RR(cx - 34, gy - 72, 68, 42, 5, C.sl) + RR(cx - 40, gy - 32, 80, 6, 3, C.cs) + CI(cx, gy - 52, 2.5, C.bl);
  /* right arm: hand resting on the laptop's edge */
  s += armOf([cx + 28, gy - 94], [cx + 46, gy - 68], [cx + 34, gy - 50], shirt, skin);
  /* left arm: raised, one finger pointing up */
  const S = [cx - 28, gy - 94], E = [cx - 50, gy - 72], W = [cx - 62, gy - 120];
  s += armOf(S, E, W, shirt, skin);
  const d = [W[0] - E[0], W[1] - E[1]], l = Math.hypot(d[0], d[1]) || 1;
  s += limb([W, [W[0] + d[0] / l * 11, W[1] + d[1] / l * 11]], [3.6, 2.6], skin);
  return s;
}

/* 1. Analytics dashboard: a laptop with floating chart cards */
function dashboard() {
  let s = blob(300, 226, 262, 192, 3);
  /* laptop: lid, screen, sidebar */
  s += RR(122, 112, 326, 212, 16, C.sl);
  s += RR(134, 124, 302, 190, 8, C.bg);
  s += RR(134, 124, 46, 190, [8, 0, 0, 8], C.bx);
  for (let i = 0; i < 4; i++) s += RR(147, 140 + i * 26, 22, 16, 5, i === 0 ? C.b : C.bl);
  s += RR(194, 136, 72, 7, 3.5, C.lg) + CI(418, 140, 8, C.bl);
  /* KPI tiles */
  [[194, C.b], [272, C.bm], [350, C.a]].forEach(([x, c]) => {
    s += RR(x, 154, 70, 44, 7, C.wh) + RR(x + 8, 163, 30, 5, 2.5, C.lg) + RR(x + 8, 176, 44, 9, 4.5, c);
  });
  /* bar chart card */
  s += RR(194, 208, 152, 96, 8, C.wh) + RR(204, 218, 46, 5, 2.5, C.lg);
  const hs = [28, 44, 30, 58, 40, 68], cols = [C.bl, C.bl, C.bl, C.b, C.bl, C.a];
  hs.forEach((h, i) => { s += RR(206 + i * 22, 292 - h, 13, h, [3, 3, 0, 0], cols[i]); });
  s += RR(204, 292, 132, 2, 1, C.lg);
  /* donut card */
  s += RR(354, 208, 66, 96, 8, C.wh);
  s += circle(387, 244, 16, 'none', { stroke: C.lg, 'stroke-width': 7 });
  s += circle(387, 244, 16, 'none', { stroke: C.b, 'stroke-width': 7, 'stroke-dasharray': '70 100', transform: rot(-90, 387, 244) });
  s += RR(364, 270, 46, 5, 2.5, C.lg) + RR(364, 280, 30, 5, 2.5, C.bl);
  /* base and ground shadow */
  s += RR(98, 322, 404, 14, 7, C.cs) + RR(262, 322, 76, 5, [0, 0, 3, 3], C.gr);
  s += svg_ellipse(300, 346, 232, 9, C.ink, 0.1);
  /* floating cards, top left one kept clear of the sidebar */
  s += SH(28, 30, 158, 104, 14) + RR(28, 30, 158, 104, 14, C.wh);
  s += RR(44, 46, 56, 6, 3, C.lg) + RR(44, 60, 76, 14, 5, C.sl);
  const sp = [[44, 112], [66, 102], [86, 108], [106, 88], [126, 96], [146, 78], [174, 84]];
  s += path(smooth(sp, false) + 'L174 124L44 124Z', C.bp);
  s += SK(smooth(sp, false), C.b, 3) + CI(174, 84, 4, C.a);
  s += SH(368, 52, 118, 40, 20) + RR(368, 52, 118, 40, 20, C.wh);
  s += CI(392, 72, 12, C.a) + SK('M392 78 V67 M387 72 L392 67 L397 72', C.wh, 2.4);
  s += RR(414, 66, 54, 6, 3, C.lg) + RR(414, 76, 34, 5, 2.5, C.lg);
  /* target card, moved up to the top right to make room for the seated person */
  s += g(SH(428, 292, 128, 78, 14) + RR(428, 292, 128, 78, 14, C.wh) + CI(452, 314, 11, C.bx) + CI(452, 314, 5, C.b) +
    RR(472, 306, 64, 6, 3, C.lg) + RR(472, 318, 40, 5, 2.5, C.lg) + RR(444, 344, 96, 8, 4, C.lg) + RR(444, 344, 67, 8, 4, C.b),
  { transform: 'translate(0 -186)' });
  /* seated person, on the ground at the bottom right */
  s += svg_ellipse(500, 428, 70, 6, C.ink, 0.1);
  s += sitter(500, 424, { shirt: C.b, pants: C.bd, skin: C.sk2 });
  /* plant */
  s += ellipseT(48, 268, 11, 26, C.bm, -24, 48, 268) + ellipseT(70, 262, 11, 28, C.b, 18, 70, 262) + ellipseT(60, 276, 9, 20, C.bd, -4, 60, 276);
  s += RR(38, 300, 52, 40, [5, 5, 14, 14], C.ad);
  return s;
}

/* 2. Team around a big screen */
function team() {
  let s = blob(300, 224, 262, 186, 7);
  /* the big screen on its stand */
  s += RR(136, 40, 328, 204, 16, C.sl) + RR(148, 52, 304, 180, 8, C.wh);
  s += RR(164, 68, 120, 8, 4, C.lg) + RR(340, 64, 92, 16, 8, C.b);
  s += RR(164, 96, 268, 124, 8, C.bx);
  const hs = [34, 56, 44, 84, 66, 104], cs = [C.bl, C.bl, C.b, C.bl, C.a, C.bl];
  hs.forEach((h, i) => { s += RR(182 + i * 42, 212 - h, 24, h, [4, 4, 0, 0], cs[i]); });
  s += RR(164, 226, 60, 5, 2.5, C.lg);
  s += RR(292, 242, 16, 40, 4, C.gr) + RR(252, 278, 96, 10, 5, C.gr);
  /* the team */
  s += person(148, 404, { shirt: C.a, pants: C.ink, skin: C.sk, hair: 'long' });
  s += person(300, 404, { shirt: C.b, pants: C.bd, skin: C.sk2, hair: 'short', point: [362, 236] });
  s += person(452, 404, { shirt: C.bm, pants: C.ink, skin: C.sk, hair: 'bun' });
  /* floating bits */
  s += RR(44, 84, 116, 50, 16, C.wh) + path('M64 132 L58 150 L84 132 Z', C.wh);
  s += CI(72, 109, 5, C.b) + CI(90, 109, 5, C.bl) + CI(108, 109, 5, C.b);
  s += SH(398, 68, 150, 70, 14) + RR(398, 68, 150, 70, 14, C.wh);
  s += CI(428, 98, 13, C.bl, { stroke: C.wh, 'stroke-width': 3 }) + CI(450, 98, 13, C.a, { stroke: C.wh, 'stroke-width': 3 }) + CI(472, 98, 13, C.bm, { stroke: C.wh, 'stroke-width': 3 });
  s += RR(420, 122, 96, 6, 3, C.lg) + RR(420, 132, 60, 5, 2.5, C.lg);
  return s;
}

/* 3. Cloud sync and data security: a cloud, a shield and devices */
function cloudSync() {
  let s = blob(300, 224, 262, 190, 11);
  const cloud = (dy, c) => CI(300, 170 + dy, 68, c) + CI(232, 204 + dy, 44, c) + CI(368, 200 + dy, 50, c) + RR(186, 190 + dy, 232, 58, 29, c);
  s += cloud(14, C.bl) + cloud(0, C.wh);
  const SHD = 'M300 140 L364 162 V226 C364 274 334 304 300 320 C266 304 236 274 236 226 V162 Z';
  s += path(SHD, C.wh, { stroke: C.wh, 'stroke-width': 16, 'stroke-linejoin': 'round' });
  s += path(SHD, C.b);
  s += path('M300 140 L364 162 V226 C364 274 334 304 300 320 Z', C.bd);
  s += SK('M276 230 L296 250 L330 210', C.wh, 13);
  /* devices: laptop and phone joined by a dotted sync line */
  s += RR(74, 300, 160, 96, 12, C.sl) + RR(86, 312, 136, 72, 6, C.wh);
  s += RR(96, 322, 50, 6, 3, C.lg);
  s += RR(96, 340, 24, 40, 4, C.bl) + RR(126, 352, 24, 28, 4, C.b) + RR(156, 334, 24, 46, 4, C.a);
  s += RR(60, 396, 188, 10, 5, C.cs);
  s += RR(372, 296, 52, 100, 12, C.sl) + RR(379, 305, 38, 82, 8, C.wh);
  s += CI(398, 316, 6, C.bl) + RR(382, 332, 32, 6, 3, C.lg) + RR(382, 344, 22, 6, 3, C.lg) + RR(382, 368, 32, 14, 7, C.b);
  s += LN(236, 352, 372, 352, C.b, 4, { 'stroke-dasharray': '1 11' });
  /* a person on the right, pointing at the synced phone */
  s += svg_ellipse(510, 412, 50, 6, C.ink, 0.1);
  s += person(510, 410, { shirt: C.a, pants: C.ink, skin: C.sk2, hair: 'short', point: [410, 290] });
  s += svg_ellipse(300, 410, 230, 7, C.ink, 0.08);
  /* floating cards */
  s += SH(40, 206, 140, 52, 16) + RR(40, 206, 140, 52, 16, C.wh);
  s += CI(66, 232, 14, C.a) + SK('M59 232 L64 237 L73 226', C.wh, 3);
  s += RR(90, 224, 74, 7, 3.5, C.sl) + RR(90, 236, 50, 5, 2.5, C.lg);
  s += SH(420, 120, 144, 52, 16) + RR(420, 120, 144, 52, 16, C.wh);
  s += RR(440, 136, 14, 11, 3, C.b) + SK('M443 136 V132 A4 4 0 0 1 451 132 V136', C.b, 2.4);
  s += RR(466, 132, 72, 7, 3.5, C.sl) + RR(466, 144, 48, 5, 2.5, C.lg);
  return s;
}

/* 4. Onboarding on a phone: sign-up steps, with a person pointing at it */
function onboarding() {
  let s = blob(300, 226, 262, 190, 19);
  s += svg_ellipse(300, 404, 96, 8, C.ink, 0.1);
  /* phone */
  s += RR(226, 56, 148, 340, 28, C.sl) + RR(234, 66, 132, 320, 20, C.wh) + RR(270, 74, 60, 12, 6, C.sl);
  s += RR(248, 102, 32, 6, 3, C.b) + RR(286, 102, 32, 6, 3, C.b) + RR(324, 102, 32, 6, 3, C.lg);
  s += CI(300, 160, 34, C.bp) + CI(300, 152, 13, C.sk) + RR(282, 164, 36, 24, [18, 18, 0, 0], C.b);
  s += RR(262, 212, 76, 9, 4.5, C.ink) + RR(270, 230, 60, 5, 2.5, C.lg) + RR(278, 240, 44, 5, 2.5, C.lg);
  s += RR(254, 262, 92, 28, 8, C.bg) + RR(264, 274, 46, 5, 2.5, C.sl) + CI(333, 276, 6, C.a);
  s += RR(254, 298, 92, 28, 8, C.bg) + RR(264, 310, 30, 5, 2.5, C.gr);
  s += RR(254, 336, 92, 34, 17, C.b) + SK('M290 353 L297 360 L310 346', C.wh, 3.5);
  s += RR(276, 374, 48, 5, 2.5, C.lg);
  /* floating cards */
  s += SH(40, 110, 150, 62, 16) + RR(40, 110, 150, 62, 16, C.wh);
  s += CI(68, 141, 16, C.a) + SK('M60 141 L66 147 L77 135', C.wh, 3.5);
  s += RR(94, 130, 80, 8, 4, C.sl) + RR(94, 144, 56, 6, 3, C.lg);
  s += SH(40, 270, 150, 74, 16) + RR(40, 270, 150, 74, 16, C.wh);
  s += circle(84, 307, 22, 'none', { stroke: C.lg, 'stroke-width': 8 });
  s += circle(84, 307, 22, 'none', { stroke: C.b, 'stroke-width': 8, 'stroke-dasharray': '91 138', transform: rot(-90, 84, 307) });
  s += RR(116, 300, 56, 8, 4, C.sl) + RR(116, 314, 40, 5, 2.5, C.lg);
  /* welcome bubble and a person pointing at the phone */
  s += SH(394, 112, 156, 56, 16) + RR(394, 112, 156, 56, 16, C.wh) + path('M454 166 L466 184 L482 166 Z', C.wh);
  s += RR(410, 128, 70, 8, 4, C.b) + RR(410, 144, 118, 6, 3, C.lg);
  s += person(470, 404, { shirt: C.a, pants: C.bd, skin: C.sk2, hair: 'short', point: [420, 250] });
  return s;
}

/* 5. Customer support chat: a chat window, an agent with a headset, a rating card */
function support() {
  let s = blob(300, 226, 262, 190, 23);
  s += SH(60, 70, 340, 300, 20) + RR(60, 70, 340, 300, 20, C.wh);
  s += RR(60, 70, 340, 56, [20, 20, 0, 0], C.b);
  s += CI(92, 98, 13, C.bl) + RR(116, 88, 96, 8, 4, C.wh) + RR(116, 102, 60, 5, 2.5, C.bl);
  /* messages */
  s += RR(88, 144, 184, 54, [16, 16, 16, 4], C.bg) + RR(104, 158, 150, 8, 4, C.gr) + RR(104, 174, 104, 8, 4, C.gr);
  s += RR(170, 214, 186, 54, [16, 16, 4, 16], C.b) + RR(186, 228, 150, 8, 4, C.wh) + RR(186, 244, 110, 8, 4, C.bl);
  s += RR(88, 284, 82, 34, [16, 16, 16, 4], C.bg) + CI(108, 301, 4.5, C.gr) + CI(124, 301, 4.5, C.gr) + CI(140, 301, 4.5, C.gr);
  /* composer */
  s += RR(80, 332, 226, 30, 15, C.bg) + RR(96, 343, 90, 6, 3, C.gr);
  s += CI(334, 347, 16, C.a) + SK('M328 347 H340 M335 342 L340 347 L335 352', C.wh, 2.6);
  /* the agent: a bust with a headset */
  s += svg_ellipse(485, 402, 74, 8, C.ink, 0.1);
  s += bust(485, 252, 400, { skin: C.sk, shirt: C.b });
  s += SK('M455 252 A30 30 0 0 1 515 252', C.ink, 6) + RR(450, 246, 10, 16, 4, C.ink) + RR(510, 246, 10, 16, 4, C.ink);
  s += SK('M515 258 Q522 286 500 288', C.ink, 3) + CI(498, 289, 5, C.a);
  /* rating card */
  s += SH(420, 96, 150, 70, 16) + RR(420, 96, 150, 70, 16, C.wh);
  [444, 470, 496, 522, 548].forEach(cx => { s += path(softStar(cx, 120, 5, 11, 5.2, -90, 0.22), C.a); });
  s += RR(438, 138, 104, 7, 3.5, C.sl) + RR(438, 151, 64, 6, 3, C.lg);
  return s;
}

/* helpers for the drawings above */
function svg_ellipse(cx, cy, rx, ry, c, op) { return '<ellipse cx="' + f(cx) + '" cy="' + f(cy) + '" rx="' + f(rx) + '" ry="' + f(ry) + '" fill="' + c + '" opacity="' + op + '"/>'; }
function ellipseT(cx, cy, rx, ry, c, deg, px, py) { return '<ellipse cx="' + f(cx) + '" cy="' + f(cy) + '" rx="' + f(rx) + '" ry="' + f(ry) + '" fill="' + c + '" transform="' + rot(deg, px, py) + '"/>'; }

const VB = '0 0 600 440';
const item = (id, title, tags, body) => ({ id, title, tags, svg: svg(0, 0, body, VB) });

const items = [
  item('gx-saas-dashboard', 'Analytics dashboard with floating cards', 'saas analytics dashboard chart report kpi laptop data business metrics graph', dashboard()),
  item('gx-saas-team-screen', 'Team around a big screen', 'saas team collaboration meeting presentation people work office group chart screen', team()),
  item('gx-saas-cloud-sync', 'Cloud sync and security shield', 'saas cloud sync backup security shield devices laptop phone data protection storage', cloudSync()),
  item('gx-saas-onboarding', 'Sign-up onboarding on a phone', 'saas onboarding sign up signup app phone mobile welcome account form steps', onboarding()),
  item('gx-saas-support-chat', 'Customer support chat', 'saas support chat help customer service agent headset message rating assistance', support())
];

module.exports = { pack: { id: 'gfx-saas-samples', title: 'SaaS samples', group: 'design', tags: 'saas' }, items };
