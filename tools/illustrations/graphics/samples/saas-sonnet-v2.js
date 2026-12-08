'use strict';
/* SaaS style trial (Sonnet v2): five scenes, flat vector, light from the top left, no outlines. Kit: ../kit.js */
const K = require('../kit');
const { svg, path, poly, circle, ellipse, rect, line, g, stroke, rrect, smooth, shade, softStar, rng, f } = K;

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


/* ---------------------------------------------------------------- people (v2): every part is one filled organic shape */
const num = (s, v) => (v < 0 || !s ? s + f(v) : s + ' ' + f(v));
/* a compact smooth path (relative cubic Beziers, coordinates snapped to q) through points */
function sm(p, closed, t, q) {
  q = q || 1; t = t == null ? 0.5 : t;
  const n = p.length, R = (v) => Math.round(v / q) * q, get = (i) => closed ? p[(i + n) % n] : p[Math.max(0, Math.min(n - 1, i))];
  let cx = R(p[0][0]), cy = R(p[0][1]), d = 'M' + f(cx) + ' ' + f(cy);
  const last = closed ? n : n - 1;
  for (let i = 0; i < last; i++) {
    const p0 = get(i - 1), p1 = get(i), p2 = get(i + 1), p3 = get(i + 2);
    const v = [p1[0] + (p2[0] - p0[0]) * t / 3, p1[1] + (p2[1] - p0[1]) * t / 3, p2[0] - (p3[0] - p1[0]) * t / 3, p2[1] - (p3[1] - p1[1]) * t / 3, p2[0], p2[1]].map(R);
    d += 'c';
    for (let j = 0; j < 6; j++) { const dv = v[j] - (j % 2 ? cy : cx); d += (j && dv >= 0 ? ' ' : '') + f(dv); }
    cx = v[4]; cy = v[5];
  }
  return d + (closed ? 'Z' : '');
}
let cid = 0;
const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
const dirsOf = (pts) => pts.map((p, i) => {
  const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
  let dx = b[0] - a[0], dy = b[1] - a[1]; const l = Math.hypot(dx, dy) || 1; return [dx / l, dy / l];
});
/* a tapered organic limb: points [x, y, halfWidth] along the centre line */
function limbD(pts, ce, cs) {
  const n = pts.length, dirs = dirsOf(pts), Ls = [], Rs = [];
  for (let i = 0; i < n; i++) {
    const w = pts[i][2], nx = -dirs[i][1], ny = dirs[i][0];
    Ls.push([pts[i][0] + nx * w, pts[i][1] + ny * w]); Rs.push([pts[i][0] - nx * w, pts[i][1] - ny * w]);
  }
  ce = ce == null ? 0.85 : ce; cs = cs == null ? 0.85 : cs;
  const e = pts[n - 1], d1 = dirs[n - 1], s0 = pts[0], d0 = dirs[0], out = Ls.slice();
  if (ce) out.push([e[0] + d1[0] * e[2] * ce, e[1] + d1[1] * e[2] * ce]);
  Rs.reverse().forEach(p => out.push(p));
  if (cs) out.push([s0[0] - d0[0] * s0[2] * cs, s0[1] - d0[1] * s0[2] * cs]);
  return sm(out, true);
}
/* a narrower copy along the side away from the light (top left), for the shadow side of a limb */
function shadeD(pts, ce, cs) {
  const n = pts.length, dirs = dirsOf(pts), D = [pts[n - 1][0] - pts[0][0], pts[n - 1][1] - pts[0][1]];
  const sg = (-D[1] + 0.6 * D[0]) >= 0 ? 1 : -1;
  return limbD(pts.map((p, i) => [p[0] - dirs[i][1] * sg * 0.56 * p[2], p[1] + dirs[i][0] * sg * 0.56 * p[2], p[2] * 0.42]), ce, cs);
}
const limb = (pts, fill, sh, ce, cs) => path(limbD(pts, ce, cs), fill) + (sh ? path(shadeD(pts, ce, cs), sh) : '');

