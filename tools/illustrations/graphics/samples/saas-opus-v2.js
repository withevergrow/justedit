'use strict';
/* SaaS sample illustrations (Opus v2 style trial). Flat vector, light from the top left, no outlines, no text.
   People are built from organic filled shapes: every limb is one tapered outline made from a joint chain and a width
   profile (limb below), so arms have a bicep and a narrow wrist, legs have a thigh, knee, calf and ankle. */
const K = require('../kit');
const { f, svg, path, rect, circle, ellipse, g, stroke, rrect, smooth, shade, rad } = K;

const C = {
  ind: '#4f46e5', indD: '#3730a3', indM: '#6366f1', indL: '#a5b4fc', blob: '#e0e7ff', pale: '#eef2ff',
  coral: '#ff7a59', coralD: '#f0583a', ink: '#1e2433', slate: '#2b3346', grey: '#94a3b8', lgrey: '#e2e8f0',
  panel: '#f1f5f9', cool: '#cbd5e1', wh: '#ffffff', skin: '#f6c3a0', skinD: '#b97a58', hair: '#1e2433'
};

/* ---------------------------------------------------------------- small geometry */
const add2 = (a, b) => [a[0] + b[0], a[1] + b[1]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
const mul = (a, s) => [a[0] * s, a[1] * s];
const norm = (a) => { const l = Math.hypot(a[0], a[1]) || 1; return [a[0] / l, a[1] / l]; };
const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
/* a compact closed Catmull-Rom path: relative cubic segments, numbers packed (keeps people well under the size budget) */
const n1 = (v) => { let t = f(v); if (t.startsWith('0.')) t = t.slice(1); else if (t.startsWith('-0.')) t = '-' + t.slice(2); return t; };
const pack = (nums) => nums.map(n1).reduce((acc, t, i) => acc + (i && !t.startsWith('-') ? ' ' : '') + t, '');
function csmooth(p, q) {
  const n = p.length, get = (i) => p[(i + n) % n];
  const r = q ? (v) => Math.round(v) : (v) => Math.round(v * 10) / 10;
  let cur = [r(p[0][0]), r(p[0][1])], d = 'M' + pack(cur) + 'c';
  const seg = [];
  for (let i = 0; i < n; i++) {
    const p0 = get(i - 1), p1 = get(i), p2 = get(i + 1), p3 = get(i + 2);
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6], c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    const e = [r(p2[0]), r(p2[1])];
    seg.push(r(c1[0] - cur[0]), r(c1[1] - cur[1]), r(c2[0] - cur[0]), r(c2[1] - cur[1]), r(e[0] - cur[0]), r(e[1] - cur[1]));
    cur = e;
  }
  return d + pack(seg) + 'z';
}
const blob = (pts, fill, a, q) => path(csmooth(pts, q), fill, a);
const blobI = (pts, fill, a) => blob(pts, fill, a, true);
const T = (x, y, s, extra) => 'translate(' + f(x) + ' ' + f(y) + ')' + (s && s !== 1 ? ' scale(' + f(s) + ')' : '') + (extra || '');
const clipDef = (id, d) => '<clipPath id="' + id + '"><path d="' + d + '"/></clipPath>';
const defs = (s) => '<defs>' + s + '</defs>';

/* one closed organic outline along a joint chain. segs[i] = [[t, width], ...] along segment i (t 0..1).
   Bends get a rounded outer corner and a limited inner miter, so an elbow or knee reads as a joint, not a kink. */
function limbPts(J, segs, capA, capB) {
  const L = [], R = [], n = J.length - 1;
  for (let i = 0; i < n; i++) {
    const a = J[i], b = J[i + 1], d = norm(sub(b, a)), nn = [-d[1], d[0]];
    for (const [t, w] of segs[i]) {
      if (t === 0 && i > 0) continue;
      if (t === 1 && i < n - 1) {
        const d2 = norm(sub(J[i + 2], b)), n2 = [-d2[1], d2[0]];
        const m = norm(add2(nn, n2)), c = Math.max(0.3, m[0] * nn[0] + m[1] * nn[1]);
        const cross = d[0] * d2[1] - d[1] * d2[0];
        const inner = Math.min(w / 2 / c, w * 0.7), outer = w / 2 * 1.04;
        const li = cross > 0 ? inner : outer, ri = cross > 0 ? outer : inner;
        L.push(add2(b, mul(m, li))); R.push(sub(b, mul(m, ri)));
      } else {
        const p = lerp(a, b, t); L.push(add2(p, mul(nn, w / 2))); R.push(sub(p, mul(nn, w / 2)));
      }
    }
  }
  const d0 = norm(sub(J[1], J[0])), dn = norm(sub(J[n], J[n - 1]));
  const w0 = segs[0][0][1], wn = segs[n - 1][segs[n - 1].length - 1][1];
  const out = L.slice();
  if (capB) out.push(add2(J[n], mul(dn, wn / 2 * capB)));
  out.push(...R.reverse());
  if (capA) out.push(sub(J[0], mul(d0, w0 / 2 * capA)));
  return out;
}
const limb = (J, segs, fill, capA, capB, q) => blob(limbPts(J, segs, capA == null ? 0.9 : capA, capB == null ? 0.9 : capB), fill, null, q);

