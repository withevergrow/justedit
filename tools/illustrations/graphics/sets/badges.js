'use strict';
/* Badges, seals & awards: drawn for JustEdit (tools/illustrations/graphics/kit.js). */
const K = require('../kit');
const { svg, path, rect, circle, ellipse, g, poly, shade, mix, PAL, star, softStar, scallop, wavyCircle, smooth, polar, stroke, tr, rot, mirrorX } = K;

const items = [];
const add = (id, title, tags, s) => items.push({ id: 'gx-bdg-' + id, title, tags, svg: s });

/* ---- helpers (local) */
const lg = (id, stops, x1, y1, x2, y2) => '<defs><linearGradient id="' + id + '" x1="' + (x1 || 0) + '" y1="' + (y1 || 0) + '" x2="' + (x2 == null ? 1 : x2) + '" y2="' + (y2 == null ? 1 : y2) + '">' +
  stops.map(s => '<stop offset="' + s[0] + '" stop-color="' + s[1] + '"/>').join('') + '</linearGradient></defs>';
const METAL = {
  gold: ['#fff1b8', '#f2b632', '#b9791a'],
  silver: ['#fafbfd', '#b9c2cf', '#7a8698'],
  bronze: ['#f6c49a', '#c97b3d', '#8a4a1c']
};
/* gradient def + the fill reference: returns [defs, fillUrl] */
function metal(id, kind, flip) {
  const m = METAL[kind];
  return [lg(id, [[0, flip ? m[2] : m[0]], [0.5, m[1]], [1, flip ? m[0] : m[2]]]), 'url(#' + id + ')'];
}

/* ================= batch 1: bursts, stickers, rosettes ================= */

/* starburst sale badge with a stitched inner ring */
function burst(c, a) {
  return svg(300, 300,
    path(softStar(150, 150, 24, 148, 128, -90, 0.22), c) +
    circle(150, 150, 112, shade(c, -10)) +
    circle(150, 150, 100, 'none', { stroke: '#ffffff', 'stroke-width': 4, 'stroke-dasharray': '2 9', 'stroke-linecap': 'round' }) +
    circle(150, 150, 86, a));
}
add('burst-sale', 'Starburst sale badge', 'badge burst starburst sale offer discount price sticker shop', burst(PAL.red, PAL.amber));

/* double-layer sharp burst */
add('burst-sharp', 'Sharp starburst, double layer', 'starburst sharp sale badge discount offer price explosion shop sticker', svg(300, 300,
  path(star(150, 150, 16, 148, 118, -90 + 11.25), shade(PAL.red, -14)) +
  path(star(150, 150, 16, 140, 106, -90), PAL.red) +
  circle(150, 150, 84, shade(PAL.red, 8)) +
  circle(150, 150, 76, 'none', { stroke: '#ffffff', 'stroke-width': 3, opacity: 0.9 })));

/* wavy edge */
add('burst-wavy', 'Wavy edge badge', 'wavy scalloped edge badge sale sticker price offer label round shop', svg(300, 300,
  path(wavyCircle(150, 150, 138, 14, 9, 112), PAL.blue) +
  circle(150, 150, 112, shade(PAL.blue, -8)) +
  circle(150, 150, 104, 'none', { stroke: '#ffffff', 'stroke-width': 3, 'stroke-dasharray': '1 8', 'stroke-linecap': 'round' }) +
  circle(150, 150, 90, shade(PAL.blue, 12))));

/* thin many point seal */
add('burst-many', 'Many-pointed burst', 'starburst many points sun seal sale badge quality certificate sticker', svg(300, 300,
  path(star(150, 150, 36, 148, 134, -90), PAL.gold) +
  circle(150, 150, 124, shade(PAL.gold, -12)) +
  circle(150, 150, 116, PAL.gold) +
  circle(150, 150, 104, 'none', { stroke: shade(PAL.gold, -22), 'stroke-width': 3 }) +
  circle(150, 150, 92, shade(PAL.gold, 10))));

/* two stacked stars */
add('burst-eight', 'Eight-point star badge', 'star badge eight point sale new offer sticker seal shop tag', svg(300, 300,
  path(softStar(150, 150, 8, 148, 92, -90, 0.08), shade(PAL.pink, -14)) +
  path(softStar(150, 150, 8, 148, 92, -90 + 22.5, 0.08), PAL.pink) +
  circle(150, 150, 74, shade(PAL.pink, 12)) +
  circle(150, 150, 74, 'none', { stroke: '#ffffff', 'stroke-width': 3 })));

