'use strict';
/* Garlands, bunting & party: drawn for JustEdit (tools/illustrations/graphics/kit.js). */
const K = require('../kit');
const { svg, path, rect, circle, ellipse, g, poly, shade, mix, PAL, star, softStar, scallop, sagPoints, sagPath, stroke, tr, rot, line, rrect, smooth, polar, f, pt } = K;

const items = [];
const add = (id, title, tags, s) => items.push({ id: 'gx-pty-' + id, title, tags, svg: s });

const TWINE = '#5b4636';

/* hang things from a sagging string: fn(i, point) draws one piece with its top centre at (0,0), pointing down.
   The string is drawn last so it passes over the tops of the pieces. */
function strung(x0, y0, x1, y1, sag, n, fn, opt) {
  opt = opt || {};
  const pts = sagPoints(x0, y0, x1, y1, sag, n);
  let s = '';
  pts.forEach((p, i) => { s += g(fn(i, p), { transform: tr(p.x, p.y) + ' ' + rot(p.angle * (opt.k == null ? 1 : opt.k)) }); });
  return s + (opt.nostr ? '' : stroke(sagPath(x0, y0, x1, y1, sag), opt.col || TWINE, opt.sw || 3));
}
const pennant = (c, w, h) => path(poly([[-w, 0], [w, 0], [0, h]]), c) + path(poly([[0, 0], [w, 0], [0, h]]), shade(c, -8));

/* ------------------------------------------------------------------ bunting */
const PARTY = [PAL.red, PAL.amber, PAL.teal, PAL.blue, PAL.pink];

add('bunting-party', 'Pennant bunting, party colours', 'bunting garland flags pennant party birthday celebration festival decoration string',
  svg(700, 124, strung(24, 10, 676, 10, 30, 9, (i) => pennant(PARTY[i % 5], 34, 76))));

add('bunting-scalloped', 'Scalloped flag bunting', 'bunting garland scalloped round flags rounded baby shower birthday party decoration string',
  svg(700, 112, strung(24, 10, 676, 10, 30, 9, (i) => {
    const c = [PAL.coral, PAL.amber, PAL.green, PAL.sky, PAL.rose][i % 5];
    const d = 'M-31 0H31V26A31 36 0 0 1 -31 26Z';
    return path(d, c) + path('M0 0H31V26A31 36 0 0 1 0 62Z', shade(c, -8));
  })));

add('bunting-swallowtail', 'Swallowtail flag bunting', 'bunting garland flags rectangular swallowtail v cut banner party festival decoration string',
  svg(700, 124, strung(24, 10, 676, 10, 28, 9, (i) => {
    const c = [PAL.navy, PAL.red, PAL.gold][i % 3];
    return path(poly([[-30, 0], [30, 0], [30, 80], [0, 58], [-30, 80]]), c) + path(poly([[0, 0], [30, 0], [30, 80], [0, 58]]), shade(c, -8));
  })));

add('bunting-two-tone', 'Two-tone pennant bunting', 'bunting garland two tone flags pennant inner triangle party birthday celebration decoration',
  svg(700, 124, strung(24, 10, 676, 10, 30, 9, (i) => {
    const c = i % 2 ? PAL.teal : PAL.coral;
    return pennant(c, 34, 76) + path(poly([[-19, 9], [19, 9], [0, 47]]), PAL.cream);
  })));

add('bunting-polka', 'Polka dot pennant bunting', 'bunting garland polka dot spots flags pennant party birthday nursery decoration string',
  svg(700, 124, strung(24, 10, 676, 10, 30, 9, (i) => {
    const c = [PAL.pink, PAL.blue, PAL.amber][i % 3];
    const dots = [[-18, 10], [0, 10], [18, 10], [-9, 27], [9, 27], [0, 44]];
    return pennant(c, 34, 76) + dots.map(d => circle(d[0], d[1], 3.6, '#ffffff', { opacity: 0.9 })).join('');
  })));

const PASTEL = ['#f6b8c8', '#b9e0d4', '#fbe3a2', '#b9cff2', '#d7c2ef'];
add('bunting-pastel', 'Pastel pennant bunting', 'bunting garland pastel soft flags pennant baby shower nursery wedding party decoration string',
  svg(700, 124, strung(24, 10, 676, 10, 30, 9, (i) => pennant(PASTEL[i % 5], 34, 76), { col: '#8a7766' })));

const OMBRE = [-14, -8, -2, 4, 10, 16, 22, 28, 34];
add('bunting-ombre', 'Ombre pennant bunting, pink', 'bunting garland ombre gradient pink flags pennant party wedding baby shower decoration',
  svg(700, 124, strung(24, 10, 676, 10, 30, 9, (i) => pennant(shade(PAL.pink, 14 - i * 3.5), 34, 76))));

add('bunting-corner', 'Corner bunting', 'bunting garland corner short flags pennant party birthday decoration diagonal string',
  svg(420, 220, strung(30, 10, 410, 150, 22, 6, (i) => pennant([PAL.red, PAL.amber, PAL.teal, PAL.blue, PAL.pink, PAL.orange][i], 30, 62))));

add('bunting-double', 'Double row bunting', 'bunting garland double two rows flags pennant party birthday festival decoration string',
  svg(700, 158,
    strung(24, 10, 676, 10, 18, 10, (i) => pennant([PAL.coral, PAL.amber, PAL.teal, PAL.blue][i % 4], 30, 50)) +
    strung(24, 78, 676, 78, 18, 9, (i) => pennant([PAL.blue, PAL.pink, PAL.gold, PAL.green][i % 4], 32, 54))));

/* ------------------------------------------------------------------ lights and lanterns */
const WIRE = '#3b4150';
const glow = (c, r, cy) => [1, 0.84, 0.68, 0.52, 0.38, 0.25].map(k => circle(0, cy, r * k, c, { opacity: 0.055 })).join('');

function fairyBulb(c) {
  return rect(-3.4, -1.5, 6.8, 9, WIRE, { rx: 1.5 }) +
    path('M-3.4 7C-9.5 11-8.6 26 0 26C8.6 26 9.5 11 3.4 7Z', c) +
    path('M0 7C4 8.5 8 12 7.6 18C7 24 4 26 0 26Z', shade(c, -8)) +
    ellipse(-2.8, 15, 1.5, 3.6, '#ffffff', { opacity: 0.75 });
}
/* swags of wire hooked at points, with bulbs; the glows are drawn first so they sit behind every bulb */
function lightSwags(xs, y, sag, per, colorOf, glowR) {
  let glows = '', bulbs = '', wires = '', k = 0;
  for (let s = 0; s + 1 < xs.length; s++) {
    glows += strung(xs[s], y, xs[s + 1], y, sag, per, (i) => glow(colorOf(k + i), glowR, 16), { nostr: true });
    bulbs += strung(xs[s], y, xs[s + 1], y, sag, per, (i) => fairyBulb(colorOf(k + i)), { col: WIRE, sw: 2 });
    k += per;
  }
  const hooks = xs.map(x => circle(x, y, 3.2, WIRE)).join('');
  return glows + bulbs + hooks;
}
const WARM = '#ffd86b';
add('fairy-lights-warm', 'Fairy lights, warm glow', 'fairy lights string lights twinkle glow bulbs christmas diwali party wedding decoration evening',
  svg(700, 84, lightSwags([24, 250, 475, 676], 12, 20, 5, () => WARM, 24)));