/* ---------------------------------------------------------------- hands and feet */
/* local frame: wrist at 0,0, the hand points along +x, the thumb on the -y side (flip mirrors it) */
function hand(W, ang, kind, skin, flip, s) {
  const sk = skin, dk = shade(skin, -12);
  const hint = (d) => stroke(d, shade(skin, -5), 0.7);
  let b = '';
  if (kind === 'point') {
    b += blob([[9, -7.4], [27, -7], [30, -4.8], [27.5, -2.6], [9, -2.2]], sk);                          /* index finger */
    b += blob([[-1, -5.5], [8, -7], [14, -6.5], [18.5, -3], [19, 2.5], [15, 7], [8, 7.5], [-1, 5.5]], sk); /* fist */
    b += hint('M13.5 0.4L18.5 0.9M12.5 4L17 4.6');
    b += blob([[4, -4.6], [11, -5.6], [15.5, -4.4], [13, -2.4], [6, -2]], shade(skin, -6));                          /* thumb across */
  } else if (kind === 'open') {
    b += blob([[3, -5], [9, -10], [14, -13], [16, -10.5], [9, -3.5]], sk);
    b += blob([[-1, -5.5], [8, -6.5], [17, -6.6], [25, -5.6], [27.2, -2.6], [26, 1], [22, 5], [12, 7], [-1, 5.5]], sk);
    b += hint('M15 -2.6L25 -2.2M14 1.2L23 2.4');
  } else { /* relaxed: fingers loosely together, tips curling in */
    b += blob([[-1, -5.5], [8, -7], [15, -6.6], [21, -5], [23, -1.5], [22, 3], [18, 6.6], [10, 7.5], [-1, 5.5]], sk);
    b += hint('M14 -2.2L22 -1.8M13 1.6L20.6 2.6');
    b += blob([[3, -5], [10, -9.2], [15, -9.8], [15.2, -7.4], [9, -4]], sk);
  }
  return g(b, { transform: T(W[0], W[1], s || 1.3) + ' rotate(' + f(ang) + ')' + (flip ? ' scale(1 -1)' : '') });
}
/* a shoe on the ground: heel at x, toe pointing dir (1 right, -1 left), sole at y */
function shoe(x, y, dir, col, sole) {
  const P = (pts) => pts.map(p => [x + p[0] * dir, y + p[1]]);
  return blob(P([[-8, -12], [1, -14.5], [8, -11], [17, -7.5], [23, -3.5], [23.5, 0.5], [12, 1.5], [-9, 1.5], [-10.5, -5]]), col) +
    path(K.poly(P([[-10.4, -2], [23.8, -2], [23.4, 1.5], [-9, 1.5]])), sole);
}

/* ---------------------------------------------------------------- body */
const BODY = {
  m: { sw: 45, ch: 41, ww: 34, hw: 37, nk: 12, arm: 1, leg: 1 },
  f: { sw: 39, ch: 35, ww: 28, hw: 38, nk: 10.5, arm: 0.86, leg: 0.94 },
  b: { sw: 50, ch: 47, ww: 44, hw: 44, nk: 13.5, arm: 1.12, leg: 1.1 }
};
const yS = -218, yW = -162, yH = -134;

/* hair in head-local coordinates (head centre 0,0; the head is 47 wide and 52 tall) */
function hair(style, c) {
  const hi = '#2b3346';
  const back = { swept: '', short: '', bun: circle(3, -33, 11.5, c), pony: blob([[10, -27], [24, -25], [33, -11], [36, 9], [33, 30], [27, 40], [25, 22], [24, 2], [17, -12]], c),
    long: blob([[-24, -12], [-28, 8], [-29, 30], [-27, 50], [-16, 46], [-10, 30], [10, 30], [16, 46], [27, 50], [29, 30], [28, 8], [24, -12]], c),
    curly: blob(Array.from({ length: 26 }, (_, i) => K.polar(0, -9, i % 2 ? 27.5 : 31.5, i * 360 / 26)), c) }[style];
  const front = {
    swept: [[-23, -1], [-25.5, -13], [-21, -26], [-9, -34], [5, -36], [18, -34], [30, -31], [27, -22], [27.5, -11], [24.5, -3], [21.5, -9], [15, -16], [4, -18], [-7, -16], [-16, -11], [-20.5, -4]],
    short: [[-23, -3], [-24, -15], [-18, -26], [-6, -31], [8, -31], [19, -26], [24, -15], [23.5, -3], [21, -11], [12, -18], [0, -19], [-12, -17], [-20.5, -10]],
    bun: [[-23.5, 0], [-24.5, -13], [-17, -25], [-4, -30], [10, -29], [20, -23], [24.5, -12], [23.5, 0], [21, -9], [10, -17], [-2, -15], [-14, -12], [-21, -6]],
    pony: [[-23.5, 0], [-24.5, -13], [-17, -25], [-4, -30], [10, -29], [20, -23], [24.5, -12], [23.5, 0], [21, -9], [10, -17], [-2, -15], [-14, -12], [-21, -6]],
    long: [[-24, 6], [-25.5, -12], [-19, -26], [-6, -31], [9, -30], [20, -24], [25.5, -12], [25, 8], [23, 10], [21, -6], [13, -15], [3, -18], [-4, -14], [-13, -11], [-21, -3], [-22, 10]],
    curly: [[-24, -2], [-25, -15], [-18, -27], [-5, -32], [9, -31], [20, -26], [25, -15], [24, -2], [21, -11], [12, -16], [0, -17], [-12, -15], [-21, -9]]
  }[style];
  const shine = { swept: [[-12, -29], [2, -32], [14, -31], [4, -27], [-6, -24]], short: [[-12, -25], [0, -28], [10, -26], [0, -23.5]],
    bun: [[-12, -24], [0, -27], [8, -25.5], [-2, -22]], pony: [[-12, -24], [0, -27], [8, -25.5], [-2, -22]],
    long: [[-14, -24], [-3, -28], [6, -27], [-5, -22]], curly: [[-12, -26], [0, -29], [10, -27], [0, -24]] }[style];
  return { back, front: blob(front, c) + blob(shine, hi) };
}