/* comic burst: irregular spikes */
(function () {
  const rr = [143, 104, 136, 96, 143, 108, 132, 98, 143, 100, 138, 106, 143, 96, 134, 104, 142, 100, 136, 108, 143, 98, 132, 104];
  const pts = rr.map((r, i) => polar(150, 150, r, -90 + i * 15));
  add('burst-comic', 'Comic burst', 'comic burst pow explosion bang sale badge flash sticker new offer', svg(300, 300,
    path(poly(pts), shade(PAL.yellow, -14), { transform: tr(4, 5) }) +
    path(poly(pts), PAL.yellow) +
    path(poly(pts.map(p => [150 + (p[0] - 150) * 0.74, 150 + (p[1] - 150) * 0.74])), shade(PAL.yellow, 8))));
})();

/* round sale sticker with white die-cut border */
add('sticker-round', 'Round sticker with white border', 'sticker round die cut white border badge label sale circle shop', svg(300, 300,
  circle(150, 152, 146, '#1f2430', { opacity: 0.12 }) +
  circle(150, 150, 146, '#ffffff') +
  circle(150, 150, 146, 'none', { stroke: '#dfe4ec', 'stroke-width': 2 }) +
  circle(150, 150, 130, PAL.teal) +
  circle(150, 150, 116, 'none', { stroke: '#ffffff', 'stroke-width': 3, 'stroke-dasharray': '2 8', 'stroke-linecap': 'round' }) +
  circle(150, 150, 98, shade(PAL.teal, 10))));

/* price circle with ring */
add('price-circle', 'Price circle with ring', 'price circle ring badge label cost amount tag shop sale round', svg(300, 300,
  circle(150, 156, 140, shade(PAL.navy, -10), { opacity: 0.35 }) +
  circle(150, 150, 142, PAL.navy) +
  circle(150, 150, 126, 'none', { stroke: PAL.amber, 'stroke-width': 6 }) +
  circle(150, 150, 114, 'none', { stroke: PAL.amber, 'stroke-width': 2 }) +
  circle(150, 150, 98, shade(PAL.navy, 8))));

/* ---- award rosettes: ribbon tails with fold shading */
function tail(x, y, a, c, id, L) {
  const w = 54, len = L || 196;
  const body = poly([[-w / 2, 0], [w / 2, 0], [w / 2, len], [0, len - 36], [-w / 2, len]]);
  return g(
    lg(id, [[0, shade(c, -26)], [0.45, shade(c, -6)], [1, c]], 0, 0, 0, 1) +
    path(body, 'url(#' + id + ')') +
    path(poly([[0, 0], [w / 2, 0], [w / 2, len], [0, len - 36]]), shade(c, 10), { opacity: 0.4 }) +
    stroke('M' + (-w / 2 + 6) + ' 60V' + (len - 8), '#ffffff', 2, { opacity: 0.18 }),
    { transform: tr(x, y) + ' ' + rot(a) });
}
function rosette(kind, tc, idp) {
  const [dm, fm] = metal(idp + 'a', kind);
  const [dm2, fm2] = metal(idp + 'b', kind, true);
  const [dm3, fm3] = metal(idp + 'c', kind);
  return svg(300, 360,
    tail(124, 160, 19, tc, idp + 't1') + tail(176, 160, -19, tc, idp + 't2') +
    dm + dm2 + dm3 +
    path(scallop(150, 140, 116, 24, 9), fm) +
    circle(150, 140, 108, fm2) +
    circle(150, 140, 98, fm) +
    circle(150, 140, 98, 'none', { stroke: '#ffffff', 'stroke-width': 2, opacity: 0.5 }) +
    circle(150, 140, 82, fm3) +
    circle(150, 140, 82, 'none', { stroke: shade(METAL[kind][2], -10), 'stroke-width': 2, opacity: 0.4 }) +
    circle(150, 140, 68, 'none', { stroke: '#ffffff', 'stroke-width': 2, 'stroke-dasharray': '1.5 6', 'stroke-linecap': 'round', opacity: 0.8 }));
}
add('rosette-gold', 'Award rosette, gold', 'rosette award prize winner first place medal ribbon badge gold 1st', rosette('gold', PAL.red, 'rg'));
add('rosette-silver', 'Award rosette, silver', 'rosette award prize winner second place medal ribbon badge silver 2nd', rosette('silver', PAL.blue, 'rs'));
add('rosette-bronze', 'Award rosette, bronze', 'rosette award prize winner third place medal ribbon badge bronze 3rd', rosette('bronze', PAL.green, 'rb'));

/* ================= batch 2: seals, rosettes, laurels ================= */
const F = K.f;
const P = (cx, cy, r, a) => polar(cx, cy, r, a);