/* a hand drawn in its own frame (x along the forearm); side flips the thumb */
function hand(W, ang, kind, skin, side) {
  const k = side || 1, sd = shade(skin, -8), Y = (a) => a.map(p => [p[0], p[1] * k]);
  const seg = (a) => a.map((p, i) => (i % 2 ? 'L' : 'M') + f(p[0]) + ' ' + f(p[1] * k)).join('');
  const sk = (a, w, c) => path(seg(a), 'none', { stroke: c || skin, 'stroke-width': w, 'stroke-linecap': 'round' });
  let s = path(sm(Y([[-3, -5], [7, -6.4], [17, -4.6], [20.5, 1], [15, 6.6], [5, 7.2], [-3, 5.4]]), true, 0.5, 0.5), skin);
  if (kind === 'point') {
    s += sk([[3, 5.5], [15, 8.5]], 6, sd) + ellipse(15, 3.8 * k, 5, 4.4, sd) + sk([[12, -3.4], [33, -5.2]], 5.4);
  } else {
    s += sk([[14, -3], [25, -1.6], [14, 0.8], [25, 5], [12, 4.6], [21, 11]], 5.1) + sk([[3, 5.5], [13, 12.5]], 5.6, sd);
  }
  return g(s, { transform: 'translate(' + f(W[0]) + ' ' + f(W[1]) + ') rotate(' + f(ang) + ') scale(1.2)' });
}

/* a shoe, ankle at (0,0), the floor 12 below; dir = which way the toe points */
function shoe(A, dir, col, sole) {
  const P = (a) => a.map(p => [p[0] * dir, p[1]]);
  let s = path(sm(P([[-9, -6], [-10.5, 5], [-9.5, 11.5], [0, 13.4], [18, 13.4], [29, 11.6], [35, 7], [32, 1.5], [21, -0.5], [12, -2], [6, -7]]), true), col);
  s += path(sm(P([[-9.4, 10.6], [2, 12], [18, 12], [30, 10], [34, 7.2]]), false), 'none', { stroke: sole, 'stroke-width': 2.6, 'stroke-linecap': 'round' });
  return g(s, { transform: 'translate(' + f(A[0]) + ' ' + f(A[1]) + ')' });
}
function leg(H, Kn, A, pc, pw, hem, ls) {
  pw = pw || 1; hem = hem || 9.4;
  const T = lerp(H, Kn, 0.45), Cf = lerp(Kn, A, 0.3);
  const pts = [[H[0], H[1], 21 * pw], [Kn[0], Kn[1], 14.4 * pw], [Cf[0], Cf[1], 14.6 * pw], [A[0], A[1] + 1, hem * pw]];
  return limb(pts, pc, ls ? shade(pc, -7) : null, 0.1, 0.6);
}