/* the upper body in standing-local coordinates (feet at 0, head top near -288). Returns parts so poses can layer them. */
function upper(o) {
  const B = BODY[o.body || 'm'];
  const skin = o.skin || C.skin, skD = shade(skin, -8), shirt = o.shirt || C.ind, shirtD = o.shirtD || shade(shirt, -12);
  const tS = Math.tan(rad(o.sTilt || 0)), tH = Math.tan(rad(o.hTilt || 0));
  const warp = (p) => {
    const ws = clamp((yW - p[1]) / (yW - yS), 0, 1.4), wh = clamp((p[1] - yW) / (yH - yW), 0, 1.6);
    return [p[0] + (o.shift || 0) * wh + (o.lean || 0) * ws, p[1] + p[0] * (tS * ws + tH * wh)];
  };
  const side = [[-B.nk, yS - 3], [-B.sw * 0.62, yS + 1], [-B.sw + 4, yS + 8], [-B.sw, yS + 21], [-B.ch - 1, yS + 42],
    [-B.ww, yW], [-B.hw - 1, yH + 2], [-B.hw - 0.5, yH + 13]];
  const tp = side.concat([[0, yH + 15]], side.slice().reverse().map(p => [-p[0], p[1]]), [[0, yS + 1]]).map(warp);
  const td = csmooth(tp, true);
  const id = o.id;
  const SL = warp([-B.sw + 11, yS + 17]), SR = warp([B.sw - 11, yS + 17]);
  const neckBase = warp([0, yS]);
  const hc = add2(neckBase, [(o.lean || 0) * 0.3, -36]);
  /* torso with the shade on the right, a soft fold under the chest */
  let torso = defs(clipDef(id + '-t', td)) + path(td, shirt) +
    g(ellipse(B.sw + 16, -168, 36, 74, shirtD), { 'clip-path': 'url(#' + id + '-t)' });
  /* neck: a short trapezoid flaring into the shoulders, in the shade of the jaw */
  const nb = neckBase, nk = B.nk * 0.82;
  const neck = path('M' + f(nb[0] - nk) + ' ' + f(hc[1] + 16) + 'L' + f(nb[0] + nk) + ' ' + f(hc[1] + 16) + 'Q' + f(nb[0] + nk + 1) + ' ' + f(nb[1] - 4) + ' ' + f(nb[0] + B.nk + 4) + ' ' + f(nb[1] + 1) +
    'L' + f(nb[0] - B.nk - 4) + ' ' + f(nb[1] + 1) + 'Q' + f(nb[0] - nk - 1) + ' ' + f(nb[1] - 4) + ' ' + f(nb[0] - nk) + ' ' + f(hc[1] + 16) + 'Z', skD);
  let collar = '';
  if (o.collar === 'v') collar = path('M' + f(nb[0] - B.nk - 2) + ' ' + f(nb[1] - 1) + 'Q' + f(nb[0]) + ' ' + f(nb[1] + 2) + ' ' + f(nb[0] + B.nk + 2) + ' ' + f(nb[1] - 1) + 'L' + f(nb[0]) + ' ' + f(nb[1] + 20) + 'Z', skD);
  else if (o.collar === 'polo') collar = path('M' + f(nb[0] - B.nk - 3) + ' ' + f(nb[1] - 2) + 'L' + f(nb[0]) + ' ' + f(nb[1] + 9) + 'L' + f(nb[0] - 5) + ' ' + f(nb[1] + 14) + 'Z', o.collarC || C.wh) +
    path('M' + f(nb[0] + B.nk + 3) + ' ' + f(nb[1] - 2) + 'L' + f(nb[0]) + ' ' + f(nb[1] + 9) + 'L' + f(nb[0] + 5) + ' ' + f(nb[1] + 14) + 'Z', o.collarC ? shade(o.collarC, -8) : C.lgrey);
  else collar = path('M' + f(nb[0] - B.nk - 3) + ' ' + f(nb[1] - 1) + 'Q' + f(nb[0]) + ' ' + f(nb[1] + 12) + ' ' + f(nb[0] + B.nk + 3) + ' ' + f(nb[1] - 1) + 'Q' + f(nb[0]) + ' ' + f(nb[1] + 6) + ' ' + f(nb[0] - B.nk - 3) + ' ' + f(nb[1] - 1) + 'Z', shirtD);
  /* head: oval with cheekbones, jaw and chin; small ears; hair volume */
  const H = hair(o.hair || 'swept', o.hairC || C.hair);
  const hd = csmooth([[0, -26], [13, -24.5], [21, -16], [23.5, -4], [21.5, 7], [16, 16.5], [8, 23.5], [0, 26], [-8, 23.5], [-16, 16.5], [-21.5, 7], [-23.5, -4], [-21, -16], [-13, -24.5]], true);
  const head = g(ellipse(-22.5, 1, 4, 6, skin) + ellipse(22.5, 1, 4, 6, skD) + path(hd, skin) + blob([[19, -14], [23.4, -4], [21.5, 7], [16, 16.5], [8, 23.4], [13.5, 12], [16.5, -1]], skD, { opacity: 0.5 }) + H.front,
  { transform: T(hc[0], hc[1]) + (o.headTilt ? ' rotate(' + f(o.headTilt) + ')' : '') });
  const hairBack = H.back ? g(H.back, { transform: T(hc[0], hc[1]) + (o.headTilt ? ' rotate(' + f(o.headTilt) + ')' : '') }) : '';
  /* arms */
  const k = B.arm;
  const armSegs = [[[0, 21 * k], [0.32, 21.5 * k], [1, 14.5 * k]], [[0.25, 16 * k], [1, 10.5 * k]]];
  function arm(S, a, dark) {
    const J = [S, a.elbow, a.wrist];
    const sk = dark ? skD : skin, sh = dark ? shirtD : shirt;
    const sl = a.sleeve == null ? (o.sleeve == null ? 0.5 : o.sleeve) : a.sleeve;
    const se = lerp(S, a.elbow, sl);
    const ang = a.ang != null ? a.ang : Math.atan2(a.wrist[1] - a.elbow[1], a.wrist[0] - a.elbow[0]) * 180 / Math.PI;
    let s = limb(J, armSegs, sk, 0.5, 0.4);
    s += limb([sub(S, mul(norm(sub(a.elbow, S)), 2)), se], [[[0, 21 * k], [0.45, 23.5 * k], [1, 22 * k]]], sh, 1, 0.12);
    s += hand(a.wrist, ang, a.hand || 'relaxed', sk, a.flip, a.hs);
    return s;
  }
  const aL = o.armL || { elbow: add2(SL, [-5, 52]), wrist: add2(SL, [-3, 100]) };
  const aR = o.armR || { elbow: add2(SR, [5, 52]), wrist: add2(SR, [3, 100]), flip: true };
  return { torso, neck, collar, head, hairBack, armL: arm(SL, aL, false), armR: arm(SR, aR, true), SL, SR, aL, aR, warp, B };
}