/* certificate gold foil seal, serrated edge, notched ribbon tails */
(function () {
  const [d1, f1] = metal('sfa', 'gold'), [d2, f2] = metal('sfb', 'gold', true), [d3, f3] = metal('sfc', 'gold');
  add('seal-foil', 'Gold foil certificate seal', 'certificate seal gold foil award official stamp ribbon diploma guarantee', svg(300, 360,
    tail(124, 160, 14, PAL.red, 'sft1') + tail(176, 160, -14, PAL.red, 'sft2') + d1 + d2 + d3 +
    path(star(150, 140, 40, 130, 118, -90), f1) +
    circle(150, 140, 112, f2) +
    circle(150, 140, 104, f1) +
    circle(150, 140, 92, 'none', { stroke: '#ffffff', 'stroke-width': 2, opacity: 0.55 }) +
    circle(150, 140, 80, f3) +
    circle(150, 140, 70, 'none', { stroke: shade('#b9791a', -8), 'stroke-width': 2, 'stroke-dasharray': '1 5', 'stroke-linecap': 'round', opacity: 0.7 })));
})();

/* embossed paper seal, red, serrated edge */
add('seal-embossed', 'Embossed red seal', 'embossed seal red stamp official certificate wafer notary award legal', svg(300, 300,
  path(star(150, 150, 48, 148, 138, -90), PAL.red) +
  circle(150, 150, 124, shade(PAL.red, -6)) +
  circle(150, 150, 122, 'none', { stroke: shade(PAL.red, -16), 'stroke-width': 3, transform: tr(1.5, 1.5) }) +
  circle(150, 150, 122, 'none', { stroke: shade(PAL.red, 14), 'stroke-width': 3, transform: tr(-1.5, -1.5) }) +
  circle(150, 150, 100, shade(PAL.red, 4)) +
  circle(150, 150, 98, 'none', { stroke: shade(PAL.red, 14), 'stroke-width': 3, transform: tr(-1.5, -1.5) }) +
  circle(150, 150, 98, 'none', { stroke: shade(PAL.red, -16), 'stroke-width': 3, transform: tr(1.5, 1.5) }) +
  circle(150, 150, 96, shade(PAL.red, -2))));

/* wax seal with irregular edge and pressed ring */
(function () {
  const pts = Array.from({ length: 36 }, (_, i) => { const a = i * 10; return P(150, 150, 139 + 3 * Math.sin(a * Math.PI / 180 * 3 + 0.6) + 2.5 * Math.sin(a * Math.PI / 180 * 5 + 2) + 1.5 * Math.sin(a * Math.PI / 180 * 2), a - 90); });
  const blob = smooth(pts, true);
  add('seal-wax', 'Wax seal', 'wax seal stamp letter envelope invitation red royal sealed official vintage', svg(300, 300,
    path(blob, shade(PAL.red, -14), { transform: tr(2, 3) }) +
    path(blob, PAL.red) +
    circle(150, 150, 98, 'none', { stroke: shade(PAL.red, -18), 'stroke-width': 9 }) +
    circle(150, 150, 98, 'none', { stroke: shade(PAL.red, 12), 'stroke-width': 3, transform: tr(2, 2.5), opacity: 0.9 }) +
    circle(150, 150, 90, shade(PAL.red, -8)) +
    circle(150, 150, 90, 'none', { stroke: shade(PAL.red, -22), 'stroke-width': 2, transform: tr(-1, -1.5) })));
})();

/* pleated prize rosette */
function pleated(c, centre, id) {
  const cx = 150, cy = 142;
  const layer = (R, rin, n, off, lit, dark) => {
    let s = '';
    for (let i = 0; i < n * 2; i++) {
      const a0 = off + i * 180 / n, a1 = a0 + 180 / n, a = i % 2 ? dark : lit;
      const p0 = P(cx, cy, rin, a0), p1 = P(cx, cy, R, a0), p2 = P(cx, cy, R, a1), p3 = P(cx, cy, rin, a1);
      s += path('M' + F(p0[0]) + ' ' + F(p0[1]) + 'L' + F(p1[0]) + ' ' + F(p1[1]) + 'A' + R + ' ' + R + ' 0 0 1 ' + F(p2[0]) + ' ' + F(p2[1]) + 'L' + F(p3[0]) + ' ' + F(p3[1]) + 'Z', a);
    }
    return s;
  };
  return svg(300, 360,
    tail(124, 160, 17, c, id + 't1') + tail(176, 160, -17, c, id + 't2') +
    layer(136, 40, 24, 0, shade(c, 4), shade(c, -9)) +
    layer(104, 40, 24, 0, shade(c, 10), shade(c, -2)) +
    circle(cx, cy, 62, shade(c, -16)) +
    circle(cx, cy, 58, centre) +
    circle(cx, cy, 48, 'none', { stroke: shade(c, 0), 'stroke-width': 2, opacity: 0.6 }));
}
add('rosette-pleated-blue', 'Pleated prize rosette, blue', 'rosette pleated prize ribbon award first place winner competition show blue', pleated(PAL.blue, '#ffffff', 'pb'));
add('rosette-pleated-red', 'Pleated prize rosette, red', 'rosette pleated prize ribbon award second place winner competition show red', pleated(PAL.red, '#ffffff', 'pr'));