const MULTI = [PAL.red, PAL.amber, PAL.teal, PAL.blue, PAL.pink, PAL.lime];
add('fairy-lights-colour', 'Fairy lights, multicolour', 'fairy lights string lights colourful multicolour glow bulbs christmas diwali party festival decoration',
  svg(700, 84, lightSwags([24, 250, 475, 676], 12, 20, 5, (i) => MULTI[i % 6], 24)));

function globe() {
  return rect(-5.5, -2, 11, 11, WIRE, { rx: 2 }) + rect(-6.5, 5, 13, 3, shade(WIRE, 10), { rx: 1.2 }) +
    circle(0, 24, 16, '#ffcf4d') + circle(1.5, 25.5, 12.5, '#ffe38a') + circle(2, 26, 8, '#fff3c4') +
    stroke('M-4.5 22C-2.5 17-1 17 0 22S2.5 27 4.5 22', '#f2a23a', 1.5) +
    ellipse(-7.5, 17, 2.6, 4.4, '#ffffff', { opacity: 0.8, transform: rot(35, -7.5, 17) });
}
add('cafe-lights', 'Cafe globe string lights', 'cafe globe lights string lights bistro patio outdoor wedding party garden evening glow bulbs',
  svg(700, 118,
    strung(24, 14, 676, 14, 34, 7, () => glow('#ffd86b', 40, 24), { nostr: true }) +
    strung(24, 14, 676, 14, 34, 7, () => globe(), { col: WIRE, sw: 2 }) + circle(24, 14, 3.2, WIRE) + circle(676, 14, 3.2, WIRE)));

/* a round paper lantern hanging from (0,0): hook, cap, ribbed body, cap, tassel */
function lantern(c, a, nohook) {
  const rib = shade(c, -16), cap = a || '#4a3b34';
  return (nohook ? '' : stroke('M0 0V12', cap, 1.6)) +
    ellipse(0, 40, 25, 26, c) +
    path('M0 14A25 26 0 0 1 0 66A13 26 0 0 0 0 14Z', shade(c, -9)) +
    ellipse(0, 40, 16.5, 26, 'none', { stroke: rib, 'stroke-width': 1.3, opacity: 0.8 }) + ellipse(0, 40, 8, 26, 'none', { stroke: rib, 'stroke-width': 1.3, opacity: 0.8 }) +
    line(0, 14, 0, 66, rib, 1.3, { opacity: 0.8 }) +
    ellipse(-11, 30, 4.4, 9, '#ffffff', { opacity: 0.25, transform: rot(18, -11, 30) }) +
    path(K.rrect(-8.5, 10, 17, 6, 2.5), cap) + path(K.rrect(-8.5, 64, 17, 6, 2.5), cap) +
    circle(0, 74.5, 2.8, cap) + stroke('M0 77L-3.5 92M0 77V94M0 77L3.5 92', shade(c, -4), 2);
}
add('lantern-string', 'Paper lantern string', 'paper lanterns string garland round lanterns diwali party wedding hanging decoration festival chinese new year',
  svg(700, 170, strung(24, 12, 676, 12, 22, 7, (i) => lantern([PAL.red, PAL.orange, PAL.amber, PAL.pink][i % 4]))));

add('lantern-round', 'Round paper lantern', 'paper lantern round hanging diwali festival chinese new year lamp ribbed red decoration party',
  svg(200, 366,
    stroke('M100 4V62', '#4a3b34', 3) + circle(100, 6, 5, 'none', { stroke: '#4a3b34', 'stroke-width': 3 }) +
    g(lantern(PAL.red, '#c88a1e', true), { transform: tr(100, 24) + ' scale(3.6)' }) ));

/* a fluffy pom-pom */
function pompom(c) {
  return stroke('M0 0V8', '#8a7766', 1.6) + path(scallop(0, 28, 21, 16, 2.4), shade(c, -10)) +
    path(scallop(-1.5, 26.5, 18, 14, 2.4), c) + path(scallop(-4, 23, 11, 10, 1.8), shade(c, 8), { opacity: 0.7 }) +
    circle(-9, 18, 4, '#ffffff', { opacity: 0.28 });
}
add('pompom-garland', 'Pom-pom garland', 'pom pom garland fluffy balls string baby shower nursery birthday party decoration pastel colourful',
  svg(700, 118, strung(30, 8, 670, 8, 28, 10, (i) => pompom([PAL.pink, PAL.teal, PAL.amber, PAL.blue, PAL.coral][i % 5]))));

function tassel(c) {
  let s = '';
  for (let j = -4; j <= 4; j++) s += line(j * 3.9, 24, j * 3.9, 68 - Math.abs(j) * 1.2, j % 2 ? shade(c, 7) : shade(c, -3), 3.8);
  return stroke('M0 0V10', '#8a7766', 1.6) + s + path(K.rrect(-19, 16, 38, 9, 4), shade(c, -14)) + circle(0, 11, 6, shade(c, -6));
}
add('tassel-garland', 'Tassel garland', 'tassel garland fringe string boho party birthday wedding baby shower decoration hanging',
  svg(700, 118, strung(30, 8, 670, 8, 26, 11, (i) => tassel([PAL.coral, PAL.gold, PAL.teal, PAL.pink][i % 4]))));

/* a faceted five point star, tip up, centre at (0, r) */
function facetStar(r, c) {
  const cx = 0, cy = r, ri = r * 0.45, P = [];
  for (let i = 0; i < 10; i++) P.push(polar(cx, cy, i % 2 ? ri : r, -90 + i * 36));
  let s = '';
  for (let i = 0; i < 10; i += 2) {
    const o = P[i], a = P[(i + 9) % 10], b = P[(i + 1) % 10];
    s += path(poly([[cx, cy], a, o]), shade(c, 9)) + path(poly([[cx, cy], o, b]), shade(c, -7));
  }
  return s;
}
add('star-garland', 'Star garland', 'star garland gold stars string christmas diwali party celebration decoration hanging night sky',
  svg(700, 108, strung(30, 8, 670, 8, 26, 10, (i) => facetStar(i % 2 ? 20 : 25, [PAL.gold, PAL.amber, PAL.yellow][i % 3]))));

const HEART = 'M0 9C-4-1-23-3-23 13C-23 26-7 33 0 46C7 33 23 26 23 13C23-3 4-1 0 9Z';
function heartPiece(c) {
  return stroke('M0 0V19', '#8a7766', 1.6) +
    g(path(HEART, c) + path('M0 9C4-1 23-3 23 13C23 26 7 33 0 46Z', shade(c, -8)) +
      ellipse(-13, 11, 5.5, 3, '#ffffff', { opacity: 0.4, transform: rot(-35, -13, 11) }), { transform: tr(0, 10) + ' scale(0.82)' });
}
add('heart-garland', 'Heart garland', 'heart garland hearts string valentine love wedding anniversary party romantic decoration hanging',
  svg(700, 112, strung(30, 8, 670, 8, 26, 10, (i) => heartPiece([PAL.red, PAL.pink, PAL.rose, shade(PAL.red, 8)][i % 4]))));