function legsStanding(o, U) {
  const B = U.B, k = B.leg, pants = o.pants || C.slate, pantsD = o.pantsD || C.ink;
  const skin = o.skin || C.skin, skD = shade(skin, -8);
  const HL = U.warp([-B.hw * 0.48, yH]), HR = U.warp([B.hw * 0.48, yH]);
  const lL = o.legL || {}, lR = o.legR || {};
  const kL = lL.knee || [HL[0] - 2, -72], aLk = lL.ankle || [HL[0] - 4, -14];
  const kR = lR.knee || [HR[0] + 2, -72], aRk = lR.ankle || [HR[0] + 4, -14];
  const segs = [[[0, 38 * k], [0.35, 32 * k], [1, 20.5 * k]], [[0.3, 24 * k], [1, 13.5 * k]]];
  let s = '';
  const skirt = o.pants === 'skirt';
  const lc = skirt ? skin : pants, rc = skirt ? skD : pantsD;
  const seg2 = skirt ? [[[0, 30 * k], [0.4, 27 * k], [1, 20 * k]], [[0.3, 21 * k], [0.55, 18 * k], [1, 12.5 * k]]] : segs;
  s += limb([HR, kR, aRk], seg2, rc, 0.4, 0.3, true);
  s += limb([HL, kL, aLk], seg2, lc, 0.4, 0.3, true);
  /* seat: joins both legs under the shirt hem */
  const W = (p) => U.warp(p);
  if (!skirt) s += blobI([W([-B.ww + 3, -152]), W([B.ww - 3, -152]), W([B.hw - 2, -136]), W([B.hw * 0.6, -114]), W([0, -110]), W([-B.hw * 0.6, -114]), W([-B.hw + 2, -136])], pants);
  else {
    const sc = o.skirtC || C.indD;
    s += blobI([W([-B.hw + 2, -150]), W([B.hw - 2, -150]), W([B.hw + 8, -110]), W([B.hw + 12, -84]), W([0, -80]), W([-B.hw - 12, -84]), W([-B.hw - 8, -110])], sc);
  }
  const sc = o.shoeC || C.ink, so = o.soleC || C.wh;
  s += shoe(aRk[0] - 2, 0, 1, sc, so) + shoe(aLk[0] + 2, 0, -1, sc, so);
  return s;
}

/* a standing person: feet centred at (x, y), scale s, optionally mirrored */
function person(x, y, s, o) {
  const U = upper(o);
  const legs = legsStanding(o, U);
  const front = o.front || {};
  const body = (o.backArm === 'L' ? U.armL : '') + (o.backArm === 'R' ? U.armR : '') + legs + U.torso + U.collar + U.hairBack + U.neck + U.head +
    (o.backArm === 'L' ? '' : U.armL) + (o.backArm === 'R' ? '' : U.armR) + (o.extra || '');
  return K.groundShadow(x, y + 2, 62 * s, 7 * s, 0.08) + g(body, { transform: T(x, y, s) + (o.mirror ? ' scale(-1 1)' : '') });
}

/* ---------------------------------------------------------------- UI pieces */
const bar = (x, y, w, h, c) => path(rrect(x, y, w, h || 6, (h || 6) / 2), c || C.lgrey);
function card(x, y, w, h, r) { return path(rrect(x + 3, y + 5, w, h, r || 10), C.blob) + path(rrect(x, y, w, h, r || 10), C.wh); }
function checkDot(cx, cy, r, c) {
  return circle(cx, cy, r, c || C.ind) + stroke('M' + f(cx - r * 0.42) + ' ' + f(cy + r * 0.02) + 'L' + f(cx - r * 0.1) + ' ' + f(cy + r * 0.34) + 'L' + f(cx + r * 0.45) + ' ' + f(cy - r * 0.3), C.wh, r * 0.26);
}
function plant(x, y, s) {
  const leaf = (pts, c) => blob(pts, c);
  const b = leaf([[0, 0], [-14, -28], [-30, -62], [-22, -66], [-6, -36]], C.indM) + leaf([[0, 0], [6, -40], [4, -84], [12, -86], [16, -44]], C.ind) +
    leaf([[2, 0], [20, -26], [40, -50], [44, -44], [26, -18]], C.indD) + leaf([[0, 0], [-24, -16], [-44, -26], [-42, -20], [-20, -4]], C.ind) +
    path('M-20 0L20 0L15 42Q14 46 10 46L-10 46Q-14 46 -15 42Z', C.coral) + path('M4 0L20 0L15 42Q14 46 10 46L2 46Z', C.coralD) + path(rrect(-23, -4, 46, 9, 3), C.coralD);
  return g(b, { transform: T(x, y, s) });
}
function donut(cx, cy, r, w, parts) {
  const L = 2 * Math.PI * r;
  let s = circle(cx, cy, r, 'none', { stroke: C.pale, 'stroke-width': w }), off = 0;
  for (const [frac, c] of parts) {
    s += circle(cx, cy, r, 'none', { stroke: c, 'stroke-width': w, 'stroke-dasharray': f(L * frac) + ' ' + f(L), transform: 'rotate(' + f(-90 + off * 360) + ' ' + f(cx) + ' ' + f(cy) + ')' });
    off += frac;
  }
  return s;
}
const bg = (pts) => blob(pts, C.blob);