/* laurel helpers */
function leaf(len, w, c) {
  return path('M0 0C' + F(len * 0.3) + ' ' + F(-w) + ' ' + F(len * 0.75) + ' ' + F(-w * 0.85) + ' ' + F(len) + ' 0C' + F(len * 0.75) + ' ' + F(w * 0.85) + ' ' + F(len * 0.3) + ' ' + F(w) + ' 0 0Z', c) +
    path('M0 0C' + F(len * 0.3) + ' ' + F(w) + ' ' + F(len * 0.75) + ' ' + F(w * 0.85) + ' ' + F(len) + ' 0Z', shade(c, -9));
}
/* a left-hand branch following a circle (angles in degrees, 90 = bottom, 180 = left, 270 = top) */
function branch(cx, cy, R, a0, a1, n, len, w, c, o) {
  o = o || {};
  const spread = o.spread || 38;
  const p0 = P(cx, cy, R, a0), p1 = P(cx, cy, R, a1);
  let s = stroke('M' + F(p0[0]) + ' ' + F(p0[1]) + 'A' + R + ' ' + R + ' 0 0 1 ' + F(p1[0]) + ' ' + F(p1[1]), shade(c, -22), o.sw || 3);
  for (let i = 0; i < n; i++) {
    const t = a0 + (a1 - a0) * (i + 0.4) / n, k = 1 - 0.3 * i / n, b = P(cx, cy, R, t), dir = t + 90;
    s += g(leaf(len * k, w * k, c), { transform: tr(b[0], b[1]) + ' ' + rot(dir - spread) });
    s += g(leaf(len * k, w * k, shade(c, 6)), { transform: tr(b[0], b[1]) + ' ' + rot(dir + spread) });
    if (o.berry) { const q = P(cx, cy, R + len * 0.35 * k, t + 10); s += ellipse(q[0], q[1], o.berry, o.berry * 1.25, o.berryC, { transform: rot(t + 90 + 20, q[0], q[1]) }); }
  }
  const e = P(cx, cy, R, a1);
  s += g(leaf(len * 0.7, w * 0.7, c), { transform: tr(e[0], e[1]) + ' ' + rot(a1 + 90) });
  return s;
}
const wreath = (cx, cy, R, a0, a1, n, len, w, c, o) => { const half = branch(cx, cy, R, a0, a1, n, len, w, c, o); return half + mirrorX(half, cx); };

add('laurel-wreath', 'Laurel wreath', 'laurel wreath leaves victory award winner olive branch laurels champion achievement', svg(300, 300,
  wreath(150, 152, 98, 100, 246, 9, 52, 15, PAL.green)));

add('laurel-star', 'Laurel wreath with star', 'laurel wreath star award winner five star victory champion premium quality', svg(300, 300,
  wreath(150, 162, 96, 100, 244, 9, 50, 15, PAL.emerald) +
  path(star(150, 46, 5, 24, 10), PAL.gold)));

add('olive-wreath', 'Olive branch wreath', 'olive branch wreath peace natural organic leaves oil healthy greek wedding', svg(300, 300,
  wreath(150, 150, 100, 100, 254, 11, 50, 10, '#6f8f3a', { spread: 30, sw: 3, berry: 7, berryC: '#3c4a1c' })));

/* award badge: disc with laurels and a ribbon */
(function () {
  const [d1, f1] = metal('ala', 'gold');
  add('award-laurel-ribbon', 'Award badge with laurels and ribbon', 'award badge laurel ribbon winner best quality premium certificate emblem', svg(300, 320,
    wreath(150, 140, 106, 100, 250, 8, 48, 15, PAL.green) +
    d1 + circle(150, 140, 78, f1) +
    circle(150, 140, 78, 'none', { stroke: '#ffffff', 'stroke-width': 2, opacity: 0.6 }) +
    circle(150, 140, 62, shade(PAL.navy, 0)) +
    circle(150, 140, 62, 'none', { stroke: '#ffffff', 'stroke-width': 1.5, 'stroke-dasharray': '1 5', 'stroke-linecap': 'round', opacity: 0.7 }) +
    (function () { const half = path(poly([[34, 246], [96, 246], [96, 300], [34, 300], [50, 273]]), shade(PAL.red, -14)) + path(poly([[80, 286], [96, 300], [96, 286]]), shade(PAL.red, -30)); return half + mirrorX(half, 150); })() +
    rect(80, 232, 140, 54, PAL.red) + rect(80, 232, 140, 7, shade(PAL.red, 10), { opacity: 0.8 }) +
    stroke('M92 248H208M92 270H208', shade(PAL.red, 22), 2, { 'stroke-dasharray': '6 6', opacity: 0.7 })));
})();