/* ------------------------------------------------------------------ chains, vines and marigolds */
function chain(cols) {
  const x0 = 30, x1 = 670, y = 12, sag = 30, n = 17;
  const pts = sagPoints(x0, y, x1, y, sag, n);
  const d = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y), rx = d * 0.66, ry = rx * 0.46;
  const ring = (c, dd) => (dd ? path(dd, 'none', { stroke: shade(c, -20), 'stroke-width': 9, 'stroke-linecap': 'round' }) + path(dd, 'none', { stroke: c, 'stroke-width': 5.6, 'stroke-linecap': 'round' })
    : ellipse(0, 0, rx, ry, 'none', { stroke: shade(c, -20), 'stroke-width': 9 }) + ellipse(0, 0, rx, ry, 'none', { stroke: c, 'stroke-width': 5.6 }));
  let links = '', arcs = '';
  const th = Math.acos(d / (2 * rx));
  const arc = [];
  for (let k = -3; k <= 3; k++) { const t = th + k * 0.1; arc.push([rx * Math.cos(t), -ry * Math.sin(t)]); }
  const arcD = smooth(arc, false);
  pts.forEach((p, i) => {
    const c = cols[i % cols.length], T = tr(p.x, p.y) + ' ' + rot(p.angle);
    links += g(ring(c), { transform: T });
    if (i < n - 1) arcs += g(ring(c, arcD), { transform: T });
  });
  return links + arcs + circle(x0, y, 3.2, WIRE) + circle(x1, y, 3.2, WIRE);
}
add('paper-chain', 'Paper chain garland', 'paper chain garland links interlocking loops classroom birthday christmas party craft decoration hanging',
  svg(700, 84, chain([PAL.red, PAL.amber, PAL.teal, PAL.blue, PAL.pink])));

function leaf(L, W, c) {
  return path('M0 0C' + f(L * 0.2) + ' ' + f(-W) + ' ' + f(L * 0.85) + ' ' + f(-W) + ' ' + f(L) + ' 0C' + f(L * 0.85) + ' ' + f(W) + ' ' + f(L * 0.2) + ' ' + f(W) + ' 0 0Z', c) +
    path('M0 0C' + f(L * 0.2) + ' ' + f(W) + ' ' + f(L * 0.85) + ' ' + f(W) + ' ' + f(L) + ' 0Z', shade(c, -7)) +
    line(2, 0, L * 0.86, 0, shade(c, 14), 1.2, { opacity: 0.75 });
}
const GREENS = ['#3f8f5a', '#5aa86b', '#2f7a52', '#74b877'];
add('leaf-garland', 'Leaf garland vine', 'leaf garland eucalyptus vine greenery foliage wedding party boho green decoration hanging natural',
  (() => {
    const pts = sagPoints(30, 34, 670, 34, 32, 15);
    let s = stroke(sagPath(30, 34, 670, 34, 32), '#2f6b48', 3.4);
    pts.forEach((p, i) => {
      s += g(g(leaf(34, 12, GREENS[i % 4]), { transform: rot(-52) }) + g(leaf(34, 12, GREENS[(i + 2) % 4]), { transform: rot(52) }), { transform: tr(p.x, p.y) + ' ' + rot(p.angle) });
    });
    const e = pts[pts.length - 1];
    s += g(leaf(30, 11, GREENS[1]), { transform: tr(670, 34) + ' ' + rot(-150) }) + g(leaf(30, 11, GREENS[0]), { transform: tr(30, 34) + ' ' + rot(30) });
    return svg(700, 112, s);
  })());

/* a marigold seen from the front: ruffled petals in rings */
function marigold(cx, cy, r, c) {
  return path(scallop(cx, cy, r, 8, r * 0.11), shade(c, -6)) + circle(cx, cy, r * 0.5, shade(c, 9)) + circle(cx, cy, r * 0.17, shade(c, -14));
}
const MG = ['#f77f00', '#f5a300', '#ee6d0a', '#fbb42a'];
function mgStrand(count, off) {
  let s = stroke('M0 0V' + (count * 22 + 8), '#6b4a2b', 1.6);
  for (let k = 0; k < count; k++) s += marigold(0, 17 + k * 22, 16, MG[(k + off) % 2 ? (off % 2 ? 1 : 3) : (off % 2 ? 0 : 2)]);
  return s;
}
add('marigold-strands', 'Marigold flower strands', 'marigold genda flower garland strands hanging diwali wedding festival india puja decoration orange',
  svg(700, 232,
    strung(40, 12, 660, 12, 8, 8, (i) => mgStrand([8, 6, 9, 7, 7, 9, 6, 8][i], i), { col: '#6b4a2b', sw: 3 })));

function mango(L, c) {
  return path('M0 0C' + f(L * 0.18) + ' ' + f(L * 0.2) + ' ' + f(L * 0.2) + ' ' + f(L * 0.6) + ' 0 ' + f(L) + 'C' + f(-L * 0.2) + ' ' + f(L * 0.6) + ' ' + f(-L * 0.18) + ' ' + f(L * 0.2) + ' 0 0Z', c) +
    path('M0 0C' + f(L * 0.18) + ' ' + f(L * 0.2) + ' ' + f(L * 0.2) + ' ' + f(L * 0.6) + ' 0 ' + f(L) + 'Z', shade(c, -8)) +
    line(0, 3, 0, L * 0.9, shade(c, 16), 1.3, { opacity: 0.8 });
}
add('marigold-toran', 'Marigold and mango leaf toran', 'toran door hanging marigold mango leaves genda diwali wedding festival india puja entrance decoration',
  (() => {
    const n = 17, pts = sagPoints(30, 24, 670, 24, 34, n);
    let hang = '';
    pts.forEach((p, i) => {
      if (i % 2 === 0) hang += g(mango(86, GREENS[(i / 2) % 4]), { transform: tr(p.x, p.y) + ' ' + rot((p.x - 350) / 350 * -7) });
      else hang += g(mgStrand([2, 4, 3, 5, 3, 4, 2, 4][(i - 1) / 2], i), { transform: tr(p.x, p.y) });
    });
    let band = stroke(sagPath(30, 24, 670, 24, 34), '#6b4a2b', 3);
    sagPoints(30, 24, 670, 24, 34, 19).forEach((p, i) => { band += marigold(p.x, p.y, 18.5, MG[i % 4]); });
    return svg(700, 190, hang + band);
  })());

/* ------------------------------------------------------------------ balloons */
const STR = '#8a93a5';
/* oval balloon centred on (0,0), tip at the bottom (0, rh) */
function balloonBody(rw, rh, c) {
  const k = rw * 1.32, t = rh * 0.62;
  const d = 'M0 ' + f(-rh) + 'C' + f(k) + ' ' + f(-rh) + ' ' + f(k) + ' ' + f(t) + ' 0 ' + f(rh) + 'C' + f(-k) + ' ' + f(t) + ' ' + f(-k) + ' ' + f(-rh) + ' 0 ' + f(-rh) + 'Z';
  const sh = 'M0 ' + f(-rh) + 'C' + f(k) + ' ' + f(-rh) + ' ' + f(k) + ' ' + f(t) + ' 0 ' + f(rh) + 'C' + f(rw * 0.62) + ' ' + f(rh * 0.5) + ' ' + f(rw * 0.7) + ' ' + f(-rh * 0.55) + ' 0 ' + f(-rh) + 'Z';
  return path(d, c) + path(sh, shade(c, -10)) +
    ellipse(-rw * 0.45, -rh * 0.42, rw * 0.13, rh * 0.26, '#ffffff', { opacity: 0.55, transform: rot(24, -rw * 0.45, -rh * 0.42) }) +
    circle(-rw * 0.3, -rh * 0.8, rw * 0.05, '#ffffff', { opacity: 0.5 }) +
    path(poly([[0, rh - 1.5], [-rw * 0.1, rh + rw * 0.13], [rw * 0.1, rh + rw * 0.13]]), shade(c, -16)) +
    circle(0, rh + rw * 0.13, rw * 0.07, shade(c, -16));
}
const curl = (x, y, len, amp, flip) => {
  const p = []; for (let i = 0; i <= 6; i++) p.push([x + (i % 2 ? 1 : -1) * amp * (flip ? -1 : 1) * (i ? 1 : 0), y + i * len / 6]);
  return stroke(smooth(p, false), STR, 1.6);
};
add('balloon-single', 'Glossy balloon with curly string', 'balloon single glossy birthday party celebration helium red curly string',
  svg(190, 300, g(balloonBody(70, 90, PAL.red), { transform: tr(95, 98) }) + curl(95, 202, 86, 7)));