/* ================================================================ 1. analytics dashboard */
function dashboard() {
  let s = bg([[70, 120], [190, 40], [360, 46], [520, 90], [580, 200], [560, 330], [470, 410], [260, 418], [90, 380], [36, 250]]);
  /* laptop */
  const lx = 52, ly = 66, lw = 300, lh = 190;
  s += path(rrect(lx, ly, lw, lh, 12), C.ink) + path(rrect(lx + 9, ly + 9, lw - 18, lh - 18, 4), C.wh);
  s += path(rrect(lx + 9, ly + 9, 52, lh - 18, [4, 0, 0, 4]), C.ind) + circle(lx + 26, ly + 28, 6, C.indL);
  for (let i = 0; i < 5; i++) s += bar(lx + 19, ly + 50 + i * 16, i === 1 ? 32 : 26, 5, i === 1 ? C.wh : C.indM);
  s += bar(lx + 74, ly + 20, 70, 6, C.cool) + circle(lx + lw - 26, ly + 23, 5, C.indL) + circle(lx + lw - 40, ly + 23, 5, C.coral);
  const kx = lx + 74;
  [[C.ind, 'up'], [C.coral, 'dn'], [C.indM, 'up']].forEach((k, i) => {
    const x = kx + i * 70;
    s += path(rrect(x, ly + 36, 62, 34, 6), C.panel) + circle(x + 12, ly + 53, 6, k[0]) + bar(x + 23, ly + 46, 30, 5, C.cool) + bar(x + 23, ly + 56, 20, 5, C.grey);
  });
  s += path(rrect(kx, ly + 80, 130, 92, 6), C.panel);
  const hs = [30, 46, 38, 60, 52, 72];
  hs.forEach((h, i) => { s += path(rrect(kx + 12 + i * 19, ly + 162 - h, 11, h, [3, 3, 0, 0]), i === 5 ? C.ind : (i % 2 ? C.indM : C.indL)); });
  s += path(rrect(kx + 138, ly + 80, 72, 92, 6), C.panel) + donut(kx + 174, ly + 116, 19, 9, [[0.55, C.ind], [0.25, C.coral], [0.12, C.indL]]) + bar(kx + 152, ly + 150, 44, 5, C.cool) + bar(kx + 158, ly + 160, 32, 5, C.lgrey);
  s += path('M' + f(lx - 22) + ' ' + f(ly + lh) + 'L' + f(lx + lw + 22) + ' ' + f(ly + lh) + 'L' + f(lx + lw + 12) + ' ' + f(ly + lh + 14) + 'Q' + f(lx + lw + 8) + ' ' + f(ly + lh + 18) + ' ' + f(lx + lw) + ' ' + f(ly + lh + 18) + 'L' + f(lx) + ' ' + f(ly + lh + 18) + 'Q' + f(lx - 8) + ' ' + f(ly + lh + 18) + ' ' + f(lx - 12) + ' ' + f(ly + lh + 14) + 'Z', C.cool);
  s += path(rrect(lx - 22, ly + lh, lw + 44, 6, 2), C.lgrey) + path(rrect(lx + lw / 2 - 26, ly + lh, 52, 5, [0, 0, 4, 4]), C.grey);
  /* floating cards */
  s += card(18, 116, 116, 66) + bar(30, 130, 50, 6, C.cool) + stroke('M30 168C44 166 50 150 62 156S80 168 92 150S112 142 120 138', C.ind, 3.2) + circle(120, 138, 4.5, C.coral);
  s += path(rrect(300, 30, 120, 40, 20), C.coral) + path(rrect(306, 36, 28, 28, 14), C.coralD) + stroke('M320 57V44M313 50L320 43L327 50', C.wh, 3.4) + bar(342, 42, 62, 6, C.wh) + bar(342, 54, 40, 6, '#ffd2c4');
  s += card(400, 104, 156, 74) + checkDot(422, 128, 11) + bar(440, 120, 90, 6, C.cool) + bar(440, 132, 60, 5, C.lgrey) + bar(414, 154, 128, 8, C.pale) + bar(414, 154, 92, 8, C.ind);
  s += plant(56, 372, 0.95);
  /* seated person, cross-legged with a laptop */
  s += seated(462, 424, 0.96);
  return s;
}

/* cross-legged on the ground, laptop on the lap, left hand raised with a finger up (reference pose) */
function seated(x, y, s) {
  const G = -100;  /* ground in standing-local coordinates: the hips sit 36 above it */
  const o = { id: 'sp', body: 'm', hair: 'swept', shirt: C.ind, shirtD: C.indD, sTilt: -3, sleeve: 0.55, lean: -2,
    armL: { elbow: [-70, -152], wrist: [-73, -203], ang: -93, hand: 'point', flip: false },
    armR: { elbow: [70, -150], wrist: [54, -128], ang: 205, hand: 'relaxed', flip: true, hs: 1.15 }, headTilt: -5 };
  const U = upper(o);
  const segs = [[[0, 42], [0.35, 38], [0.8, 29], [1, 27]], [[0.25, 26], [0.6, 22], [1, 15]]];
  let legs = '';
  /* back leg (viewer right): knee out to the right, the shin crosses under to the left, the foot shows on the left */
  legs += limb([[20, G - 38], [86, G - 30], [-64, G - 12]], segs, C.ink, 0.4, 0.4);
  legs += blob([[-46, G - 56], [46, G - 56], [56, G - 34], [22, G - 18], [-22, G - 18], [-56, G - 34]], C.slate);
  legs += limb([[-20, G - 38], [-86, G - 30], [60, G - 10]], segs, C.slate, 0.4, 0.4);
  const feet = shoe(-62, G, -1, C.ink, C.wh) + shoe(58, G + 1, 1, C.ink, C.wh);
  /* laptop seen from behind, resting on the thighs */
  const lap = path('M-54 ' + f(G - 30) + 'L52 ' + f(G - 30) + 'L48 ' + f(G - 21) + 'L-50 ' + f(G - 21) + 'Z', C.grey) +
    g(path(rrect(-48, G - 90, 94, 62, 6), C.slate) + path('M-40 ' + f(G - 90) + 'H40Q46 ' + f(G - 90) + ' 46 ' + f(G - 84) + 'V' + f(G - 34) + 'Q46 ' + f(G - 28) + ' 40 ' + f(G - 28) + 'H8Z', C.ink) +
      circle(-1, G - 59, 3.6, C.wh), { transform: 'rotate(-3 0 ' + f(G - 40) + ')' });
  const body = legs + U.torso + U.collar + U.hairBack + U.neck + U.head + U.armL + lap + U.armR + feet;
  return K.groundShadow(x, y + 1, 112 * s, 9 * s, 0.1) + g(body, { transform: T(x, y - G * s, s) });
}