/* torso geometry: sloped shoulders, a chest, a waist about 80 percent of the shoulders, flared hips; tilts make a natural pose */
function torsoGeo(o) {
  const sw = o.sw || 42, ww = sw * (o.waist || 0.8), hw = o.hw || sw * 0.86, tS = (o.shTilt || 0) * Math.PI / 180, tH = (o.hipTilt || 0) * Math.PI / 180, lean = o.lean || 0;
  const rp = (x, y, cy, a, dx) => [x * Math.cos(a) - (y - cy) * Math.sin(a) + dx, cy + x * Math.sin(a) + (y - cy) * Math.cos(a)];
  const sh = (x, y) => rp(x, y, -212, tS, lean), hp = (x, y) => rp(x, y, -140, tH, 0), wp = (x, y) => rp(x, y, -176, (tS + tH) / 2, lean / 2);
  const pts = [sh(-11, -225), sh(-sw * 0.55, -221), sh(-sw, -209), sh(-sw + 1.5, -190), wp(-ww, -166), hp(-hw, -142), hp(-hw + 1, -126), hp(0, -121), hp(hw - 1, -126), hp(hw, -142), wp(ww, -166), sh(sw - 1.5, -190), sh(sw, -209), sh(sw * 0.55, -221), sh(11, -225), sh(0, -222)];
  return { sw, ww, hw, sh, hp, wp, pts, d: sm(pts, true), SL: sh(-sw + 6.5, -203), SR: sh(sw - 6.5, -203), nb: sh(0, -222) };
}
function torsoShape(G, top, skin, neckline) {
  const id = 'tc-' + (++cid), sd = shade(top, -9);
  let s = '<clipPath id="' + id + '"><path d="' + G.d + '"/></clipPath>' + path(G.d, top);
  const inner = [G.sh(G.sw * 0.1, -226), G.sh(G.sw * 0.3, -208), G.wp(G.ww * 0.5, -178), G.wp(G.ww * 0.42, -160), G.hp(G.hw * 0.55, -140), G.hp(G.hw * 0.42, -116)];
  s += g(path(sm(inner, false) + 'L' + f(G.hw + 14) + ' -110L' + f(G.sw + 14) + ' -232Z', sd), { 'clip-path': 'url(#' + id + ')' });
  const nb = G.nb, x = nb[0], y = nb[1];
  if (neckline === 'v') {
    s += path(poly([[x - 12, y - 3], [x, y + 26], [x + 12, y - 3]]), skin) + path(poly([[x + 12, y - 3], [x, y + 26], [x + 4, y + 8]]), shade(skin, -9));
    s += stroke('M' + f(x - 13) + ' ' + f(y - 3) + 'L' + f(x) + ' ' + f(y + 27) + 'L' + f(x + 13) + ' ' + f(y - 3), shade(top, -13), 3);
  } else if (neckline === 'collar') {
    s += path(poly([[x - 12, y - 3], [x, y + 14], [x + 12, y - 3]]), skin);
    s += path(poly([[x - 14, y - 4], [x - 1, y + 17], [x - 3, y + 4], [x - 17, y - 2]]), shade(top, 9)) + path(poly([[x + 14, y - 4], [x + 1, y + 17], [x + 3, y + 4], [x + 17, y - 2]]), shade(top, -10));
    s += stroke('M' + f(x) + ' ' + f(y + 17) + 'L' + f(x) + ' ' + f(y + 60), shade(top, -12), 1.8, { opacity: 0.7 });
  } else {
    s += path('M' + f(x - 12) + ' ' + f(y - 3) + 'Q' + f(x) + ' ' + f(y + 15) + ' ' + f(x + 12) + ' ' + f(y - 3) + 'Z', skin) + stroke('M' + f(x - 13) + ' ' + f(y - 3) + 'Q' + f(x) + ' ' + f(y + 17) + ' ' + f(x + 13) + ' ' + f(y - 3), shade(top, -12), 3);
  }
  return s;
}

function armShape(S, E, W, o, side, top, skin) {
  const B = lerp(S, E, 0.36), F = lerp(E, W, 0.28), skinD = shade(skin, -9);
  const pts = [[S[0], S[1], 11.5], [B[0], B[1], 13], [E[0], E[1], 9], [F[0], F[1], 9.6], [W[0], W[1], 5.6]];
  let s = path(limbD(pts, 0.9, 0.5), skin) + path(shadeD(pts.slice(2), 0.9, 0.5), skinD);
  s += hand(W, Math.atan2(W[1] - E[1], W[0] - E[0]) * 180 / Math.PI, o.hand || 'relaxed', skin, side);
  const sl = S[0] > 0 ? shade(top, -4) : top, sleeve = o.sleeve || 'short';
  if (sleeve !== 'none') {
    const m = lerp(S, E, 0.64);
    let sp = [[S[0], S[1], 13.2], [B[0], B[1], 15]];
    if (sleeve === 'short') sp.push([m[0], m[1], 13.4]);
    else { sp.push([E[0], E[1], 10.8]); if (sleeve === 'long') { const f2 = lerp(E, W, 0.5); sp.push([f2[0], f2[1], 9.4]); } }
    s += limb(sp, sl, shade(top, -8), 0.05, 0.7);
  }
  return s;
}