module.exports ={ pack: { id: 'gfx-badges', title: 'Badges & seals', group: 'design', tags: 'badge seal stamp award label sticker' }, items };/* ================= batch 3: medals, shields, polygons ================= */
const clipDef = (id, d) => '<defs><clipPath id="' + id + '"><path d="' + d + '"/></clipPath></defs>';

/* medal on a V neck ribbon */
function medal(kind, rc, idp) {
  const [d1, f1] = metal(idp + 'a', kind), [d2, f2] = metal(idp + 'b', kind, true), [d3, f3] = metal(idp + 'c', kind);
  const dark = METAL[kind][2];
  const strap = (c) => path(poly([[52, 0], [116, 0], [176, 214], [124, 214]]), c);
  const left = strap(shade(rc, -14)) + stroke('M84 0L150 214', '#ffffff', 3, { opacity: 0.35 });
  const right = mirrorX(strap(rc) + stroke('M84 0L150 214', '#ffffff', 3, { opacity: 0.35 }), 150);
  return svg(300, 412,
    left + right +
    d1 + d2 + d3 +
    circle(150, 316, 92, f1) + circle(150, 316, 84, f2) + circle(150, 316, 74, f3) +
    circle(150, 316, 74, 'none', { stroke: '#ffffff', 'stroke-width': 2, opacity: 0.5 }) +
    circle(150, 316, 58, 'none', { stroke: dark, 'stroke-width': 2, 'stroke-dasharray': '1 6', 'stroke-linecap': 'round', opacity: 0.7 }) +
    circle(150, 214, 13, 'none', { stroke: f1, 'stroke-width': 8 }));
}
add('medal-gold', 'Gold medal on ribbon', 'medal gold first place winner champion award prize ribbon sports olympic 1st', medal('gold', PAL.red, 'mg'));
add('medal-silver', 'Silver medal on ribbon', 'medal silver second place runner up award prize ribbon sports 2nd', medal('silver', PAL.navy, 'ms'));
add('medal-bronze', 'Bronze medal on ribbon', 'medal bronze third place award prize ribbon sports 3rd', medal('bronze', PAL.green, 'mb'));

/* shields */
const SHIELD = 'M46 20H254Q270 20 270 36V140C270 235 215 288 150 322C85 288 30 235 30 140V36Q30 20 46 20Z';
const scaled = (body, s, cx, cy) => g(body, { transform: tr(cx, cy) + ' scale(' + s + ') ' + tr(-cx, -cy) });

(function () {
  const [d1, f1] = metal('sha', 'gold');
  add('shield-classic', 'Classic shield, gold rim', 'shield classic badge crest security protection guard defence heraldic navy gold', svg(300, 340,
    d1 + path(SHIELD, f1) +
    scaled(path(SHIELD, PAL.navy), 0.92, 150, 170) +
    scaled(path(SHIELD, 'none', { stroke: '#ffffff', 'stroke-width': 2, opacity: 0.45 }), 0.84, 150, 170)));
})();

const SHM = 'M150 12C190 36 236 46 272 48V160C272 245 212 292 150 328C88 292 28 245 28 160V48C64 46 110 36 150 12Z';
add('shield-modern', 'Modern shield, two tone', 'shield modern badge security protection safe guard cyber insurance trust two tone', svg(300, 340,
  clipDef('shm', SHM) +
  path(SHM, PAL.teal) +
  g(rect(150, 0, 150, 340, shade(PAL.teal, -12)), { 'clip-path': 'url(#shm)' }) +
  scaled(path(SHM, 'none', { stroke: '#ffffff', 'stroke-width': 3, opacity: 0.9 }), 0.86, 150, 170)));

add('shield-chevron', 'Shield with chevron', 'shield chevron stripe badge crest heraldic sports team school security red gold', svg(300, 340,
  clipDef('shc', SHIELD) +
  path(SHIELD, PAL.red) +
  g(path(poly([[0, 108], [150, 188], [300, 108], [300, 178], [150, 258], [0, 178]]), PAL.gold), { 'clip-path': 'url(#shc)' }) +
  scaled(path(SHIELD, 'none', { stroke: '#ffffff', 'stroke-width': 3, opacity: 0.9 }), 0.92, 150, 170)));

(function () {
  const [d1, f1] = metal('crn', 'gold');
  const crown = path('M96 80L84 24L120 52L150 8L180 52L216 24L204 80Z', f1) + rect(96, 80, 108, 18, f1) +
    circle(84, 22, 9, f1) + circle(150, 8, 9, f1) + circle(216, 22, 9, f1);
  add('shield-crest', 'Crest with crown', 'crest crown shield royal heraldic emblem premium luxury award badge king queen', svg(300, 410,
    d1 + crown +
    g(path(SHIELD, f1) + scaled(path(SHIELD, PAL.navy), 0.92, 150, 170) + scaled(path(SHIELD, 'none', { stroke: '#ffffff', 'stroke-width': 2, opacity: 0.4 }), 0.84, 150, 170), { transform: tr(0, 80) })));
})();