/* ================================================================ 2. team around a big screen */
function teamScreen() {
  let s = bg([[60, 150], [150, 50], [320, 30], [500, 60], [575, 170], [560, 320], [470, 410], [300, 420], [110, 400], [36, 290]]);
  /* stand behind the screen */
  s += path('M292 236H308L312 404H288Z', C.grey) + stroke('M300 330L236 418M300 330L364 418', C.grey, 7);
  /* screen */
  s += path(rrect(112, 26, 376, 214, 12), C.ink) + path(rrect(124, 38, 352, 190, 5), C.wh);
  s += bar(140, 52, 80, 7, C.cool) + circle(452, 56, 5, C.coral) + circle(438, 56, 5, C.indL);
  s += path(rrect(140, 72, 220, 140, 6), C.panel);
  [40, 62, 50, 84, 70, 102].forEach((h, i) => { s += path(rrect(156 + i * 33, 196 - h, 18, h, [4, 4, 0, 0]), i % 2 ? C.ind : C.indL); });
  s += stroke('M165 150L198 132L231 140L264 108L297 116L330 84', C.coral, 3) + circle(330, 84, 5, C.coral);
  s += path(rrect(372, 72, 88, 66, 6), C.panel) + donut(398, 105, 15, 8, [[0.62, C.ind], [0.2, C.coral]]) + bar(422, 96, 28, 5, C.cool) + bar(422, 108, 20, 5, C.lgrey);
  s += path(rrect(372, 146, 88, 66, 6), C.panel) + circle(390, 168, 7, C.coral) + bar(402, 164, 44, 6, C.cool) + bar(386, 190, 60, 8, C.ind);
  /* cards */
  s += card(14, 58, 104, 50, 25);
  [C.coral, C.ind, C.indL].forEach((c, i) => { const cx = 40 + i * 22; s += circle(cx, 83, 15, C.wh) + circle(cx, 83, 13, c) + circle(cx, 79, 5, C.wh) + path('M' + f(cx - 8) + ' 92Q' + f(cx) + ' 82 ' + f(cx + 8) + ' 92Z', C.wh); });
  s += path(rrect(498, 52, 90, 52, 14), C.ind) + path('M516 100L512 120L534 102Z', C.ind) + [0, 1, 2].map(i => circle(527 + i * 16, 78, 5, C.wh)).join('');
  /* people */
  s += person(156, 426, 0.84, { id: 'tl', body: 'f', hair: 'long', shirt: C.coral, shirtD: C.coralD, pants: C.slate, pantsD: C.ink, collar: 'v', sTilt: 2, hTilt: -3, shift: -3,
    armL: { elbow: [-44, -160], wrist: [-14, -142], hand: 'relaxed', flip: false, ang: 10 },
    armR: { elbow: [42, -160], wrist: [12, -146], hand: 'relaxed', flip: true, ang: 175 },
    legL: { knee: [-16, -72], ankle: [-20, -14] }, legR: { knee: [26, -70], ankle: [34, -14] },
    extra: g(path(rrect(-26, -170, 52, 36, 4), C.indD) + path(rrect(-22, -166, 44, 28, 3), C.indL), { transform: 'rotate(-6 0 -150)' }) });
  s += person(302, 426, 0.88, { id: 'tm', body: 'm', hair: 'swept', shirt: C.ind, shirtD: C.indD, pants: C.ink, pantsD: '#161b28', sTilt: -4, hTilt: 3, shift: 4, headTilt: -6,
    armR: { elbow: [72, -244], wrist: [80, -296], hand: 'point', ang: -84, flip: true },
    legL: { knee: [-24, -70], ankle: [-30, -14] }, legR: { knee: [22, -72], ankle: [24, -14] } });
  s += person(452, 426, 0.84, { id: 'tr', body: 'b', hair: 'curly', skin: C.skinD, shirt: C.indL, shirtD: C.indM, pants: 'skirt', skirtC: C.slate, collar: 'crew', sTilt: 3, hTilt: -2, shift: -4,
    armR: { elbow: [54, -164], wrist: [46, -116], hand: 'relaxed', flip: true },
    armL: { elbow: [-60, -168], wrist: [-40, -126], hand: 'relaxed', ang: 60 },
    legL: { knee: [-18, -72], ankle: [-20, -14] }, legR: { knee: [24, -72], ankle: [26, -14] } });
  return s;
}

/* ================================================================ 3. cloud sync and security */
function cloudSync() {
  let s = bg([[50, 170], [130, 60], [300, 36], [470, 70], [570, 180], [560, 330], [440, 412], [240, 420], [80, 380], [30, 270]]);
  /* cloud */
  const cloud = (dx, dy, c) => path(rrect(104 + dx, 150 + dy, 284, 58, 29), c) + circle(178 + dx, 148 + dy, 44, c) + circle(250 + dx, 120 + dy, 60, c) + circle(326 + dx, 150 + dy, 42, c);
  s += cloud(8, 10, C.indM) + cloud(0, 0, C.indL) + ellipse(222, 86, 22, 9, C.pale, { transform: "rotate(-24 222 86)" }) + ellipse(160, 126, 14, 6, C.pale, { transform: "rotate(-30 160 126)" });

  /* shield */
  const sh = 'M246 96Q270 108 296 108V158Q296 200 246 222Q196 200 196 158V108Q222 108 246 96Z';
  s += path(sh, C.ind) + path('M246 96Q270 108 296 108V158Q296 200 246 222Z', C.indD) + stroke('M224 158L240 174L270 140', C.wh, 9);
  /* laptop and phone */
  s += path(rrect(56, 270, 170, 110, 8), C.ink) + path(rrect(64, 278, 154, 94, 3), C.wh) + path('M36 380H246L238 392H44Z', C.cool) + path(rrect(118, 380, 46, 4, 2), C.grey);
  s += checkDot(84, 300, 8) + bar(98, 296, 70, 6, C.cool) + checkDot(84, 324, 8) + bar(98, 320, 90, 6, C.cool) + checkDot(84, 348, 8, C.coral) + bar(98, 344, 54, 6, C.cool);
  s += path(rrect(300, 284, 62, 112, 11), C.ink) + path(rrect(305, 292, 52, 96, 6), C.wh) + bar(320, 288, 22, 3, C.slate);
  s += blob([[316, 324], [318, 314], [328, 310], [336, 304], [346, 310], [348, 320], [344, 326]], C.indL) + bar(314, 340, 34, 5, C.cool) + bar(314, 350, 24, 5, C.lgrey) + checkDot(331, 372, 8, C.coral);
  s += stroke('M226 290Q262 222 312 278', C.ind, 3, { 'stroke-dasharray': '1 8' }) + circle(266, 246, 14, C.wh) + stroke('M259 243A7.5 7.5 0 0 1 272 240M273 249A7.5 7.5 0 0 1 260 252', C.coral, 2.6) + path('M271 235L275 241L268 242Z', C.coral) + path('M261 257L257 251L264 250Z', C.coral);
  /* cards */
  s += card(22, 58, 120, 54) + checkDot(46, 85, 13) + bar(66, 76, 62, 6, C.cool) + bar(66, 88, 42, 5, C.lgrey);
  s += card(424, 46, 128, 56) + circle(450, 74, 15, C.coral) + path(rrect(443, 72, 14, 11, 2), C.wh) + stroke('M446 72V68A4 4 0 0 1 454 68V72', C.wh, 2.4) + bar(474, 64, 62, 6, C.cool) + bar(474, 77, 40, 5, C.lgrey);
  /* person pointing at the phone */
  s += person(492, 426, 0.9, { id: 'cp', body: 'm', hair: 'short', skin: C.skinD, shirt: C.coral, shirtD: C.coralD, pants: C.ink, pantsD: '#161b28', collar: 'polo', sTilt: 4, hTilt: -3, shift: 3, headTilt: 5, sleeve: 0.45,
    armL: { elbow: [-80, -186], wrist: [-122, -170], hand: 'point', ang: 166 },
    armR: { elbow: [48, -158], wrist: [44, -110], hand: 'relaxed', flip: true },
    legL: { knee: [-18, -72], ankle: [-22, -14] }, legR: { knee: [26, -70], ankle: [36, -14] } });
  return s;
}