/* hair and head in head space (centre 0,0, about 46 wide and 52 tall) */
const HEAD = [[0, -26], [14, -23], [22, -10], [23, 5], [15, 19], [6, 25.5], [0, 26.5], [-6, 25.5], [-15, 19], [-23, 5], [-22, -10], [-14, -23]];
function headParts(o, skin, hair) {
  const hl = shade(hair, 13), sd = shade(hair, -6);
  let back = '', front = '', st = o.hairStyle || 'short';
  if (st === 'long') {
    back += path(sm([[0, -32], [-17, -27], [-25, -10], [-28, 14], [-31, 40], [-24, 56], [-8, 54], [0, 48], [8, 54], [24, 56], [31, 40], [28, 14], [25, -10], [17, -27]], true), hair);
    back += path(sm([[14, -26], [25, -10], [28, 14], [31, 40], [24, 56], [8, 54], [16, 36], [19, 10], [16, -10]], true), sd);
    front += path(sm([[-24, 6], [-27, -12], [-18, -26], [0, -31], [17, -27], [26, -13], [24, 6], [21, -8], [12, -17], [2, -15], [-9, -18], [-19, -4]], true), hair);
  } else if (st === 'bun') {
    back += circle(0, -37, 11.5, hair) + circle(-3, -40, 5, hl, { opacity: 0.5 }) + path(sm([[-11, -30], [0, -26], [11, -30]], false) + 'L11 -30Z', hair);
    front += path(sm([[-23.5, 0], [-24, -14], [-16, -26], [0, -30], [16, -26], [24, -14], [23.5, 0], [20, -9], [10, -17], [0, -18], [-10, -17], [-20, -9]], true), hair);
  } else if (st === 'pony') {
    back += path(limbD([[-17, -18, 5], [-30, -14, 7.4], [-38, 4, 7.8], [-35, 28, 6], [-28, 42, 2.4]], 0.9, 0.5), hair) + ellipse(-19, -18, 3.6, 5.5, '#ff7a59', { transform: 'rotate(-40 -19 -18)' });
    front += path(sm([[-23.5, 0], [-25, -14], [-16, -26], [0, -31], [16, -27], [25, -14], [23.5, 0], [21, -8], [12, -16], [0, -17], [-12, -15], [-20, -8]], true), hair);
  } else if (st === 'swept') {
    front += path(sm([[-24, -3], [-26, -16], [-19, -28], [-5, -35], [11, -35], [22, -29], [27, -17], [25, -5], [22, -14], [13, -19], [0, -17], [-10, -12], [-19, -4]], true), hair);
  } else {
    front += path(sm([[-23.5, -3], [-25, -16], [-17, -28], [0, -33], [16, -29], [25, -16], [24, -3], [20, -11], [10, -17], [-4, -17], [-14, -12], [-21, -5]], true), hair);
  }
  const face = path(sm(HEAD, true), skin) + path(sm([[15, -22], [23.5, -2], [14, 19], [0, 26.5], [10, 19], [18, -2]], true), shade(skin, -9));
  const ears = ellipse(-23.5, 2, 3.4, 5.2, shade(skin, -4)) + ellipse(23.5, 2, 3.4, 5.2, shade(skin, -10));
  let extra = '';
  if (o.headset) {
    extra += stroke(sm([[-27, -2], [-28, -20], [-13, -37], [8, -38], [23, -31], [28, -14], [28, -2]], false), '#2b3346', 4.6);
    extra += R(-33, -13, 9.5, 24, 4.7, '#ff7a59') + R(23.5, -13, 9.5, 24, 4.7, '#f0583a');
    extra += stroke('M28 12Q28 32 9 33.5', '#2b3346', 2.6) + circle(6, 33.5, 4.4, '#ff7a59');
  }
  return { back, face: ears + face, front: front + extra };
}