/* polygon badges */
const hexP = (r) => K.roundPoly(Array.from({ length: 6 }, (_, i) => P(150, 150, r, i * 60)), 0.12);
add('badge-hexagon', 'Hexagon badge', 'hexagon badge geometric label sticker tech award honeycomb sale new purple', svg(300, 260,
  g(path(hexP(146), PAL.purple) + path(hexP(124), shade(PAL.purple, 8)) + path(hexP(124), 'none', { stroke: '#ffffff', 'stroke-width': 3, opacity: 0.9 }) + path(hexP(100), shade(PAL.purple, -6)), { transform: tr(0, -20) })));

const octP = (r) => K.roundPoly(Array.from({ length: 8 }, (_, i) => P(150, 150, r, 22.5 + i * 45)), 0.1);
add('badge-octagon', 'Octagon badge', 'octagon badge sign label sticker alert warning shop new teal', svg(300, 300,
  path(octP(150), PAL.teal) + path(octP(130), 'none', { stroke: '#ffffff', 'stroke-width': 5 }) + path(octP(116), shade(PAL.teal, 8))));

add('badge-pointed-star', 'Rounded five-point star badge', 'star badge five point rating favourite award best gold premium', svg(300, 290,
  path(softStar(150, 154, 5, 148, 82, -90, 0.12), PAL.gold) +
  path(softStar(150, 154, 5, 118, 64, -90, 0.12), shade(PAL.gold, 10)) +
  path(softStar(150, 154, 5, 118, 64, -90, 0.12), 'none', { stroke: '#ffffff', 'stroke-width': 3, opacity: 0.8 })));

add('badge-scalloped', 'Scalloped badge', 'scalloped badge round label sticker flower cloud tag price new pink', svg(300, 300,
  path(scallop(150, 150, 122, 14, 13), PAL.pink) +
  circle(150, 150, 118, shade(PAL.pink, -6)) +
  circle(150, 150, 104, 'none', { stroke: '#ffffff', 'stroke-width': 3, 'stroke-dasharray': '1 8', 'stroke-linecap': 'round' }) +
  circle(150, 150, 90, shade(PAL.pink, 8))));

/* ================= batch 4: stamps, checks, stars, stickers, labels ================= */
const ink = (c) => shade(c, -10);

/* vintage circular stamp: double ring and dot border, empty centre */
(function () {
  const c = ink(PAL.indigo);
  add('stamp-vintage', 'Vintage round stamp', 'stamp vintage round rubber ink post office official seal circle double ring approved retro', svg(300, 300,
    circle(150, 150, 144, 'none', { stroke: c, 'stroke-width': 7 }) +
    circle(150, 150, 130, 'none', { stroke: c, 'stroke-width': 2.5 }) +
    circle(150, 150, 117, 'none', { stroke: c, 'stroke-width': 6, 'stroke-dasharray': '0.1 11.5', 'stroke-linecap': 'round' }) +
    circle(150, 150, 102, 'none', { stroke: c, 'stroke-width': 2.5 }) +
    circle(150, 150, 96, 'none', { stroke: c, 'stroke-width': 7 })));
})();

/* rubber stamp oval */
(function () {
  const c = PAL.red;
  add('stamp-oval', 'Rubber stamp oval', 'stamp oval rubber ink approved paid received official business mark red double border', svg(300, 200,
    ellipse(150, 100, 146, 96, 'none', { stroke: c, 'stroke-width': 7 }) +
    ellipse(150, 100, 130, 80, 'none', { stroke: c, 'stroke-width': 2.5 }) +
    path(star(30 + 0, 100, 5, 9, 4), c, { opacity: 0 }) +
    ellipse(150, 100, 116, 68, 'none', { stroke: c, 'stroke-width': 5, 'stroke-dasharray': '0.1 10', 'stroke-linecap': 'round' })));
})();

/* verified tick on a scalloped circle */
function verified(c) {
  return svg(300, 300,
    path(scallop(150, 150, 124, 12, 12), c) +
    circle(150, 150, 112, shade(c, 8)) +
    stroke('M96 152L134 190L206 112', '#ffffff', 22));
}
add('verified-check', 'Verified tick badge, blue', 'verified check tick badge approved trusted genuine social verified profile done blue', verified(PAL.blue));