const heartBalloon = (c) => path(HEART, c) + path('M0 9C4-1 23-3 23 13C23 26 7 33 0 46Z', shade(c, -10)) +
  ellipse(-14, 11, 6, 3.4, '#ffffff', { opacity: 0.55, transform: rot(-35, -14, 11) }) + circle(-7, 5.5, 1.5, '#ffffff', { opacity: 0.5 });
add('balloon-heart', 'Heart balloon', 'heart balloon love valentine wedding anniversary birthday party pink helium curly string',
  svg(190, 300, g(heartBalloon(PAL.pink), { transform: tr(95, 4) + ' scale(3.8)' }) +
    path(poly([[95, 176], [88, 188], [102, 188]]), shade(PAL.pink, -16)) + circle(95, 188, 3.6, shade(PAL.pink, -16)) + curl(95, 190, 100, 7)));

add('balloon-star', 'Star foil balloon', 'star foil balloon gold birthday party new year celebration shiny helium ribbon',
  (() => {
    const cx = 100, cy = 98;
    const outer = softStar(cx, cy, 5, 94, 46, -90, 0.2), inner = softStar(cx, cy, 5, 74, 40, -90, 0.2);
    return svg(200, 320,
      path(outer, shade(PAL.gold, -10)) + path(inner, PAL.gold) +
      path(softStar(cx, cy, 5, 46, 26, -90, 0.2), shade(PAL.gold, 9), { opacity: 0.7 }) +
      ellipse(70, 70, 5, 16, '#ffffff', { opacity: 0.6, transform: rot(40, 70, 70) }) +
      path(poly([[cx - 11, 174], [cx + 11, 174], [cx + 6, 190], [cx - 6, 190]]), shade(PAL.gold, -18)) +
      stroke('M100 190C92 210 110 226 98 250S108 286 100 304', PAL.red, 3));
  })());

/* a bunch: balloons [x,y,rw,rh,tilt,colour] with strings gathered at (gx,gy), a bow and a tail */
function bunch(list, gx, gy, tail) {
  let strings = '', balls = '';
  list.forEach(b => {
    const [x, y, rw, rh, tilt, c] = b;
    const a = K.rad(tilt - -0), kx = x - Math.sin(K.rad(tilt)) * -(rh + rw * 0.13) , ky = y + Math.cos(K.rad(tilt)) * (rh + rw * 0.13);
    strings += stroke('M' + pt(kx, ky) + 'Q' + pt((kx + gx) / 2 + (kx < gx ? -6 : 6), (ky + gy) / 2 + 8) + ' ' + pt(gx, gy), STR, 1.6);
    balls += g(balloonBody(rw, rh, c), { transform: tr(x, y) + ' ' + rot(tilt) });
  });
  return strings + balls +
    stroke('M' + pt(gx, gy) + 'C' + pt(gx - 8, gy + tail * 0.3) + ' ' + pt(gx + 8, gy + tail * 0.6) + ' ' + pt(gx, gy + tail), STR, 1.6) +
    path('M' + pt(gx, gy) + 'C' + pt(gx - 22, gy - 12) + ' ' + pt(gx - 26, gy + 12) + ' ' + pt(gx, gy), PAL.amber) +
    path('M' + pt(gx, gy) + 'C' + pt(gx + 22, gy - 12) + ' ' + pt(gx + 26, gy + 12) + ' ' + pt(gx, gy), PAL.amber) +
    circle(gx, gy, 3.6, shade(PAL.amber, -14));
}
add('balloons-three', 'Bunch of three balloons', 'balloons bunch three trio birthday party celebration helium ribbon colourful',
  svg(300, 400, bunch([[150, 80, 56, 72, 0, PAL.amber], [86, 128, 56, 72, -13, PAL.pink], [214, 128, 56, 72, 13, PAL.blue]], 150, 262, 100)));
add('balloons-five', 'Bunch of five balloons', 'balloons bunch five birthday party celebration helium ribbon colourful bouquet',
  svg(360, 430, bunch([[180, 78, 50, 64, 0, PAL.teal], [102, 106, 50, 64, -14, PAL.pink], [258, 106, 50, 64, 14, PAL.amber], [128, 168, 50, 64, -8, PAL.blue], [232, 168, 50, 64, 8, PAL.coral]], 180, 292, 100)));

/* a round balloon seen as a circle, for arches and clusters */
function roundBalloon(x, y, r, c) {
  return path(K.circ(x, y, r), c) + path('M' + pt(x, y - r) + 'A' + f(r) + ' ' + f(r) + ' 0 0 1 ' + pt(x, y + r) + 'A' + f(r * 0.62) + ' ' + f(r) + ' 0 0 0 ' + pt(x, y - r) + 'Z', shade(c, -10)) +
    ellipse(x - r * 0.4, y - r * 0.42, r * 0.17, r * 0.3, '#ffffff', { opacity: 0.5, transform: rot(35, x - r * 0.4, y - r * 0.42) });
}
/* a garland: big balloons at an even spacing along a curve, a smaller one tucked between each pair, alternating sides */
function balloonGarland(n, at, rb, rs, off, A, B, S) {
  let o = '';
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1), p = at(t);
    o += roundBalloon(p.x, p.y, rb, i % 2 ? B : A);
    if (i < n - 1) { const q = at((i + 0.5) / (n - 1)), sd = i % 2 ? 1 : -1; o += roundBalloon(q.x + q.nx * off * sd, q.y + q.ny * off * sd, rs, S); }
  }
  return o;
}
add('balloon-arch', 'Balloon arch', 'balloon arch garland entrance backdrop birthday wedding party baby shower decoration pink gold',
  svg(720, 400, balloonGarland(15, (t) => { const a = K.rad(180 + t * 180); return { x: 360 + 300 * Math.cos(a), y: 370 + 300 * Math.sin(a), nx: Math.cos(a), ny: Math.sin(a) }; }, 38, 23, 30, PAL.pink, shade(PAL.pink, 20), PAL.gold)));
add('balloon-cluster', 'Balloon garland cluster', 'balloon garland cluster corner organic balloons birthday party baby shower decoration blue gold',
  svg(700, 200, balloonGarland(12, (t) => ({ x: 56 + t * 588, y: 100 - Math.sin(t * Math.PI) * 40, nx: 0, ny: 1 }), 40, 25, 30, PAL.blue, shade(PAL.blue, 18), PAL.gold)));