/* the head, neck, torso and arms (everything above the hips). o: skin, top, hair, hairStyle, neckline, sw, lean, shTilt, hipTilt, headTilt, armL / armR { el, wr, hand, side, sleeve } */
function upper(o) {
  const skin = o.skin || C.sk, hair = o.hair || C.ink, G = torsoGeo(o), top = o.top;
  const hc = [(o.lean || 0) * 1.05 + (o.headDx || 0), -262 + (o.headDy || 0)], ht = o.headTilt || 0;
  const hp = headParts(o, skin, hair), skinD = shade(skin, -10), nx = hc[0];
  const hg = (body) => g(body, { transform: 'translate(' + f(hc[0]) + ' ' + f(hc[1]) + ') rotate(' + f(ht) + ')' });
  let pre = hg(hp.back);
  pre += path(sm([[nx - 9, -248], [nx - 9.5, -236], [G.nb[0] - 17, -217], [G.nb[0] + 17, -217], [nx + 9.5, -236], [nx + 9, -248]], true, 0.4), skin);
  pre += path(sm([[nx - 10, -244], [nx + 10, -244], [nx + 11, -230], [nx, -224], [nx - 11, -232]], true, 0.4), skinD);
  pre += torsoShape(G, top, skin, o.neckline);
  const aL = o.armL || { el: [-44, -156], wr: [-42, -104] }, aR = o.armR || { el: [44, -156], wr: [42, -104] };
  let post = '';
  post += armShape(G.SL, aL.el, aL.wr, aL, aL.side || 1, top, skin);
  post += armShape(G.SR, aR.el, aR.wr, aR, aR.side || -1, top, skin);
  post += hg(hp.face + hp.front);
  return { pre, post, G };
}
function person(o) {
  const U = upper(o), G = U.G, pw = o.pw || 1, hip = (side) => G.hp(side * G.hw * 0.45, -142);
  const hL = hip(-1), hR = hip(1), st = o.stance || 'L', pc = o.pants, sh = o.shoes || C.ink, sole = o.sole || C.w;
  const L = o.legs && o.legs.L || (st === 'L' ? { k: [-2, 66], a: [-5, -12] } : { k: [-14, 64], a: [-30, -12] });
  const R = o.legs && o.legs.R || (st === 'L' ? { k: [10, 63], a: [27, -12] } : { k: [3, 66], a: [6, -12] });
  const Ak = (h, d) => [h[0] + d.a[0], d.a[1]], Kk = (h, d) => [h[0] + d.k[0], h[1] + d.k[1]];
  const AL = Ak(hL, L), AR = Ak(hR, R);
  const lg = (h, d, A) => leg(h, Kk(h, d), A, pc, pw, o.hem, o.legShade !== false);
  let s = '';
  const legL = lg(hL, L, AL) + shoe(AL, -1, sh, sole), legR = lg(hR, R, AR) + shoe(AR, 1, sh, sole);
  s += st === 'L' ? legR + legL : legL + legR;
  s += U.pre + U.post;
  return g(s, { transform: 'translate(' + f(o.x) + ' ' + f(o.y) + ') scale(' + f(o.s || 0.8) + ')' });
}

