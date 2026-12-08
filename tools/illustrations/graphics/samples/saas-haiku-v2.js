'use strict';
/* SaaS style scenes, haiku v2 (600 x 440, flat vector, no text).
   People are built from organic outlines, not tubes: a torso with sloped shoulders and flared hips, tapered limbs
   from limb() (a width profile through joints, so the bicep swells, the elbow narrows and the calf bulges), hands with
   a thumb and finger hints, trousers and shoes that follow the legs. Light from the top left: clothes carry a darker
   band on the right (lit()). Everything is drawn from kit.js helpers. */
const K = require('../kit');
const { f, svg, path, circle, ellipse, g, stroke, rrect, shade, rad, poly, softStar, smooth, rot } = K;

const items = [];
const add = (id, title, tags, body) => items.push({ id: 'gx-haiku-v2-' + id, title, tags, svg: svg(0, 0, body, '0 0 600 440') });

const C = {
  ind: '#4f46e5', indD: '#3730a3', indM: '#6366f1', indL: '#a5b4fc', indP: '#e0e7ff', indVP: '#eef2ff',
  cor: '#ff7a59', corD: '#f0583a', ink: '#1e2433', slate: '#2b3346', grey: '#94a3b8', lg: '#e2e8f0',
  panel: '#f1f5f9', cg: '#cbd5e1', w: '#ffffff', skinL: '#f6c3a0', skinD: '#b97a58', hair: '#1e2433'
};

/* ---------------------------------------------------------------- outline helpers */
const q = (v) => Math.round(v);                       /* whole units keep the file under the size budget */
const xy = (p) => q(p[0]) + ' ' + q(p[1]);
/* closed Catmull-Rom outline through points */
function sm(P) {
  const n = P.length, at = (i) => P[((i % n) + n) % n];
  let d = 'M' + xy(P[0]);
  for (let i = 0; i < n; i++) {
    const p0 = at(i - 1), p1 = at(i), p2 = at(i + 1), p3 = at(i + 2);
    d += 'C' + xy([p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6]) + ' ' +
      xy([p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6]) + ' ' + xy(p2);
  }
  return d + 'Z';
}
const area = (P) => { let a = 0; for (let i = 0; i < P.length; i++) { const p = P[i], r = P[(i + 1) % P.length]; a += p[0] * r[1] - r[0] * p[1]; } return a; };
/* one outline wound the same way every time, so several can share one path element with nonzero fill */
const ring = (P) => sm(area(P) < 0 ? P.slice().reverse() : P);
const lerp2 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
const mirrorPts = (P) => P.map((p) => [-p[0], p[1]]);
const mapJ = (fn, J) => J.map((j) => { const p = fn([j[0], j[1]]); return [p[0], p[1], j[2]]; });
const blob = (cx, cy, rx, ry, n) => { const P = []; for (let i = 0; i < n; i++) { const a = rad(i * 360 / n - 90); P.push([cx + rx * Math.cos(a), cy + ry * Math.sin(a)]); } return P; };
const rotP = (p, cx, cy, deg) => { const c = Math.cos(rad(deg)), s = Math.sin(rad(deg)), x = p[0] - cx, y = p[1] - cy; return [cx + x * c - y * s, cy + x * s + y * c]; };