/* ------------------------------------------------------------------ confetti, streamers, ribbons */
const CONF = [PAL.red, PAL.amber, PAL.teal, PAL.blue, PAL.pink, PAL.lime, PAL.violet];
function confettiPiece(x, y, c, kind, rnd) {
  const a = rnd() * 360;
  if (kind === 0) return circle(x, y, 5 + rnd() * 3, c);
  if (kind === 1) return rect(-4, -9, 8, 18, c, { rx: 1.5, transform: tr(x, y) + ' ' + rot(a) });
  if (kind === 2) return g(stroke('M-14 0C-9-9-5-9 0 0S9 9 14 0', c, 4), { transform: tr(x, y) + ' ' + rot(a) });
  if (kind === 3) return path(poly([[0, -9], [8, 7], [-8, 7]]), c, { transform: tr(x, y) + ' ' + rot(a) });
  return path(star(0, 0, 5, 9, 4), c, { transform: tr(x, y) + ' ' + rot(a) });
}
add('confetti-scatter', 'Confetti scatter', 'confetti scatter sprinkle party celebration birthday new year congratulations falling colourful shapes',
  (() => {
    const rnd = K.rng(21), pts = [];
    for (let tries = 0; tries < 4000 && pts.length < 64; tries++) {
      const x = 20 + rnd() * 560, y = 20 + rnd() * 360;
      if (pts.every(p => Math.hypot(p[0] - x, p[1] - y) > 44)) pts.push([x, y]);
    }
    return svg(600, 400, pts.map((p, i) => confettiPiece(p[0], p[1], CONF[i % 7], i % 5, rnd)).join(''));
  })());

function streamer(x, len, c, amp, per, w) {
  /* a flat twisted ribbon: its width follows |cos|, and the visible face flips light/dark at every pinch */
  const W = w * 1.25, seg = per / 2.4, cx = (y) => x + amp * 0.5 * Math.sin(y / per * Math.PI * 2) * Math.min(1, y / 50);
  let out = '';
  for (let k = 0; k * seg < len; k++) {
    const y0 = k * seg, y1 = Math.min(len, y0 + seg), L = [], R = [];
    for (let i = 0; i <= 6; i++) { const y = y0 + (y1 - y0) * i / 6, ww = W * Math.sin(Math.PI * (y - y0) / seg); L.push([cx(y) - ww, y]); R.push([cx(y) + ww, y]); }
    out += path(poly(L.concat(R.reverse())), k % 2 ? shade(c, -14) : shade(c, 8));
  }
  return out;
}
add('streamers-hanging', 'Hanging streamers', 'streamers crepe paper hanging party birthday celebration decoration ribbons colourful curly',
  svg(560, 380,
    [[40, 300, PAL.red, 14, 100], [100, 340, PAL.amber, 12, 100], [160, 280, PAL.teal, 15, 100], [220, 350, PAL.blue, 13, 100], [280, 300, PAL.pink, 14, 100], [340, 345, PAL.lime, 12, 100],
      [400, 290, PAL.violet, 15, 100], [460, 340, PAL.orange, 13, 100], [520, 300, PAL.sky, 14, 100]].map(a => streamer(a[0], a[1], a[2], a[3], a[4], 9)).join('') +
    rect(14, 2, 532, 12, '#8a7766', { rx: 6 })));

function curlRibbon(x, len, c, amp) {
  const p = []; for (let y = 0; y <= len; y += 5) p.push([x + amp * Math.sin(y / 20), y * 1]);
  let s = '';
  const half = [];
  for (let i = 0; i <= len; i += 4) { const t = i / 9; half.push([x + amp * Math.sin(t) * Math.min(1, i / 30), i + 8 * Math.cos(t)]); }
  return stroke(smooth(half, false), shade(c, -12), 7.5) + stroke(smooth(half, false), c, 5);
}
add('curly-ribbons', 'Curly gift ribbons', 'curly ribbons gift curl spiral party birthday present wrapping balloon decoration',
  svg(360, 260, [[60, 200, PAL.red, 34], [140, 230, PAL.amber, 30], [220, 210, PAL.teal, 34], [300, 190, PAL.pink, 30]].map(a => curlRibbon(a[0], a[1], a[2], a[3])).join('')));

/* ------------------------------------------------------------------ party hat, crown, popper, disco ball */
add('party-hat', 'Party hat with pom-pom', 'party hat cone birthday celebration pom pom stripes cap kids',
  (() => {
    const H = 170, W = 70, c = PAL.violet;
    const h = (y) => W * y / H, ry = (y) => 16 * y / H;
    const band = (y1, y2, col) => path('M' + pt(-h(y1), y1) + 'A' + f(h(y1)) + ' ' + f(ry(y1)) + ' 0 0 0 ' + pt(h(y1), y1) + 'L' + pt(h(y2), y2) + 'A' + f(h(y2)) + ' ' + f(ry(y2)) + ' 0 0 1 ' + pt(-h(y2), y2) + 'Z', col);
    const body = 'M0 0L' + pt(-W, H) + 'A' + f(W) + ' 16 0 0 0 ' + pt(W, H) + 'Z';
    const dots = [[-18, 120], [10, 134], [34, 118], [-34, 150], [-4, 156], [22, 148], [-8, 96], [14, 100]].map(d => circle(d[0], d[1], 3.5, '#ffffff', { opacity: 0.9 })).join('');
    return svg(200, 230,
      g(path(body, c) + band(46, 66, PAL.amber) + band(84, 104, PAL.amber) + dots +
        path('M0 0L' + pt(W, H) + 'A' + f(W) + ' 16 0 0 1 0 ' + f(H + 16) + 'Z', '#1f2430', { opacity: 0.14 }) +
        path('M0 0L' + pt(-W, H) + 'L' + pt(-W + 18, H) + 'Z', '#ffffff', { opacity: 0.16 }) +
        band(158, 172, PAL.amber).replace('fill="#fcbf49"', 'fill="#fcbf49"'), { transform: tr(100, 34) }) +
      path(scallop(100, 30, 19, 14, 3), shade(PAL.amber, -8)) + path(scallop(98.5, 28.5, 16, 12, 3), PAL.amber) + circle(92, 22, 4.5, '#ffffff', { opacity: 0.4 }));
  })());

add('crown', 'Golden crown', 'crown king queen princess birthday royal gold jewel party celebration winner',
  (() => {
    const gold = PAL.gold;
    const half = [[14, 126], [10, 50], [35, 86], [60, 32], [85, 80], [110, 14], [110, 126]];
    const L = poly(half), R = K.mirrorX(path(poly(half), shade(gold, -11), { stroke: shade(gold, -11), 'stroke-width': 5, 'stroke-linejoin': 'round' }), 110);
    const orbs = [[10, 50], [60, 32], [110, 14], [160, 32], [210, 50]].map(o => circle(o[0], o[1], 9, o[0] > 110 ? shade(gold, -4) : shade(gold, 10)) + circle(o[0] - 2.5, o[1] - 2.5, 2.6, '#ffffff', { opacity: 0.7 })).join('');
    const gem = (x, y, r, c) => circle(x, y, r, shade(c, -12)) + circle(x, y, r * 0.78, c) + circle(x - r * 0.28, y - r * 0.28, r * 0.24, '#ffffff', { opacity: 0.7 });
    return svg(224, 150,
      path(L, shade(gold, 6), { stroke: shade(gold, 6), 'stroke-width': 5, 'stroke-linejoin': 'round' }) + R + orbs +
      rect(12, 106, 196, 30, shade(gold, -6), { rx: 8 }) + rect(12, 106, 196, 8, shade(gold, 12), { rx: 4 }) +
      gem(110, 121, 10, PAL.red) + gem(55, 121, 7.5, PAL.blue) + gem(165, 121, 7.5, PAL.blue) + gem(110, 66, 7, PAL.red), '4 2 216 142').replace('viewBox="0 0 224 150"', 'viewBox="2 2 220 140"');
  })());