/* seated cross-legged with a laptop on the lap, one hand on it and one arm up with a finger raised; origin = ground, middle */
function seated(x, y, sc) {
  const pc = C.sl, sh = '#3b4560';
  let b = ellipse(0, 2, 104, 9, C.ind, { opacity: 0.12 });
  const U = upper({ skin: C.sk, top: C.ind, hairStyle: 'swept', neckline: 'crew', sw: 43, lean: 3, shTilt: -3, hipTilt: 0, headTilt: -4, headDx: 3,
    armL: { el: [-75, -160], wr: [-82, -216], hand: 'point', side: 1, sleeve: 'short' }, armR: { el: [64, -156], wr: [34, -190], hand: 'relaxed', side: -1, sleeve: 'short' } });
  b += g(U.pre, { transform: 'translate(0 120)' });
  /* legs: thighs out to the knees, shins crossing in front, shoes peeking out */
  const legS = (H, Kn, A) => { const M = lerp(H, Kn, 0.5), N = lerp(Kn, A, 0.5); return limb([[Kn[0], Kn[1], 15.5], [N[0], N[1], 13.5], [A[0], A[1], 9.6]], pc, shade(pc, -7), 0.2, 0.9) + limb([[H[0], H[1], 22], [M[0], M[1], 21.5], [Kn[0], Kn[1], 16]], pc, shade(pc, -7), 0.9, 0.9); };
  b += legS([14, -26], [88, -50], [-30, -12]) + shoe([-30, -12], -1, sh, C.w);
  b += legS([-14, -26], [-88, -50], [34, -13]) + shoe([34, -13], 1, shade(sh, -4), C.w);
  /* laptop on the lap, lid towards us */
  b += R(-34, -84, 84, 54, 6, C.sl) + R(-34, -84, 84, 5, 2.5, '#3b4560') + circle(8, -57, 3.6, C.w, { opacity: 0.9 }) + R(-40, -33, 96, 7, 3.5, '#3b4560');
  b += g(U.post, { transform: 'translate(0 120)' });
  return g(b, { transform: 'translate(' + f(x) + ' ' + f(y) + ') scale(' + f(sc) + ')' });
}

function laptopFront(x, y, w, h) {
  return R(x - 16, y + h - 2, w + 32, 14, 6, C.cs) + R(x - 16, y + h - 2, w + 32, 5, 2.5, C.lg) + R(x + w / 2 - 20, y + h - 2, 40, 5, [0, 0, 5, 5], C.gr) +
    R(x, y, w, h, 9, C.sl) + R(x + 6, y + 6, w - 12, h - 12, 4, '#f8fafc');
}