/* a tapered limb through joints [x, y, halfWidth]; widths interpolate between joints; round ends */
function limb(J) {
  const n = J.length, Lf = [], Rt = [];
  const tg = (i) => { const a = J[Math.max(0, i - 1)], b = J[Math.min(n - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], m = Math.hypot(dx, dy) || 1; return [dx / m, dy / m]; };
  for (let i = 0; i < n; i++) { const t = tg(i), w = J[i][2]; Lf.push([J[i][0] - t[1] * w, J[i][1] + t[0] * w]); Rt.push([J[i][0] + t[1] * w, J[i][1] - t[0] * w]); }
  const s0 = tg(0), e0 = tg(n - 1);
  const capE = [J[n - 1][0] + e0[0] * J[n - 1][2], J[n - 1][1] + e0[1] * J[n - 1][2]];
  const capS = [J[0][0] - s0[0] * J[0][2], J[0][1] - s0[1] * J[0][2]];
  return [...Lf, capE, ...Rt.reverse(), capS];
}

/* clothes: a base in shade, and the lit colour over it shifted left, so a darker band shows on the right and under */
const lit = (d, c) => path(d, shade(c, -16)) + path(d, c, { transform: 'translate(-2.4 -0.6)' });
/* a card with a soft offset shadow */
const card = (x, y, w, h, r) => path(rrect(x + 2, y + 6, w, h, r), C.cg, { opacity: 0.5 }) + path(rrect(x, y, w, h, r), C.w);
/* a donut: a track and coloured arcs, segs = [[startDeg, fraction, colour]] */
function donut(cx, cy, r, w, segs) {
  const L = 2 * Math.PI * r;
  let s = circle(cx, cy, r, 'none', { stroke: C.lg, 'stroke-width': w });
  segs.forEach(([a, fr, c]) => { s += circle(cx, cy, r, 'none', { stroke: c, 'stroke-width': w, 'stroke-dasharray': f(L * fr) + ' ' + f(L), transform: rot(a, cx, cy) }); });
  return s;
}

/* ---------------------------------------------------------------- body parts (figure units: head 52, feet at y 0, hips at -146) */
const HIP = -146;
const NECK = [[-7, -238], [7, -238], [12, -218], [-12, -218]];
const TR = [[8, -222], [24, -217], [40, -207], [46, -193], [43, -179], [36, -166], [35, -153], [40, -141], [38, -132], [0, -129]];
const TORSO = TR.concat(mirrorPts(TR.slice(0, -1).reverse()));
const HEAD = [[0, -288], [15, -283], [21, -271], [22, -259], [19, -246], [12, -237], [0, -234], [-12, -237], [-19, -246], [-22, -259], [-21, -271], [-15, -283]];
const SHORT = [[-23, -250], [-25, -268], [-17, -287], [0, -294], [17, -288], [24, -276], [21, -266], [14, -276], [2, -282], [-10, -277], [-18, -266], [-19, -252]];
const SWEPT = [[-24, -246], [-27, -268], [-22, -290], [-4, -304], [18, -298], [28, -280], [22, -270], [12, -283], [-2, -286], [-14, -280], [-20, -266], [-19, -248]];
const LONG = [[-22, -256], [-30, -232], [-34, -200], [-24, -190], [-14, -206], [-16, -236], [-18, -256]];
const SHOE = [[-7, -15], [-9, -6], [-7, 0], [4, 1], [15, 1], [23, -2], [25, -6], [21, -10], [12, -13], [1, -16]];

/* a hand at wrist W continuing the forearm at angle ang (deg). kind: 'open' or 'point' (index finger out). th: thumb side */
function handD(W, ang, kind, th) {
  const u = [Math.cos(rad(ang)), Math.sin(rad(ang))], nv = [-u[1], u[0]];
  const M = (s, t) => [W[0] + u[0] * s + nv[0] * t, W[1] + u[1] * s + nv[1] * t];
  const PM = (pairs) => pairs.map((p) => M(p[0], p[1]));
  const J = (arr) => arr.map((j) => { const p = M(j[0], j[1]); return [p[0], p[1], j[2]]; });
  if (kind === 'point') {
    return ring(PM([[-4, -7], [7, -8.5], [15, -7], [17, 0], [15, 7], [7, 8.5], [-4, 8]])) +
      ring(limb(J([[2, -5 * th, 3.2], [9, -7 * th, 2.8], [12, -8 * th, 2.4]]))) +
      ring(limb(J([[11, 3, 2.6], [17, 4, 2.4]]))) +
      ring(limb(J([[11, -3, 3.4], [22, -3, 3.1], [33, -3, 2.6]])));
  }
  return ring(PM([[-4, -7], [9, -8.5], [18, -6], [22, 0], [19, 6], [9, 8], [-4, 7]])) +
    ring(limb(J([[3, 6 * th, 3.6], [10, 11 * th, 3], [14, 14 * th, 2.4]]))) +
    ring(limb(J([[13, -5, 2.7], [23, -5, 2.4], [29, -4.5, 2]]))) +
    ring(limb(J([[13, 0, 2.7], [25, 0, 2.5], [32, 0, 2.1]]))) +
    ring(limb(J([[13, 5, 2.7], [22, 5.5, 2.3], [27, 6, 1.9]])));
}

/* an arm from shoulder S with upper and forearm angles a1, a2 (deg). Returns skin (arm and hand) and sleeve */
function armD(S, a1, a2, hk, th) {
  const E = [S[0] + 66 * Math.cos(rad(a1)), S[1] + 66 * Math.sin(rad(a1))];
  const W = [E[0] + 58 * Math.cos(rad(a2)), E[1] + 58 * Math.sin(rad(a2))];
  return {
    skin: ring(limb([[S[0], S[1], 12.5], [...lerp2(S, E, 0.35), 15.5], [E[0], E[1], 10.5], [...lerp2(E, W, 0.3), 12.5], [W[0], W[1], 8]])) + handD(W, a2, hk, th),
    sleeve: ring(limb([[S[0], S[1], 12], [...lerp2(S, E, 0.3), 14], [...lerp2(S, E, 0.62), 12.5]]))
  };
}

/* a leg from the hip at side sg (-1 viewer left) to knee kn and ankle an */
const legJ = (sg, kn, an) => { const h = [sg * 14, HIP - 4]; return [[h[0], h[1], 19], [...lerp2(h, kn, 0.5), 16.5], [kn[0], kn[1], 10.5], [...lerp2(kn, an, 0.3), 12.5], [an[0], an[1], 6.5]]; };

const earD = (HT, sg) => ring([[-3.5, -5], [3.5, -5], [4.5, 0], [3.5, 5], [-3.5, 5], [-4.5, 0]].map((p) => HT([sg * 22.5 + p[0], -258 + p[1]])));
function hairD(style, HT) {
  let d = ring((style === 'swept' ? SWEPT : SHORT).map(HT));
  if (style === 'bun') d += ring(blob(-4, -302, 10, 9, 9).map(HT));
  if (style === 'pony') d += ring(limb(mapJ(HT, [[-16, -284, 6.5], [-34, -276, 6], [-45, -256, 5], [-42, -230, 3.4]])));
  return d;
}

/* a standing person. o: x, y (feet centre), k (scale), flip, lean, tilt, skin, top, pant, shoe, hair, legs {L, R: [kneeX, kneeY, ankleX, ankleY]},
   arms {L, R: [upperAngle, foreAngle, hand 'open'|'point', thumbSide]} (L and R are the viewer's sides) */
function person(o) {
  const lean = o.lean || 0, tilt = o.tilt || 0;
  const RP = (p) => rotP(p, 0, HIP, lean);
  const HT = (p) => RP(rotP(p, 0, -232, tilt));
  const sk = o.skin || C.skinL, top = o.top, pant = o.pant || C.slate, shoeC = o.shoe || C.ink;
  const LG = o.legs || { L: [-13, -76, -11, -14], R: [13, -76, 11, -14] };
  const legsD = ring(limb(legJ(-1, [LG.L[0], LG.L[1]], [LG.L[2], LG.L[3]]))) + ring(limb(legJ(1, [LG.R[0], LG.R[1]], [LG.R[2], LG.R[3]])));
  const shoesD = ring(SHOE.map((p) => [LG.L[2] - p[0], p[1]])) + ring(SHOE.map((p) => [LG.R[2] + p[0], p[1]]));
  const neckD = ring(NECK.map(RP));
  const torsoD = ring(TORSO.map(RP));
  const SL = RP([-38, -199]), SR = RP([38, -199]);
  const aL = armD(SL, o.arms.L[0], o.arms.L[1], o.arms.L[2], o.arms.L[3]);
  const aR = armD(SR, o.arms.R[0], o.arms.R[1], o.arms.R[2], o.arms.R[3]);
  const headD = ring(HEAD.map(HT)) + earD(HT, -1) + earD(HT, 1);
  const hairStyle = o.hair === 'long' ? 'short' : (o.hair || 'short');
  let s = '';
  if (o.hair === 'long') s += path(ring(LONG.map(HT)) + ring(mirrorPts(LONG).map(HT)), C.hair);
  s += path(legsD, pant) + path(shoesD, shoeC);
  s += path(neckD, shade(sk, -12));
  s += lit(torsoD, top) + stroke('M' + xy(RP([-9, -222])) + 'Q' + xy(RP([0, -212])) + ' ' + xy(RP([9, -222])), shade(top, -28), 3.2);
  s += path(aL.skin + aR.skin + headD, sk);
  s += path(aL.sleeve + aR.sleeve, top);
  s += path(hairD(hairStyle, HT), C.hair);
  const k = o.k || 1, fx = o.flip ? -k : k;
  return g(s, { transform: 'translate(' + f(o.x) + ' ' + f(o.y) + ') scale(' + f(fx) + ' ' + f(k) + ')' });
}

/* a seated person, cross-legged on the ground with a laptop on the lap. Origin at the floor under the hips. */
function seated(o) {
  const sk = o.skin || C.skinL, top = o.top, pant = o.pant || C.slate, tilt = o.tilt || 0;
  const HS = (p) => rotP([p[0], p[1] + 64], 0, -170, tilt);
  const TRS = [[8, -168], [22, -163], [36, -154], [42, -140], [42, -120], [38, -100], [40, -84], [44, -68], [44, -56], [38, -46], [0, -42]];
  const TORSOS = TRS.concat(mirrorPts(TRS.slice(0, -1).reverse()));
  const legA = [[-14, -50, 22], [-44, -40, 18.5], [-74, -24, 13], [-40, -12, 11], [18, -10, 7]];
  const legB = [[14, -50, 22], [44, -40, 18.5], [74, -24, 13], [40, -12, 11], [-18, -10, 7]];
  const FOOT = [[-8, -10], [-10, -3], [-6, 1], [6, 1], [18, 1], [26, -1], [28, -5], [24, -9], [12, -12], [-2, -12]];
  const aB = armD([40, -150], 60, 172, 'open', 1);
  const aA = armD([-40, -150], 110, -100, 'point', -1);
  const headD = ring(HEAD.map(HS)) + earD(HS, -1) + earD(HS, 1);
  let s = path(ring(limb(legA)), shade(pant, 9)) + path(ring(FOOT.map((p) => [18 + p[0], p[1]])), C.ink);
  s += lit(ring(limb(legB)), pant) + path(ring(FOOT.map((p) => [-18 - p[0], p[1]])), C.ink);
  s += path(ring([[-7, -176], [7, -176], [12, -160], [-12, -160]]), shade(sk, -12)) + lit(ring(TORSOS), top);
  s += path(headD, sk) + path(hairD(o.hair || 'short', HS), C.hair);
  /* laptop on the lap, lid back towards the viewer */
  s += path(rrect(-47, -112, 94, 62, 7), C.slate) + path(rrect(-47, -112, 94, 10, [7, 7, 0, 0]), shade(C.slate, 10)) +
    circle(0, -84, 3.2, C.grey) + path(rrect(-56, -54, 112, 8, 4), C.ink);
  s += path(aB.skin, sk) + lit(aB.sleeve, top);
  s += path(aA.skin, sk) + lit(aA.sleeve, top);
  return g(s, { transform: 'translate(' + f(o.x) + ' ' + f(o.y) + ') scale(' + f(o.k || 1) + ')' });
}

/* a support agent bust with a headset. Origin at the bottom centre of the bust. */
function bust(o) {
  const sk = o.skin, top = o.top;
  const HT = (p) => rotP(p, 0, -232, o.tilt || 0);
  const TRB = [[8, -220], [22, -213], [37, -204], [45, -192], [47, -172], [50, -130], [52, -80], [53, -44]];
  const BUST = TRB.concat(mirrorPts(TRB.slice().reverse()));
  const headD = ring(HEAD.map(HT)) + earD(HT, -1) + earD(HT, 1);
  let s = path(ring(NECK), shade(sk, -12)) + lit(ring(BUST), top);
  s += path(headD, sk) + path(hairD(o.hair || 'bun', HT), C.hair);
  s += stroke('M-24 -256 C-27 -292 -14 -302 0 -302 C14 -302 27 -292 24 -256', C.ink, 4.5);
  s += path(rrect(-31, -266, 12, 22, 5), C.cor) + path(rrect(19, -266, 12, 22, 5), C.cor);
  s += stroke('M-26 -246 Q-30 -222 -8 -220', C.ink, 3) + circle(-8, -220, 4.5, C.cor);
  return g(s, { transform: 'translate(' + f(o.x) + ' ' + f(o.y) + ') scale(' + f(o.k || 1) + ')' });
}

/* ---------------------------------------------------------------- scene 1: analytics dashboard with a seated analyst */
function dashboard() {
  const BLOB1 = [[50, 140], [120, 46], [300, 26], [470, 50], [560, 170], [540, 330], [380, 410], [170, 404], [60, 300]];
  let s = path(sm(BLOB1), C.indP) + ellipse(300, 414, 240, 9, C.ink, { opacity: 0.08 });
  /* plant on the floor, left */
  s += path(rrect(34, 344, 50, 12, 6), C.corD) + path(rrect(38, 352, 42, 52, [3, 3, 12, 12]), C.cor);
  s += path(ring(limb([[59, 346, 1], [48, 320, 5], [36, 294, 0.8]])), C.ind) +
    path(ring(limb([[60, 346, 1], [74, 318, 5.5], [86, 300, 0.8]])), C.indM) +
    path(ring(limb([[58, 346, 1], [56, 314, 4], [54, 286, 0.6]])), C.indL);
  /* table with the laptop */
  s += path(rrect(92, 288, 10, 124, 4), C.grey) + path(rrect(380, 288, 10, 124, 4), C.grey) + path(rrect(70, 276, 330, 12, 6), C.cg);
  s += path(rrect(120, 60, 282, 204, 12), C.ink) + path(rrect(102, 262, 318, 14, 7), C.slate);
  s += path(rrect(131, 71, 260, 182, 6), C.panel) + path(rrect(131, 71, 46, 182, [6, 0, 0, 6]), C.ind);
  for (let i = 0; i < 6; i++) s += path(rrect(141, 94 + i * 16, 24, 5, 2.5), C.indL);
  s += circle(154, 82, 5, C.w) + path(rrect(188, 80, 56, 8, 4), C.cg) + path(rrect(336, 80, 44, 8, 4), C.cg) + circle(384, 84, 4, C.indL);
  [[186, C.ind], [254, C.cor], [322, C.indM]].forEach(([x, c]) => {
    s += path(rrect(x, 96, 60, 36, 6), C.w) + path(rrect(x + 8, 104, 26, 5, 2.5), c) + path(rrect(x + 8, 116, 40, 8, 4), C.cg);
  });
  s += path(rrect(186, 142, 120, 96, 8), C.w);
  [[198, 30, C.indL], [218, 46, C.indL], [238, 36, C.indM], [258, 60, C.ind], [278, 50, C.indL]].forEach(([x, h, c]) => { s += path(rrect(x, 226 - h, 12, h, [3, 3, 0, 0]), c); });
  s += stroke(smooth([[204, 206], [224, 194], [244, 200], [264, 176], [284, 182], [298, 160]], false), C.cor, 2.5);
  s += path(rrect(314, 142, 70, 96, 8), C.w) + donut(349, 186, 16, 7, [[-90, 0.7, C.ind], [162, 0.18, C.cor]]);
  /* floating cards */
  s += card(18, 150, 96, 74, 12) + path(rrect(32, 160, 46, 6, 3), C.cg) + path(rrect(32, 170, 30, 5, 2.5), C.cg) +
    stroke(smooth([[30, 214], [44, 204], [58, 208], [72, 190], [86, 196], [104, 178]], false), C.ind, 3.2) + circle(104, 178, 4.5, C.cor);
  s += path(rrect(420, 58, 92, 34, 17), C.cor) + path(poly([[436, 84], [446, 68], [456, 84]]), C.w) + path(rrect(464, 75, 36, 8, 4), C.w);
  s += card(424, 120, 146, 70, 12) + circle(446, 150, 12, C.ind) + stroke('M440 150 L444.5 154.5 L452 146', C.w, 2.8) +
    path(rrect(466, 140, 70, 7, 3.5), C.cg) + path(rrect(466, 152, 50, 6, 3), C.cg) +
    path(rrect(444, 172, 110, 7, 3.5), C.cg) + path(rrect(444, 172, 76, 7, 3.5), C.ind);
  /* the seated analyst, cross-legged, one hand on the laptop and one finger up */
  s += seated({ x: 500, y: 414, k: 0.85, top: C.indM, pant: C.slate, skin: C.skinL, hair: 'swept' });
  return s;
}
add('dashboard', 'Analytics dashboard with a seated analyst', 'analytics dashboard laptop chart kpi report data reporting person working remote office', dashboard());

/* ---------------------------------------------------------------- scene 2: team around a big screen */
function teamScreen() {
  const BLOB2 = [[60, 120], [150, 30], [330, 16], [480, 46], [566, 150], [548, 316], [400, 412], [210, 416], [66, 320]];
  let s = path(sm(BLOB2), C.indP);
  /* the stand */
  s += stroke('M340 268 L300 416', C.slate, 7) + stroke('M340 268 L384 416', C.slate, 7) + path(rrect(268, 408, 144, 10, 5), C.slate);
  /* the screen */
  s += path(rrect(150, 26, 380, 242, 16), C.ink) + path(rrect(164, 40, 352, 210, 8), C.panel);
  s += path(rrect(178, 56, 226, 176, 10), C.w);
  [[192, 48, C.indL], [227, 72, C.indL], [262, 60, C.indM], [297, 100, C.indM], [332, 88, C.ind], [367, 128, C.ind]].forEach(([x, h, c]) => { s += path(rrect(x, 218 - h, 22, h, [4, 4, 0, 0]), c); });
  s += stroke(smooth([[203, 160], [238, 136], [273, 148], [308, 108], [343, 120], [378, 80]], false), C.cor, 4);
  s += path(rrect(414, 56, 94, 82, 10), C.w) + donut(461, 96, 20, 8, [[-90, 0.62, C.ind], [133, 0.2, C.cor]]);
  s += path(rrect(414, 150, 94, 82, 10), C.w) +
    circle(430, 172, 4.5, C.cor) + path(rrect(442, 169, 48, 6, 3), C.cg) +
    circle(430, 192, 4.5, C.ind) + path(rrect(442, 189, 36, 6, 3), C.cg) +
    circle(430, 212, 4.5, C.indL) + path(rrect(442, 209, 44, 6, 3), C.cg);
  /* floating avatar stack and a chat bubble */
  s += card(22, 34, 122, 56, 28);
  [[50, C.cor], [80, C.ind], [110, C.indL]].forEach(([cx, c]) => {
    s += circle(cx, 62, 17, C.w) + circle(cx, 62, 14, c) + circle(cx, 58, 5.5, C.w) +
      path('M' + f(cx - 8) + ' 74Q' + f(cx) + ' 61 ' + f(cx + 8) + ' 74Z', C.w);
  });
  s += path(rrect(514, 8, 76, 40, 14), C.ind) + path(poly([[530, 46], [520, 58], [546, 47]]), C.ind) +
    circle(532, 28, 4.5, C.w) + circle(552, 28, 4.5, C.w) + circle(572, 28, 4.5, C.w);
  /* the team: the middle one points up at the screen */
  s += person({ x: 160, y: 424, k: 0.82, top: C.cor, pant: C.slate, skin: C.skinL, hair: 'long', arms: { L: [98, 96, 'open', -1], R: [84, 88, 'open', 1] } });
  s += person({ x: 300, y: 424, k: 0.82, top: C.ind, pant: C.slate, skin: C.skinD, hair: 'bun', lean: 2, legs: { L: [-15, -78, -13, -14], R: [14, -74, 13, -14] }, arms: { L: [100, 98, 'open', -1], R: [-38, -60, 'point', 1] } });
  s += person({ x: 440, y: 424, k: 0.82, top: C.indL, pant: C.ink, skin: C.skinL, hair: 'pony', legs: { L: [-11, -76, -11, -14], R: [17, -78, 21, -14] }, arms: { L: [98, 96, 'open', -1], R: [40, 163, 'open', 1] } });
  return s;
}
add('team-screen', 'Team around a big screen with a chart', 'team meeting presentation screen chart group people business office workshop report discussion', teamScreen());

/* ---------------------------------------------------------------- scene 3: cloud sync and security */
function cloudSync() {
  const BLOB3 = [[70, 110], [200, 30], [400, 30], [540, 110], [560, 290], [440, 400], [240, 414], [70, 340]];
  let s = path(sm(BLOB3), C.indP) + ellipse(300, 416, 250, 9, C.ink, { opacity: 0.08 });
  /* cloud */
  s += ellipse(204, 176, 46, 36, C.indM) + ellipse(262, 150, 62, 54, C.indM) + ellipse(334, 176, 48, 38, C.indM) +
    path(rrect(164, 164, 218, 52, 26), C.indM) + path(rrect(164, 198, 218, 18, 9), C.ind) + ellipse(236, 128, 20, 11, C.w, { opacity: 0.25 });
  /* shield and check, in front of the cloud */
  const SH = sm([[262, 204], [320, 224], [318, 264], [302, 294], [262, 320], [222, 294], [206, 264], [204, 224]]);
  s += path(SH, shade(C.w, -16)) + path(SH, C.w, { transform: 'translate(-2.4 -0.6)' }) + stroke('M240 264 L256 280 L286 248', C.ind, 11);
  /* laptop bottom left, phone bottom right, joined by a dotted sync line */
  s += path(rrect(56, 262, 184, 108, 12), C.ink) + path(rrect(68, 274, 160, 84, 6), C.panel);
  s += circle(88, 296, 9, C.ind) + stroke('M84 296 L87 299 L92 293', C.w, 2.4) + path(rrect(106, 292, 80, 7, 3.5), C.cg) + path(rrect(106, 304, 52, 6, 3), C.cg);
  s += circle(88, 326, 9, C.ind) + stroke('M84 326 L87 329 L92 323', C.w, 2.4) + path(rrect(106, 322, 80, 7, 3.5), C.cg);
  s += path(rrect(42, 366, 212, 12, 6), C.cg);
  s += path(rrect(300, 268, 58, 108, 12), C.ink) + path(rrect(307, 278, 44, 88, 6), C.w);
  s += path(rrect(315, 292, 28, 10, 5), C.indL) + path(rrect(315, 308, 20, 6, 3), C.cg) + circle(329, 342, 8, C.cor) + stroke('M325 342 L328 345 L334 338', C.w, 2.2);
  s += stroke('M248 300 L300 300', C.indM, 3.2, { 'stroke-dasharray': '0.1 7' });
  s += circle(273, 300, 15, C.w) + stroke('M264 296 A10 10 0 0 1 281 294', C.ind, 3) + stroke('M282 304 A10 10 0 0 1 265 306', C.ind, 3) +
    path(poly([[280, 286], [288, 296], [277, 296]]), C.ind) + path(poly([[266, 316], [258, 306], [269, 304]]), C.ind);
  /* floating cards */
  s += card(36, 96, 120, 58, 12) + circle(62, 125, 12, C.ind) + stroke('M57 125 L61 129 L68 121', C.w, 2.6) +
    path(rrect(84, 118, 58, 7, 3.5), C.cg) + path(rrect(84, 130, 38, 6, 3), C.cg);
  s += card(430, 96, 130, 58, 12) + circle(454, 125, 14, C.cor) + path(rrect(448, 123, 12, 11, 3), C.w) +
    stroke('M451 123 V120 A4 4 0 0 1 459 120 V123', C.w, 2.4) +
    path(rrect(476, 116, 70, 7, 3.5), C.cg) + path(rrect(476, 128, 48, 6, 3), C.cg);
  /* the standing person on the right points at the phone */
  s += person({ x: 520, y: 418, k: 0.9, top: C.cor, pant: C.slate, skin: C.skinD, hair: 'swept', arms: { L: [150, 168, 'point', -1], R: [84, 90, 'open', 1] } });
  return s;
}
add('cloud-sync', 'Cloud sync with a shield and a standing person pointing', 'cloud sync backup storage security shield lock check laptop phone devices data protection', cloudSync());

/* ---------------------------------------------------------------- scene 4: sign-up onboarding on a phone */
function onboarding() {
  const BLOB4 = [[60, 130], [170, 40], [360, 30], [520, 70], [560, 230], [500, 380], [300, 412], [120, 380], [50, 260]];
  let s = path(sm(BLOB4), C.indP) + ellipse(300, 414, 230, 8, C.ink, { opacity: 0.08 });
  /* the phone */
  s += path(rrect(196, 36, 164, 380, 30), C.ink) + path(rrect(206, 50, 144, 352, 22), C.w) + path(rrect(252, 44, 48, 8, 4), C.ink);
  s += path(rrect(224, 72, 108, 6, 3), C.lg) + path(rrect(224, 72, 64, 6, 3), C.ind);
  s += circle(278, 124, 26, C.indP) + circle(278, 118, 9, C.indM) + path('M262 146Q278 128 294 146Z', C.indM);
  s += circle(296, 142, 7, C.cor) + stroke('M293 142 L299 142 M296 139 L296 145', C.w, 2);
  s += path(rrect(236, 166, 84, 10, 5), C.ink) + path(rrect(246, 182, 64, 6, 3), C.cg);
  s += path(rrect(224, 200, 108, 32, 9), C.panel) + circle(236, 216, 4, C.indL) + path(rrect(246, 213, 62, 6, 3), C.cg);
  s += path(rrect(224, 240, 108, 32, 9), C.w, { stroke: C.ind, 'stroke-width': 2 });
  for (let i = 0; i < 5; i++) s += circle(238 + i * 10, 256, 2.6, C.ink);
  s += path(rrect(224, 284, 108, 34, 11), C.ind) + stroke('M268 301 L274 307 L286 294', C.w, 3.4);
  s += path(rrect(248, 332, 60, 5, 2.5), C.cg);
  /* floating cards: progress ring, check, and a welcome bubble */
  s += card(36, 80, 124, 88, 14) + circle(74, 124, 20, 'none', { stroke: C.lg, 'stroke-width': 8 }) +
    circle(74, 124, 20, 'none', { stroke: C.ind, 'stroke-width': 8, 'stroke-dasharray': '88 126', transform: rot(-90, 74, 124) }) +
    circle(74, 124, 4, C.cor) + path(rrect(102, 108, 44, 7, 3.5), C.cg) + path(rrect(102, 122, 30, 6, 3), C.cg);
  s += card(34, 250, 126, 58, 14) + circle(60, 279, 13, C.ind) + stroke('M54 279 L58 283 L66 275', C.w, 2.6) +
    path(rrect(82, 272, 62, 7, 3.5), C.cg) + path(rrect(82, 284, 40, 6, 3), C.cg);
  s += path(rrect(384, 64, 184, 62, 22), C.cor) + path(poly([[520, 124], [534, 146], [544, 124]]), C.cor) +
    path(rrect(404, 84, 120, 9, 4.5), C.w) + path(rrect(404, 101, 88, 8, 4), C.w) + path(softStar(552, 88, 4, 11, 5, -90, 0.2), C.w);
  /* the person on the right points at the phone */
  s += person({ x: 540, y: 420, k: 0.9, top: C.ind, pant: C.slate, skin: C.skinL, hair: 'short', arms: { L: [150, -172, 'point', -1], R: [84, 90, 'open', 1] } });
  return s;
}
add('onboarding', 'Sign-up onboarding on a phone with a pointing person', 'sign up signup onboarding registration app phone mobile form progress welcome account create user', onboarding());

/* ---------------------------------------------------------------- scene 5: customer support chat */
function supportChat() {
  const BLOB5 = [[50, 100], [200, 20], [390, 40], [560, 150], [580, 330], [460, 420], [220, 420], [60, 340]];
  let s = path(sm(BLOB5), C.indVP);
  s += circle(494, 310, 104, C.indP);
  /* the chat window */
  s += path(rrect(44, 58, 322, 350, 22), C.cg, { opacity: 0.5 }) + path(rrect(40, 52, 322, 350, 22), C.w);
  s += path(rrect(40, 52, 322, 64, [22, 22, 0, 0]), C.ind);
  s += circle(80, 84, 17, C.indL) + circle(80, 80, 6, C.w) + path('M70 96Q80 86 90 96Z', C.w) + circle(94, 96, 5, C.cor, { stroke: C.ind, 'stroke-width': 2 });
  s += path(rrect(110, 74, 110, 8, 4), C.w) + path(rrect(110, 88, 70, 6, 3), C.indL);
  s += circle(322, 84, 3, C.w) + circle(336, 84, 3, C.w) + circle(350, 84, 3, C.w);
  /* messages */
  s += path(rrect(62, 136, 170, 50, 16), C.panel) + path(rrect(78, 152, 132, 7, 3.5), C.cg) + path(rrect(78, 166, 96, 7, 3.5), C.cg);
  s += path(rrect(170, 200, 172, 50, 16), C.ind) + path(rrect(186, 216, 136, 7, 3.5), C.w) + path(rrect(186, 230, 100, 6, 3), C.indL);
  s += path(rrect(62, 262, 150, 44, 16), C.panel) + path(rrect(78, 278, 110, 7, 3.5), C.cg) + path(rrect(78, 292, 70, 6, 3), C.cg);
  s += path(rrect(62, 318, 68, 30, 15), C.panel) + circle(82, 333, 4, C.grey) + circle(96, 333, 4, C.grey) + circle(110, 333, 4, C.grey);
  /* composer with send */
  s += path(rrect(56, 360, 236, 36, 18), C.panel) + path(rrect(74, 375, 110, 7, 3.5), C.cg);
  s += circle(322, 378, 17, C.cor) + path(poly([[316, 372], [330, 378], [316, 384]]), C.w);
  /* rating card */
  s += card(392, 62, 176, 100, 16);
  [0, 1, 2, 3, 4].forEach((i) => { s += path(softStar(424 + i * 30, 96, 5, 13, 6, -90, 0.22), C.cor); });
  s += path(rrect(410, 120, 120, 8, 4), C.cg) + path(rrect(410, 134, 70, 7, 3.5), C.cg);
  /* the support agent bust with a headset */
  s += bust({ x: 494, y: 430, k: 0.8, top: C.ind, skin: C.skinL, hair: 'bun' });
  return s;
}
add('support-chat', 'Customer support chat with a headset agent', 'customer support chat help desk service contact agent headset message rating satisfaction live chat', supportChat());

module.exports = { pack: { id: 'gfx-saas-haiku-v2', title: 'SaaS samples (Haiku v2)', group: 'design', tags: 'saas' }, items };