add('disco-ball', 'Disco ball', 'disco ball mirror ball dance party night club music retro sparkle celebration',
  (() => {
    const R = 100, cx = 120, cy = 140, rnd = K.rng(7), base = '#8fa3d6';
    let tiles = '';
    for (let la = -81; la < 81; la += 18) {
      const la2 = la + 18, n = Math.max(6, Math.round(12 * Math.cos(K.rad((la + la2) / 2))));
      for (let i = 0; i < n; i++) {
        const lo = -90 + i * 180 / n, lo2 = lo + 180 / n;
        const P = (a, b) => [cx + R * Math.cos(K.rad(a)) * Math.sin(K.rad(b)), cy - R * Math.sin(K.rad(a))];
        const mx = (lo + lo2) / 2, my = (la + la2) / 2;
        const light = 0.5 + 0.5 * (-Math.sin(K.rad(mx)) * 0.7 + Math.sin(K.rad(my)) * 0.6) - 0.08 * (1 - Math.cos(K.rad(mx)));
        const l = Math.max(-26, Math.min(26, (light - 0.5) * 60 + (rnd() - 0.5) * 22));
        tiles += path(poly([P(la, lo), P(la, lo2), P(la2, lo2), P(la2, lo)]), shade(base, l), { stroke: shade(base, -30), 'stroke-width': 0.8, 'stroke-linejoin': 'round' });
      }
    }
    const sp = (x, y, r) => path(K.poly([[x, y - r], [x + r * 0.22, y - r * 0.22], [x + r, y], [x + r * 0.22, y + r * 0.22], [x, y + r], [x - r * 0.22, y + r * 0.22], [x - r, y], [x - r * 0.22, y - r * 0.22]]), shade(base, 24));
    return svg(240, 270,
      rect(117, 4, 6, 20, '#4a4f60', { rx: 3 }) + rect(106, 22, 28, 22, '#4a4f60', { rx: 5 }) +
      circle(cx, cy, R + 1, shade(base, -34)) + tiles +
      sp(30, 50, 15) + sp(212, 60, 11) + sp(214, 226, 13) + sp(28, 228, 9));
  })());

/* ------------------------------------------------------------------ bows and gift boxes */
function bow(c, a) {
  const loop = 'M0 0C-8-34-50-40-46-8C-44 10-12 8 0 0Z', hole = 'M-5-5C-12-22-34-24-34-9C-33 0-14 0-5-5Z';
  const tail = 'M-3 3L-30 50L-17 48L-9 58L3 8Z';
  const half = path(tail, shade(c, -12)) + path(loop, c) + path(hole, shade(c, -16)) + path('M-6-6C-16-28-40-30-44-12', 'none', { stroke: shade(c, 14), 'stroke-width': 3, 'stroke-linecap': 'round', opacity: 0.8 });
  return half + K.mirrorX(path(tail, shade(c, -18)) + path(loop, shade(c, -6)) + path(hole, shade(c, -22)), 0) +
    rect(-9, -8, 18, 17, shade(c, 6), { rx: 5 }) + rect(-9, -8, 7, 17, shade(c, 16), { rx: 3.5, opacity: 0.8 });
}
add('gift-box-red', 'Gift box with gold bow', 'gift box present birthday christmas wedding surprise ribbon bow red gold wrapped',
  (() => {
    const c = PAL.red, r = PAL.gold;
    return svg(240, 240,
      rect(32, 108, 176, 118, c) + rect(32, 108, 88, 118, shade(c, 6)) + rect(120, 108, 88, 118, shade(c, -8)) +
      rect(104, 108, 32, 118, r) + rect(104, 108, 14, 118, shade(r, 10)) +
      rect(32, 108, 176, 12, '#1f2430', { opacity: 0.18 }) +
      rect(22, 78, 196, 36, shade(c, 10), { rx: 4 }) + rect(22, 78, 98, 36, shade(c, 18), { rx: 4 }) + rect(22, 104, 196, 10, shade(c, -16), { rx: 3 }) +
      rect(104, 78, 32, 36, r) + rect(104, 78, 14, 36, shade(r, 10)) + rect(104, 104, 32, 10, shade(r, -14)) +
      g(bow(r), { transform: tr(120, 80) }), '14 24 212 206');
  })());

add('gift-box-tall', 'Tall gift box with ribbon', 'gift box present tall birthday christmas surprise ribbon bow teal pink wrapped',
  (() => {
    const c = PAL.teal, r = PAL.pink;
    return svg(200, 260,
      rect(30, 70, 140, 176, c) + rect(30, 70, 70, 176, shade(c, 7)) + rect(100, 70, 70, 176, shade(c, -9)) +
      rect(22, 52, 156, 38, shade(c, 4), { rx: 5 }) + rect(22, 52, 78, 38, shade(c, 12), { rx: 5 }) + path(K.rrect(100, 52, 78, 38, [0, 5, 5, 0]), shade(c, -8)) +
      rect(22, 84, 156, 8, shade(c, -18), { rx: 3 }) +
      rect(30, 138, 140, 30, r) + rect(30, 138, 70, 30, shade(r, 8)) + rect(100, 138, 70, 30, shade(r, -8)) +
      [0, 1, 2, 3, 4, 5].map(i => circle(48 + i * 21, 153, 3.2, '#ffffff', { opacity: 0.85 })).join('') +
      g(bow(r), { transform: tr(100, 150) + ' scale(0.9)' }), '0 0 200 260').replace('viewBox="0 0 200 260"', 'viewBox="18 20 164 232"');
  })());

add('gift-box-round', 'Round hat box gift', 'gift box round hat box present birthday wedding cylinder ribbon bow purple gold',
  (() => {
    const c = PAL.violet, r = PAL.amber;
    return svg(240, 230,
      path('M30 100V196A90 20 0 0 0 210 196V100Z', c) +
      path('M120 100H210V196A90 20 0 0 1 120 216Z', shade(c, -9)) + path('M30 100V196A90 20 0 0 0 54 211V100Z', shade(c, 8)) +
      path('M30 150A90 20 0 0 0 210 150V172A90 20 0 0 1 30 172Z', r) + path('M120 170V192A90 20 0 0 1 30 172V150A90 20 0 0 0 120 170Z', shade(r, 8)) +
      ellipse(120, 100, 98, 22, shade(c, 4)) + rect(22, 76, 196, 26, shade(c, 6)) +
      path('M22 76V102A98 22 0 0 0 218 102V76Z', shade(c, 6)) + ellipse(120, 76, 98, 22, shade(c, 14)) + ellipse(120, 76, 82, 17, shade(c, 8)) +
      path('M120 98V76', 'none') +
      g(bow(r), { transform: tr(120, 78) + ' scale(0.95)' }), '0 0 240 230').replace('viewBox="0 0 240 230"', 'viewBox="14 24 212 200"');
  })());