const items = [];
const add = (id, title, tags, body) => items.push({ id: 'gx-sonnet-v2-' + id, title, tags, svg: svg(0, 0, body, '0 0 600 440') });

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
  for (let i = 0; i < 3; i++) b += line(162, 108 + i * 34, 334, 108 + i * 34, C.lg, 1.4);
  const hs = [30, 44, 38, 58, 52, 74, 68, 98];
  hs.forEach((h, i) => { b += R(163 + i * 21, 212 - h, 14, h, 4, i > 5 ? C.ind : C.lt); });
  b += stroke('M170 188Q196 170 216 176T258 148T300 134T328 108', C.co, 3.4) + circle(328, 108, 5, C.co);
  b += R(354, 72, 92, 76, 8, C.w) + ring(392, 110, 19, 9, 0.66, C.ind, C.lt) + R(418, 96, 24, 5, 2.5, C.cs) + R(418, 108, 18, 5, 2.5, C.lg);
  b += R(354, 156, 92, 76, 8, C.w);
  const av = [C.co, C.ind, C.lt];
  for (let i = 0; i < 3; i++) b += circle(370, 174 + i * 22, 6.5, av[i]) + R(384, 171 + i * 22, 50 - i * 8, 5, 2.5, C.cs);
  /* floating cards */
  b += card(14, 56, 116, 54) + circle(44, 83, 17, C.w) + circle(44, 83, 14, C.co) + circle(66, 83, 17, C.w) + circle(66, 83, 14, C.ind) + circle(88, 83, 17, C.w) + circle(88, 83, 14, C.lt);
  b += circle(44, 79, 4.5, C.w) + path('M36 91Q44 84 52 91Z', C.w) + circle(66, 79, 4.5, C.w) + path('M58 91Q66 84 74 91Z', C.w);
  b += path('M506 108L498 128L526 108Z', C.ind) + R(486, 52, 94, 58, 18, C.ind) + R(486, 52, 94, 14, 9, C.w, { opacity: 0.12 }) + circle(512, 82, 5, C.w) + circle(533, 82, 5, C.w) + circle(554, 82, 5, C.w, { opacity: 0.6 });
  /* people */
  b += person({ x: 168, y: 412, s: 0.8, legShade: false, top: C.co, pants: C.sl, hairStyle: 'long', sw: 37, hw: 35, stance: 'L', hipTilt: 3, shTilt: -3, lean: -2, headTilt: -3, armL: { el: [-62, -168], wr: [-34, -141], hand: 'relaxed', side: -1 }, armR: { el: [42, -154], wr: [40, -102], hand: 'relaxed' } });
  b += person({ x: 300, y: 414, s: 0.8, legShade: false, top: C.ind, neckline: 'collar', pants: C.ink, shoes: '#3b4560', hairStyle: 'swept', sw: 45, stance: 'R', hipTilt: -3, shTilt: 3, headTilt: 5, headDx: 3, armL: { el: [-56, -158], wr: [-32, -132], hand: 'relaxed', sleeve: 'elbow' }, armR: { el: [80, -194], wr: [99, -246], hand: 'point', side: -1, sleeve: 'elbow' } });
  b += person({ x: 432, y: 412, s: 0.8, legShade: false, skin: C.sk2, top: C.lt, neckline: 'v', pants: C.sl, hairStyle: 'bun', sw: 38, hw: 37, stance: 'R', hipTilt: -3, shTilt: 3, lean: 2, headTilt: 4, armL: { el: [-44, -152], wr: [-40, -100], hand: 'relaxed', side: 1 }, armR: { el: [50, -162], wr: [22, -138], hand: 'relaxed', side: -1 } });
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
  b += person({ x: 528, y: 414, s: 0.8, top: C.mid, neckline: 'collar', pants: C.sl, hairStyle: 'short', sw: 44, stance: 'R', hipTilt: -3, shTilt: 3, headTilt: -4, headDx: -2, armL: { el: [-92, -187], wr: [-142, -177], hand: 'point', side: 1, sleeve: 'elbow' }, armR: { el: [48, -154], wr: [46, -102], hand: 'relaxed', sleeve: 'elbow' } });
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
  b += card(470, 22, 108, 92) + ring(524, 60, 22, 9, 0.75, C.ind, C.pale) + circle(524, 60, 9, C.co) + R(498, 94, 52, 6, 3, C.cs);
  b += path('M352 168L344 186L374 168Z', C.co) + R(338, 116, 140, 54, 18, C.co) + R(338, 116, 140, 14, 9, C.w, { opacity: 0.14 }) + R(356, 134, 72, 8, 4, C.w) + R(356, 149, 44, 7, 3.5, C.w, { opacity: 0.7 });
  b += path(softStar(454, 143, 4, 10, 4, -90, 0.2), C.w);
  b += person({ x: 470, y: 414, s: 0.8, top: C.co, pants: C.ink, shoes: C.sl, hairStyle: 'pony', sw: 37, hw: 36, stance: 'L', hipTilt: 3, shTilt: -3, headTilt: -4, armL: { el: [-84, -190], wr: [-134, -178], hand: 'point', side: 1 }, armR: { el: [44, -156], wr: [40, -102], hand: 'relaxed' } });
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
  const U = upper({ skin: C.sk, top: C.ind, neckline: 'collar', hairStyle: 'long', headset: true, sw: 40, shTilt: -2, headTilt: 3, headDx: 0,
    armL: { el: [-46, -160], wr: [-44, -112], hand: 'relaxed', sleeve: 'long' }, armR: { el: [46, -160], wr: [44, -112], hand: 'relaxed', sleeve: 'long' } });
  const a = g(U.pre + U.post, { transform: 'translate(470 633) scale(1.4)' });
  b += g(a, { 'clip-path': 'url(#clipdisc)' });
  add('support-chat', 'Customer support chat with a headset agent', 'saas customer support chat help desk agent headset rating stars live chat service messages', b);
})();

module.exports = { pack: { id: 'gfx-saas-sonnet-v2', title: 'SaaS samples (Sonnet v2)', group: 'design', tags: 'saas' }, items };