/* quality guarantee seal with ring of stars and short tails */
(function () {
  const cx = 150, cy = 140;
  let stars = '';
  for (let i = 0; i < 20; i++) { const p = P(cx, cy, 118, i * 18 - 90); stars += path(star(p[0], p[1], 5, 8.5, 3.6, i * 18 - 90), PAL.gold); }
  add('seal-guarantee', 'Quality guarantee seal', 'quality guarantee seal badge warranty trusted best premium certified stars ribbon green', svg(300, 330,
    tail(126, 160, 14, PAL.gold, 'gqa', 160) + tail(174, 160, -14, PAL.gold, 'gqb', 160) +
    circle(cx, cy, 138, PAL.emerald) +
    circle(cx, cy, 138, 'none', { stroke: shade(PAL.emerald, -12), 'stroke-width': 4 }) +
    stars +
    circle(cx, cy, 96, shade(PAL.emerald, 10)) +
    circle(cx, cy, 96, 'none', { stroke: '#ffffff', 'stroke-width': 3 }) +
    circle(cx, cy, 86, 'none', { stroke: '#ffffff', 'stroke-width': 1.5, opacity: 0.7 })));
})();

/* 100 percent style seal: empty centre for the number */
add('seal-hundred', 'Seal with empty centre, for a number', 'seal badge number percent 100 guarantee satisfaction approved quality stamp circle indigo gold', svg(300, 300,
  path(scallop(150, 150, 132, 24, 7), PAL.indigo) +
  circle(150, 150, 126, shade(PAL.indigo, -6)) +
  circle(150, 150, 114, 'none', { stroke: PAL.gold, 'stroke-width': 4 }) +
  path(star(150, 40, 5, 12, 5), PAL.gold) + path(star(150, 260, 5, 12, 5, 90), PAL.gold) +
  circle(150, 150, 96, shade(PAL.indigo, 6)) +
  circle(150, 150, 96, 'none', { stroke: '#ffffff', 'stroke-width': 2, opacity: 0.7 })));

/* star rating strip: four and a half */
(function () {
  const sp = 64, r = 28;
  let s = clipDef('rhf', 'M' + F(4 * sp + 32) + ' 0H' + F(4 * sp + 80) + 'V70H' + F(4 * sp + 32) + 'Z').replace('<clipPath id="rhf"><path', '<clipPath id="rhf"><path');
  const grey = '#d8dde6';
  for (let i = 0; i < 5; i++) {
    const cx = 32 + i * sp;
    s += path(softStar(cx, 34, 5, r, r * 0.5, -90, 0.1), i < 4 ? PAL.gold : grey);
  }
  /* the half: gold left half of the 5th star */
  s += clipDef('rhh', 'M' + F(4 * sp) + ' 0H' + F(4 * sp + 32) + 'V70H' + F(4 * sp) + 'Z') + g(path(softStar(32 + 4 * sp, 34, 5, r, r * 0.5, -90, 0.1), PAL.gold), { 'clip-path': 'url(#rhh)' });
  add('rating-stars', 'Star rating strip, four and a half', 'star rating review stars strip five stars half star feedback customer score gold', svg(0, 0, s, '0 0 ' + (5 * sp - 4) + ' 70').replace('viewBox="0 0 316 70"', 'viewBox="0 3 316 64"'));
})();

/* heart badge */
(function () {
  const H = 'M150 282C60 214 12 160 12 98C12 52 46 18 90 18C116 18 138 32 150 54C162 32 184 18 210 18C254 18 288 52 288 98C288 160 240 214 150 282Z';
  add('badge-heart', 'Heart badge', 'heart badge love valentine wedding care charity favourite like romance pink', svg(300, 300,
    path(H, PAL.pink) + scaled(path(H, shade(PAL.pink, 8)), 0.84, 150, 140) +
    scaled(path(H, 'none', { stroke: '#ffffff', 'stroke-width': 3, opacity: 0.85 }), 0.84, 150, 140)));
})();

/* sticker with peeling corner */
(function () {
  const body = 'M52 20H236Q270 20 270 54V186L186 270H54Q20 270 20 236V54Q20 20 52 20Z';
  const [d1, f1] = [lg('spf', [[0, '#ffffff'], [1, '#c9d0dc']], 1, 0, 0, 1), 'url(#spf)'];
  add('sticker-peel', 'Sticker with peeling corner', 'sticker peeling corner label tag badge square price new sale shop curl', svg(300, 300,
    path(body, '#1f2430', { opacity: 0.12, transform: tr(3, 5) }) +
    path(body, PAL.orange) +
    path('M54 38H234', 'none', { stroke: '#ffffff', 'stroke-width': 3, 'stroke-dasharray': '1 8', 'stroke-linecap': 'round', opacity: 0.9 }) +
    path('M270 186L186 270L222 222Z', '#1f2430', { opacity: 0.16 }) +
    d1 + path('M270 186L186 270L186 186Z', f1) +
    path('M270 186L186 270', 'none', { stroke: shade(PAL.orange, -12), 'stroke-width': 1.5, opacity: 0.6 })));
})();