/* ------------------------------------------------------------------ popper, cake, fireworks, sparkles */
const sparkle4 = (x, y, R, c, k) => path('M' + pt(x, y - R) + 'Q' + pt(x + R * (k || 0.08), y - R * (k || 0.08)) + ' ' + pt(x + R, y) + 'Q' + pt(x + R * (k || 0.08), y + R * (k || 0.08)) + ' ' + pt(x, y + R) +
  'Q' + pt(x - R * (k || 0.08), y + R * (k || 0.08)) + ' ' + pt(x - R, y) + 'Q' + pt(x - R * (k || 0.08), y - R * (k || 0.08)) + ' ' + pt(x, y - R) + 'Z', c);

add('party-popper', 'Party popper bursting', 'party popper confetti burst celebration birthday new year streamers pop cone surprise',
  (() => {
    const c = PAL.coral, h = 150, W = 40;
    const hw = (y) => W * (1 - y / h);                         /* half width at distance y from the mouth, y=0 mouth */
    const bandP = (y1, y2, col) => path(poly([[-hw(y1), -y1], [hw(y1), -y1], [hw(y2), -y2], [-hw(y2), -y2]]), col);
    /* cone in local coords: mouth at (0,0) opening upwards, apex at (0,150)... drawn pointing down then rotated */
    const cone = path(poly([[-W, 0], [W, 0], [0, h]]), c) + path(poly([[0, 0], [W, 0], [0, h]]), shade(c, -9)) +
      path(poly([[-hw(40), 40], [hw(40), 40], [hw(62), 62], [-hw(62), 62]]), PAL.amber) + path(poly([[-hw(98), 98], [hw(98), 98], [hw(120), 120], [-hw(120), 120]]), PAL.amber) +
      path(poly([[0, 40], [hw(40), 40], [hw(62), 62], [0, 62]]), shade(PAL.amber, -8)) + path(poly([[0, 98], [hw(98), 98], [hw(120), 120], [0, 120]]), shade(PAL.amber, -8)) +
      ellipse(0, 0, W, 9, shade(c, -30)) + ellipse(0, -1, W - 5, 6, shade(c, -42)) + stroke('M-' + f(W) + ' 0A' + f(W) + ' 9 0 0 1 ' + f(W) + ' 0', shade(c, 10), 4);
    const cx = 190, cy = 250;      /* mouth centre; the cone hangs from it, so rotate to point down-left */
    let burst = '';
    const rr = K.rng(9);
    const dirs = [-110, -92, -74, -56, -38, -20, -2, -128, 16];
    const cols = [PAL.pink, PAL.amber, PAL.teal, PAL.blue, PAL.violet, PAL.lime];
    dirs.forEach((a, i) => {
      const len = 90 + (i % 3) * 36 + rr() * 26, A = K.rad(a + 0), ux = Math.cos(A), uy = Math.sin(A);
      const x1 = cx + ux * 10, y1 = cy + uy * 10, x2 = x1 + ux * len, y2 = y1 + uy * len;
      const mx = (x1 + x2) / 2 - uy * 26 * (i % 2 ? 1 : -1), my = (y1 + y2) / 2 + ux * 26 * (i % 2 ? 1 : -1);
      burst += stroke('M' + pt(x1, y1) + 'Q' + pt(mx, my) + ' ' + pt(x2, y2), cols[i % 6], 5);
      const kind = i % 5, c2 = cols[(i + 3) % 6];
      burst += confettiPiece(x2 + ux * 20, y2 + uy * 20, c2, kind, rr);
    });
    for (let i = 0; i < 12; i++) { const A = K.rad(-130 + rr() * 140), d = 50 + rr() * 150; burst += confettiPiece(cx + Math.cos(A) * d, cy + Math.sin(A) * d, cols[i % 6], i % 5, rr); }
    return svg(400, 400, burst + g(cone, { transform: tr(cx, cy) + ' ' + rot(40) }));
  })());

/* drips along a frosting edge: path from (x0,y) to (x1,y) with rounded drips hanging down */
function frost(x0, x1, yTop, yb, drips) {
  let d = 'M' + pt(x0, yTop) + 'H' + f(x1) + 'V' + f(yb);
  drips.slice().sort((a, b) => b[0] - a[0]).forEach(dr => { const [cx, w, l] = dr; d += 'H' + f(cx + w / 2) + 'V' + f(yb + l - w / 2) + 'A' + f(w / 2) + ' ' + f(w / 2) + ' 0 0 1 ' + pt(cx - w / 2, yb + l - w / 2) + 'V' + f(yb); });
  return d + 'H' + f(x0) + 'Z';
}
function candle(x, y, c) {
  return rect(x - 5, y, 10, 40, '#ffffff', { rx: 2 }) + rect(x - 5, y + 8, 10, 6, c) + rect(x - 5, y + 22, 10, 6, c) + rect(x + 1.5, y, 3.5, 40, '#1f2430', { opacity: 0.1, rx: 1.5 }) +
    stroke('M' + pt(x, y) + 'V' + f(y - 5), '#4a3b34', 1.8) +
    circle(x, y - 17, 17, '#ffd23f', { opacity: 0.22 }) + path('M' + pt(x, y - 30) + 'C' + pt(x + 10, y - 17) + ' ' + pt(x + 8, y - 6) + ' ' + pt(x, y - 6) + 'C' + pt(x - 8, y - 6) + ' ' + pt(x - 10, y - 17) + ' ' + pt(x, y - 30) + 'Z', PAL.orange) +
    path('M' + pt(x, y - 22) + 'C' + pt(x + 5, y - 15) + ' ' + pt(x + 4, y - 9) + ' ' + pt(x, y - 9) + 'C' + pt(x - 4, y - 9) + ' ' + pt(x - 5, y - 15) + ' ' + pt(x, y - 22) + 'Z', PAL.yellow);
}
add('birthday-cake', 'Birthday cake with candles', 'birthday cake candles frosting drips two tier party celebration dessert happy birthday pink',
  (() => {
    const sp = '#f4d9a8', fr = PAL.pink, fr2 = shade(PAL.pink, 20);
    const tier = (x, y, w, h, topH, dr, fc) => rect(x, y, w, h, sp, { rx: 8 }) + rect(x + w * 0.74, y, w * 0.26, h, '#1f2430', { opacity: 0.08 }) +
      path(frost(x, x + w, y, y + topH, dr), fc) + path(K.rrect(x, y - 10, w, 22, [8, 8, 0, 0]), shade(fc, 8)) +
      [0, 1, 2, 3, 4, 5, 6, 7, 8].filter(i => x + 14 + i * (w - 28) / 8 > x).map(i => circle(x + 14 + i * (w - 28) / 8, y + h - 9, 4.2, '#ffffff', { opacity: 0.9 })).join('');
    return svg(320, 330,
      ellipse(160, 308, 150, 16, '#cfd6e2') + ellipse(160, 304, 150, 15, '#eef1f6') +
      tier(34, 214, 252, 90, 26, [[70, 16, 22], [125, 14, 34], [190, 16, 20], [246, 14, 30]], fr) +
      tier(70, 134, 180, 80, 24, [[100, 14, 30], [146, 14, 20], [206, 14, 34]], fr2) +
      ellipse(160, 126, 90, 10, shade(fr2, 10)) +
      candle(118, 91, PAL.blue) + candle(160, 85, PAL.teal) + candle(202, 91, PAL.amber));
  })());