/* ================================================================ 4. sign-up onboarding on a phone */
function onboarding() {
  let s = bg([[50, 200], [120, 70], [280, 30], [460, 60], [570, 170], [556, 330], [430, 412], [230, 420], [80, 380], [30, 290]]);
  /* phone */
  const px = 176, py = 22, pw = 162, ph = 396;
  s += path(rrect(px + 8, py + 8, pw, ph, 28), C.indL, { opacity: 0.6 }) + path(rrect(px, py, pw, ph, 28), C.ink) + path(rrect(px + 9, py + 12, pw - 18, ph - 24, 20), C.wh) + path(rrect(px + 56, py + 16, 50, 9, 4.5), C.ink);
  const cx = px + pw / 2;
  s += bar(px + 26, py + 42, 110, 7, C.pale) + bar(px + 26, py + 42, 70, 7, C.ind);
  s += circle(cx, py + 104, 34, C.pale) + circle(cx, py + 96, 13, C.indL) + path('M' + f(cx - 22) + ' ' + f(py + 128) + 'Q' + f(cx) + ' ' + f(py + 102) + ' ' + f(cx + 22) + ' ' + f(py + 128) + 'A34 34 0 0 1 ' + f(cx - 22) + ' ' + f(py + 128) + 'Z', C.indL) +
    circle(cx + 26, py + 128, 10, C.coral) + stroke('M' + f(cx + 26) + ' ' + f(py + 123) + 'V' + f(py + 133) + 'M' + f(cx + 21) + ' ' + f(py + 128) + 'H' + f(cx + 31), C.wh, 2.6);
  s += bar(cx - 50, py + 158, 100, 10, C.ink) + bar(cx - 36, py + 176, 72, 6, C.cool);
  [0, 1].forEach(i => { const y = py + 202 + i * 50; s += path(rrect(px + 24, y, pw - 48, 36, 8), C.wh, { stroke: i ? C.ind : C.cool, 'stroke-width': 2 }) + circle(px + 40, y + 18, 5, i ? C.ind : C.indL) + (i ? [0, 1, 2, 3, 4].map(j => circle(px + 56 + j * 11, y + 18, 3.5, C.ink)).join('') : bar(px + 52, y + 15, 62, 6, C.cool)); });
  s += path(rrect(px + 24, py + 306, pw - 48, 40, 10), C.ind) + path(rrect(px + 24, py + 326, pw - 48, 20, [0, 0, 10, 10]), C.indD, { opacity: 0.35 }) + stroke('M' + f(cx - 10) + ' ' + f(py + 326) + 'L' + f(cx - 2) + ' ' + f(py + 334) + 'L' + f(cx + 12) + ' ' + f(py + 318), C.wh, 4);
  s += bar(cx - 30, py + 362, 60, 5, C.cool);
  /* floating cards and bubble */
  s += card(30, 108, 124, 54) + checkDot(54, 135, 13) + bar(74, 124, 64, 6, C.cool) + bar(74, 136, 44, 5, C.lgrey);
  s += card(40, 246, 112, 92) + donut(96, 284, 22, 9, [[0.72, C.ind]]) + circle(96, 284, 6, C.coral) + bar(70, 318, 52, 6, C.cool);
  s += path(rrect(364, 52, 150, 66, 18), C.coral) + path('M386 114L380 138L408 116Z', C.coral) + path(rrect(364, 86, 150, 32, [0, 0, 18, 18]), C.coralD, { opacity: 0.35 }) +
    bar(384, 70, 84, 8, C.wh) + bar(384, 86, 56, 7, '#ffd2c4') + path(K.softStar(492, 78, 4, 11, 4, -90, 0.2), C.wh);
  /* person pointing at the phone */
  s += person(470, 426, 0.9, { id: 'op', body: 'f', hair: 'pony', shirt: C.ind, shirtD: C.indD, pants: C.slate, pantsD: C.ink, collar: 'crew', sTilt: -3, hTilt: 4, shift: -4, headTilt: -5, sleeve: 0.55,
    armL: { elbow: [-74, -222], wrist: [-116, -246], hand: 'point', ang: 198 },
    armR: { elbow: [44, -160], wrist: [40, -112], hand: 'relaxed', flip: true },
    legL: { knee: [-24, -72], ankle: [-32, -14] }, legR: { knee: [18, -72], ankle: [18, -14] } });
  return s;
}