/* vintage labels */
const notchRect = (x, y, w, h, r) => 'M' + F(x + r) + ' ' + F(y) + 'H' + F(x + w - r) + 'A' + r + ' ' + r + ' 0 0 0 ' + F(x + w) + ' ' + F(y + r) + 'V' + F(y + h - r) + 'A' + r + ' ' + r + ' 0 0 0 ' + F(x + w - r) + ' ' + F(y + h) + 'H' + F(x + r) + 'A' + r + ' ' + r + ' 0 0 0 ' + F(x) + ' ' + F(y + h - r) + 'V' + F(y + r) + 'A' + r + ' ' + r + ' 0 0 0 ' + F(x + r) + ' ' + F(y) + 'Z';
(function () {
  const c = PAL.brown;
  add('label-apothecary', 'Apothecary label', 'label vintage apothecary pharmacy bottle jar craft homemade preserve soap candle tag cream brown', svg(300, 210,
    path(notchRect(8, 8, 284, 194, 22), PAL.cream) +
    path(notchRect(8, 8, 284, 194, 22), 'none', { stroke: c, 'stroke-width': 4 }) +
    path(notchRect(22, 22, 256, 166, 14), 'none', { stroke: c, 'stroke-width': 1.5 }) +
    [[150, 22], [150, 188]].map(p => path(poly([[p[0] - 7, p[1]], [p[0], p[1] - 7], [p[0] + 7, p[1]], [p[0], p[1] + 7]]), c)).join('')));
})();

/* ornate label with cut corners */
(function () {
  const [d1, f1] = metal('lor', 'gold');
  const chamfer = (x, y, w, h, c) => poly([[x + c, y], [x + w - c, y], [x + w, y + c], [x + w, y + h - c], [x + w - c, y + h], [x + c, y + h], [x, y + h - c], [x, y + c]]);
  add('label-ornate', 'Ornate label with notched corners', 'label ornate luxury frame gold navy corners premium wine whisky perfume jewellery certificate title', svg(300, 200,
    d1 + path(chamfer(6, 6, 288, 188, 30), f1) +
    path(chamfer(14, 14, 272, 172, 26), PAL.navy) +
    path(chamfer(24, 24, 252, 152, 20), 'none', { stroke: f1, 'stroke-width': 1.8 }) +
    [[24, 44], [276, 44], [24, 156], [276, 156]].map(p => circle(p[0], p[1], 0.01, 'none')).join('') +
    [[48, 48], [252, 48], [48, 152], [252, 152]].map(p => path(poly([[p[0] - 6, p[1]], [p[0], p[1] - 6], [p[0] + 6, p[1]], [p[0], p[1] + 6]]), f1)).join('')));
})();

/* ribbon label with arrow ends */
(function () {
  const c = PAL.coral;
  const body = poly([[16, 20], [262, 20], [292, 70], [262, 120], [16, 120], [46, 70]]);
  add('label-ribbon', 'Ribbon label', 'ribbon label tag banner strip arrow price sale new shop shelf title', svg(308, 140,
    path(body, c) + path(poly([[16, 20], [262, 20], [262, 32], [24, 32]]), shade(c, 10), { opacity: 0.9 }) +
    stroke('M70 40H244M70 100H244', '#ffffff', 2.5, { 'stroke-dasharray': '2 8', opacity: 0.85 })));
})();

/* ================= colour variants of the best ones ================= */
function variant(srcId, newId, title, fromHue, toHue, extraTags) {
  const src = items.find(i => i.id === 'gx-bdg-' + srcId);
  const dh = toHue - fromHue;
  const s2 = src.svg.replace(/#[0-9a-f]{6}/gi, (m) => {
    const o = K.hsl(m);
    let d = Math.abs(o.h - fromHue); if (d > 180) d = 360 - d;
    if (o.s < 0.15 || d > 30) return m;
    return K.hex(o.h + dh, o.s, o.l);
  });
  add(newId, title, src.tags + ' ' + (extraTags || ''), s2);
}
function recolour(srcId, newId, title, pairs, extraTags) {
  const src = items.find(i => i.id === 'gx-bdg-' + srcId);
  let t = src.svg; pairs.forEach(p => { t = t.split(p[0]).join(p[1]); });
  add(newId, title, src.tags + ' ' + extraTags, t);
}
variant('seal-embossed', 'seal-embossed-blue', 'Embossed seal, blue', 355, 218, 'blue navy');
recolour('shield-modern', 'shield-modern-purple', 'Modern shield, purple', [[PAL.teal, PAL.purple], [shade(PAL.teal, -12), shade(PAL.purple, -12)]], 'purple violet');
recolour('verified-check', 'verified-check-green', 'Verified tick badge, green', [[PAL.blue, PAL.emerald], [shade(PAL.blue, 8), shade(PAL.emerald, 8)]], 'green');
variant('burst-sale', 'burst-sale-blue', 'Starburst sale badge, blue', 355, 216, 'blue');