add('firework-burst', 'Firework burst', 'firework burst explosion new year diwali celebration festival sparks night sky pyrotechnics',
  (() => {
    const cx = 160, cy = 160;
    let s = '';
    for (let i = 0; i < 12; i++) {
      const a = i * 30 - 90, c = i % 2 ? PAL.orange : PAL.red;
      s += g(path('M44 0L124-5A5 5 0 0 1 124 5Z', c) + circle(140, 0, 6, i % 2 ? PAL.amber : PAL.coral), { transform: tr(cx, cy) + ' ' + rot(a) });
      s += g(path('M30 0L70-3.5A3.5 3.5 0 0 1 70 3.5Z', PAL.gold), { transform: tr(cx, cy) + ' ' + rot(a + 15) });
      s += g(circle(110, 0, 3.4, PAL.gold), { transform: tr(cx, cy) + ' ' + rot(a + 15) });
    }
    return svg(320, 320, s + sparkle4(cx, cy, 22, PAL.yellow, 0.14) + circle(cx, cy, 6, '#ffffff'));
  })());

add('sparkle-cluster', 'Sparkle cluster', 'sparkle stars twinkle shine glitter magic celebration new year party shimmer decoration',
  svg(300, 300,
    sparkle4(150, 140, 100, PAL.gold, 0.1) + sparkle4(150, 140, 56, PAL.yellow, 0.16) +
    sparkle4(238, 62, 40, PAL.amber, 0.1) + sparkle4(62, 236, 34, PAL.amber, 0.1) + sparkle4(246, 236, 22, PAL.gold, 0.1) + sparkle4(52, 54, 18, PAL.gold, 0.1) +
    circle(272, 140, 6, PAL.gold) + circle(30, 140, 5, PAL.gold) + circle(190, 268, 5, PAL.yellow) + circle(110, 24, 5, PAL.yellow)));

/* ------------------------------------------------------------------ more party pieces */
add('cupcake', 'Cupcake with cherry', 'cupcake cake muffin dessert bakery birthday party sweet frosting cherry treat',
  (() => {
    const c = PAL.teal, fr = PAL.pink;
    let wrap = '';
    for (let i = 0; i < 8; i++) {
      const xt = 40 + i * 15, xb = 58 + i * 10.5;
      wrap += path(poly([[xt, 118], [xt + 15, 118], [xb + 10.5, 212], [xb, 212]]), i % 2 ? shade(c, -8) : shade(c, 6));
    }
    return svg(200, 230,
      wrap + path(K.rrect(36, 112, 128, 12, 5), shade(c, -14)) + path('M58 212H142L146 218H54Z', shade(c, -18)) +
      ellipse(100, 112, 70, 24, fr) + ellipse(100, 90, 56, 22, shade(fr, 6)) + ellipse(100, 68, 40, 19, shade(fr, 12)) +
      path('M76 60C80 44 92 36 100 26C108 36 120 44 124 60Z', shade(fr, 16)) +
      stroke('M52 108C70 126 130 126 148 108', shade(fr, -14), 3, { opacity: 0.6 }) +
      stroke('M60 88C76 100 124 100 140 88', shade(fr, -10), 3, { opacity: 0.55 }) +
      stroke('M72 70C86 80 114 80 128 70', shade(fr, -4), 3, { opacity: 0.5 }) +
      ellipse(70, 100, 7, 3, '#ffffff', { opacity: 0.45, transform: rot(-20, 70, 100) }) + ellipse(82, 66, 6, 2.6, '#ffffff', { opacity: 0.45, transform: rot(-30, 82, 66) }) +
      stroke('M100 22C100 12 108 6 116 4', '#2f7a52', 3) + circle(100, 28, 13, PAL.red) + path('M100 15A13 13 0 0 1 100 41A7 13 0 0 0 100 15Z', shade(PAL.red, -10)) + ellipse(95, 23, 3.5, 5, '#ffffff', { opacity: 0.55, transform: rot(25, 95, 23) }), '28 0 144 230');
  })());

add('paper-rosette', 'Paper rosette fan', 'paper rosette fan pleated paper decoration party backdrop wedding birthday hanging round',
  (() => {
    const cx = 110, cy = 110, c = PAL.coral;
    const ring = (R, n, c1, c2) => { let s = ''; for (let i = 0; i < n; i++) { const a0 = -90 + i * 360 / n, a1 = a0 + 360 / n; s += path(poly([[cx, cy], polar(cx, cy, R, a0), polar(cx, cy, R, a1)]), i % 2 ? c1 : c2, { stroke: i % 2 ? c1 : c2, 'stroke-width': 0.6, 'stroke-linejoin': 'round' }); } return s; };
    return svg(220, 220,
      path(K.circ(cx, cy, 104), shade(c, -14)) + ring(104, 40, shade(c, -12), c) + path(K.circ(cx, cy, 66), c) + ring(66, 32, shade(c, 4), shade(c, 14)) +
      path(K.circ(cx, cy, 34), shade(c, 18)) + ring(34, 20, shade(c, 12), shade(c, 22)) +
      circle(cx, cy, 15, PAL.gold) + circle(cx - 3, cy - 3, 9, shade(PAL.gold, 12)) + circle(cx - 5, cy - 5, 3, '#ffffff', { opacity: 0.7 }), '4 4 212 212');
  })());

add('gift-bow', 'Ribbon gift bow', 'bow ribbon gift present wrapping tie decoration birthday christmas red knot',
  svg(240, 200, g(bow(PAL.red), { transform: tr(120, 70) + ' scale(2.3)' }), '14 -2 212 200'));

add('pinwheel', 'Paper pinwheel', 'pinwheel windmill toy paper party birthday kids carnival spinner colourful decoration',
  (() => {
    const cols = [PAL.red, PAL.amber, PAL.teal, PAL.blue];
    let s = rect(-3, 4, 6, 150, shade(PAL.tan, -4), { rx: 3 }) + rect(-3, 4, 2.5, 150, shade(PAL.tan, 10), { rx: 1.2 });
    for (let k = 0; k < 4; k++) s += g(path(poly([[0, 0], [0, -84], [64, -64]]), cols[k]) + path(poly([[0, 0], [64, -64], [40, -20]]), shade(cols[k], -14)), { transform: rot(k * 90) });
    s += circle(0, 0, 10, PAL.gold) + circle(-2.5, -2.5, 5, shade(PAL.gold, 14));
    return svg(200, 260, g(s, { transform: tr(100, 100) }), '10 8 180 250');
  })());

/*END*/
/* tight viewBoxes measured from the drawings (id slug: 'x y w h') */
const VB = {
  'balloon-single': '20 4 150 288', 'balloon-heart': '4 4 182 290', 'balloon-star': '10 4 180 304', 'balloons-three': '10 4 280 362',
  'balloons-five': '32 8 296 388', 'crown': '-2 4 226 140', 'balloon-arch': '16 14 702 400', 'balloon-cluster': '10 0 680 146', 'birthday-cake': '4 44 312 286', 'gift-box-red': '14 44 212 188', 'gift-bow': '8 0 224 208', 'party-popper': '56 36 348 362', 'disco-ball': '8 0 224 246'
};
items.forEach(it => { const v = VB[it.id.slice(7)]; if (v) it.svg = it.svg.replace(/viewBox="[^"]*"/, 'viewBox="' + v + '"'); });

module.exports = { pack: { id: 'gfx-party', title: 'Garlands & party', group: 'design', tags: 'garland bunting party celebration decoration' }, items };