/* ================================================================ 5. customer support chat */
function supportChat() {
  let s = bg([[60, 160], [150, 50], [330, 30], [500, 70], [578, 190], [560, 340], [440, 414], [240, 420], [80, 390], [30, 280]]);
  /* chat window */
  const wx = 30, wy = 34, ww = 330, wh = 376;
  s += path(rrect(wx + 6, wy + 8, ww, wh, 16), C.indL, { opacity: 0.55 }) + path(rrect(wx, wy, ww, wh, 16), C.wh) + path(rrect(wx, wy, ww, 62, [16, 16, 0, 0]), C.ind);
  s += circle(wx + 34, wy + 31, 17, C.indL) + circle(wx + 34, wy + 26, 6.5, C.wh) + path('M' + f(wx + 23) + ' ' + f(wy + 42) + 'Q' + f(wx + 34) + ' ' + f(wy + 30) + ' ' + f(wx + 45) + ' ' + f(wy + 42) + 'Q' + f(wx + 34) + ' ' + f(wy + 50) + ' ' + f(wx + 23) + ' ' + f(wy + 42) + 'Z', C.wh) + circle(wx + 47, wy + 43, 5, '#22c55e'.replace('#22c55e', C.coral));
  s += bar(wx + 62, wy + 22, 90, 7, C.wh) + bar(wx + 62, wy + 35, 56, 6, C.indL) + [0, 1, 2].map(i => circle(wx + ww - 46 + i * 11, wy + 31, 3.4, C.wh)).join('');
  const inB = (y, w) => path(rrect(wx + 20, y, w, 42, [14, 14, 14, 4]), C.panel) + bar(wx + 34, y + 12, w - 40, 6, C.cool) + bar(wx + 34, y + 24, (w - 40) * 0.6, 6, C.lgrey);
  const outB = (y, w) => path(rrect(wx + ww - 20 - w, y, w, 42, [14, 14, 4, 14]), C.ind) + bar(wx + ww - 6 - w, y + 12, w - 40, 6, C.wh) + bar(wx + ww - 6 - w, y + 24, (w - 40) * 0.55, 6, C.indL);
  s += inB(wy + 80, 170) + outB(wy + 132, 190) + inB(wy + 184, 150) + outB(wy + 236, 130);
  s += path(rrect(wx + 20, wy + 290, 62, 26, 13), C.panel) + [0, 1, 2].map(i => circle(wx + 37 + i * 14, wy + 303, 3.8, [C.grey, C.cool, C.lgrey][i])).join('');
  s += path(rrect(wx + 14, wy + wh - 50, ww - 28, 38, 19), C.panel) + bar(wx + 32, wy + wh - 34, 140, 6, C.cool) + circle(wx + ww - 33, wy + wh - 31, 16, C.coral) + path('M' + f(wx + ww - 40) + ' ' + f(wy + wh - 39) + 'L' + f(wx + ww - 24) + ' ' + f(wy + wh - 31) + 'L' + f(wx + ww - 40) + ' ' + f(wy + wh - 23) + 'L' + f(wx + ww - 37) + ' ' + f(wy + wh - 31) + 'Z', C.wh);
  /* rating card */
  s += card(384, 42, 196, 78);
  for (let i = 0; i < 5; i++) s += path(K.softStar(406 + i * 30, 70, 5, 11, 5, -90, 0.12), i < 4 ? C.coral : C.coralD);
  s += bar(398, 94, 100, 6, C.cool) + bar(504, 94, 48, 6, C.lgrey);
  /* agent bust in a circle */
  const bx = 478, by = 290, br = 104;
  const cd = K.circ(bx, by, br);
  s += path(cd, C.pale);
  const U = upper({ id: 'ag', body: 'f', hair: 'bun', shirt: C.ind, shirtD: C.indD, collar: 'polo', collarC: C.wh, headTilt: -4 });
  /* headset: band over the head, ear cups, a boom mic to the mouth */
  const hs = g(stroke('M-27 4C-30 -36 30 -40 27 2', C.slate, 5) + path(rrect(-31, -6, 11, 20, 5), C.slate) + path(rrect(20, -6, 11, 20, 5), C.ink) +
    stroke('M25 12C26 26 16 30 6 28', C.ink, 3) + circle(5, 28, 4, C.coral), { transform: T(0, -262) });
  const bust = U.torso + U.collar + U.hairBack + U.neck + U.head + hs;
  s += defs(clipDef('ag-c', K.circ(bx, by, br) + '')) + g(g(bust, { transform: T(bx, by + 390, 1.62) }), { 'clip-path': 'url(#ag-c)' });
  s += path(rrect(bx + 62, by - 92, 54, 30, 15), C.ind) + path('M' + f(bx + 72) + ' ' + f(by - 64) + 'L' + f(bx + 66) + ' ' + f(by - 52) + 'L' + f(bx + 84) + ' ' + f(by - 63) + 'Z', C.ind) +
    [0, 1, 2].map(i => circle(bx + 78 + i * 11, by - 77, 3.4, C.wh)).join('');
  return s;
}

const VB = '0 0 600 440';
const items = [
  { id: 'gx-opus-v2-dashboard', title: 'Analytics dashboard with a person on a laptop', tags: 'saas analytics dashboard laptop chart kpi report person working remote data', svg: K.svg(0, 0, dashboard(), VB) },
  { id: 'gx-opus-v2-team-screen', title: 'Team presenting around a big screen', tags: 'saas team meeting presentation screen chart people office collaboration', svg: K.svg(0, 0, teamScreen(), VB) },
  { id: 'gx-opus-v2-cloud-sync', title: 'Cloud sync and security with a person pointing at a phone', tags: 'saas cloud sync security shield backup laptop phone person', svg: K.svg(0, 0, cloudSync(), VB) },
  { id: 'gx-opus-v2-onboarding', title: 'Sign-up onboarding on a phone with a person pointing', tags: 'saas sign up onboarding phone app form welcome account person', svg: K.svg(0, 0, onboarding(), VB) },
  { id: 'gx-opus-v2-support-chat', title: 'Customer support chat with a headset agent', tags: 'saas customer support chat help desk headset agent rating service', svg: K.svg(0, 0, supportChat(), VB) }
];

module.exports = { pack: { id: 'gfx-saas-opus-v2', title: 'SaaS samples (Opus v2)', group: 'design', tags: 'saas' }, items };
