'use strict';
/* Callouts, notes & doodles: drawn for JustEdit (tools/illustrations/graphics/kit.js). No words: people add their own text. */
const K = require('../kit');
const { f, pt, svg, path, rect, circle, ellipse, g, poly, rrect, circ, shade, PAL, star, stroke, line, tr, rot, smooth, polar, rng, mirrorX } = K;

const items = [];
const add = (id, title, tags, s) => items.push({ id: 'gx-cal-' + id, title, tags, svg: s });
const INK = PAL.ink;
const glint = (x1, y1, x2, y2, sw) => line(x1, y1, x2, y2, '#ffffff', sw || 7, { opacity: 0.4 });

/* rounded speech bubble body with a curved tail under the bottom edge.
   (x,y,w,h) body, r corner, bx base start, tw base width, tipx/tipy tail tip */
function bubble(x, y, w, h, r, bx, tw, tipx, tipy) {
  const b = y + h, R = Math.min(r, w / 2, h / 2), e = (v) => f(v);
  return 'M' + pt(x + R, y) + 'H' + e(x + w - R) + 'A' + e(R) + ' ' + e(R) + ' 0 0 1 ' + pt(x + w, y + R) + 'V' + e(b - R) +
    'A' + e(R) + ' ' + e(R) + ' 0 0 1 ' + pt(x + w - R, b) + 'H' + e(bx + tw) +
    'Q' + pt(bx + tw * 0.55, b + (tipy - b) * 0.55) + ' ' + pt(tipx, tipy) +
    'Q' + pt(bx + tw * 0.05, b + (tipy - b) * 0.45) + ' ' + pt(bx, b) +
    'H' + e(x + R) + 'A' + e(R) + ' ' + e(R) + ' 0 0 1 ' + pt(x, b - R) + 'V' + e(y + R) + 'A' + e(R) + ' ' + e(R) + ' 0 0 1 ' + pt(x + R, y) + 'Z';
}
const withShadow = (d, c, dy) => path(d, shade(c, -14), { transform: tr(0, dy || 7) }) + path(d, c);

/* ===================================================== speech bubbles */
{
  const c = PAL.blue, d = bubble(20, 16, 360, 210, 62, 78, 62, 52, 292);
  add('bubble-round', 'Rounded speech bubble', 'speech bubble chat talk say quote comment message blue rounded', svg(400, 306, withShadow(d, c) + glint(60, 52, 130, 52)));
}
{
  const c = PAL.coral, d = bubble(20, 16, 360, 200, 16, 66, 84, 60, 282);
  add('bubble-square', 'Speech bubble with a corner tail', 'speech bubble chat talk comment message rectangular coral caption', svg(400, 300, mirrorX(withShadow(d, c), 200) + glint(44, 40, 100, 40)));
}
{
  /* cloud-shaped thought bubble from overlapping circles, with trailing dots */
  const c = PAL.violet;
  const blobs = [[110, 150, 62], [190, 112, 70], [276, 128, 64], [320, 190, 54], [250, 218, 60], [158, 222, 56], [78, 200, 48], [200, 170, 80]];
  const body = blobs.map(b => circle(b[0], b[1], b[2], c)).join('');
  const sh = blobs.map(b => circle(b[0], b[1], b[2], shade(c, -14))).join('');
  add('bubble-thought', 'Cloud thought bubble', 'thought bubble cloud thinking idea think dream daydream purple', svg(400, 360,
    g(sh, { transform: tr(0, 7) }) + body + glint(120, 112, 160, 92, 8) +
    g(circle(116, 300, 24, shade(c, -14)), { transform: tr(0, 5) }) + circle(116, 300, 24, c) +
    g(circle(66, 336, 13, shade(c, -14)), { transform: tr(0, 4) }) + circle(66, 336, 13, c), '0 0 400 360'));
}
{
  /* spiky shout burst: irregular points around an ellipse, joins softened */
  const c = PAL.yellow, r = rng(7), pts = [], n = 18;
  for (let i = 0; i < n * 2; i++) {
    const a = -90 + i * 180 / n, rr = i % 2 ? 0.7 : (0.97 + (r() - 0.5) * 0.14);
    pts.push([200 + 180 * rr * Math.cos(K.rad(a)), 150 + 128 * rr * Math.sin(K.rad(a))]);
  }
  const d = poly(pts), o = { 'stroke-linejoin': 'round', 'stroke-width': 8 };
  add('bubble-shout', 'Spiky shout bubble', 'shout burst explosion comic bang pow spiky speech bubble yell sale yellow', svg(400, 310,
    path(d, shade(c, -16), Object.assign({ stroke: shade(c, -16), transform: tr(0, 7) }, o)) + path(d, c, Object.assign({ stroke: c }, o)) +
    '', '0 0 400 310'));
}
{
  /* comic oval bubble */
  const c = PAL.teal;
  const d = 'M200 20C306 20 384 70 384 132C384 194 306 244 200 244C174 244 150 241 128 236C112 262 86 280 46 290C68 268 76 252 78 228C46 208 16 174 16 132C16 70 94 20 200 20Z';
  add('bubble-oval', 'Oval comic speech bubble', 'speech bubble oval comic talk chat say teal round cartoon', svg(400, 306, withShadow(d, c) + glint(80, 76, 130, 52, 8)));
}
{
  /* two overlapping chat bubbles */
  const a = PAL.indigo, b = PAL.amber;
  const d1 = bubble(20, 18, 250, 150, 40, 54, 44, 38, 218);
  const mine = mirrorX(bubble(20, 0, 250, 140, 40, 54, 44, 38, 194), 0);
  const d2 = bubble(150, 106, 250, 150, 40, 300, 44, 380, 306);
  add('bubble-chat-pair', 'Two chat bubbles', 'chat conversation messages dialogue talk reply two bubbles comments indigo amber', svg(420, 330,
    withShadow(d1, a) + glint(46, 48, 96, 48) + g(path(d2, shade(b, -14), { transform: tr(0, 7) }) + path(d2, b), {}) + stroke('M190 156H310M190 190H270', shade(b, -22), 11, { opacity: 0.55 }) +
    stroke('M52 78H170M52 108H128', '#ffffff', 11, { opacity: 0.6 }), '0 0 420 330'));
}
{
  /* outline only bubble */
  const d = bubble(24, 24, 352, 200, 58, 82, 58, 58, 290);
  add('bubble-outline', 'Outlined speech bubble', 'speech bubble outline line stroke chat talk comment minimal hollow transparent', svg(400, 310, stroke(d, PAL.navy, 12)));
}
{
  /* typing indicator bubble */
  const c = PAL.green, d = bubble(20, 20, 280, 130, 65, 84, 44, 62, 190);
  add('bubble-typing', 'Typing bubble with three dots', 'typing chat message dots waiting reply messenger bubble ellipsis green', svg(320, 212,
    withShadow(d, c) + circle(100, 85, 17, '#ffffff') + circle(160, 85, 17, '#ffffff', { opacity: 0.85 }) + circle(220, 85, 17, '#ffffff', { opacity: 0.65 }), '0 0 320 212'));
}

/* ===================================================== paper & tape */
const jit = (r, a) => (r() - 0.5) * 2 * a;
/* a torn edge: points from (x0,y0) to (x1,y1) with seeded jitter sideways */
function tornEdge(x0, y0, x1, y1, amp, step, r) {
  const L = Math.hypot(x1 - x0, y1 - y0), n = Math.max(2, Math.round(L / step)), nx = -(y1 - y0) / L, ny = (x1 - x0) / L, out = [];
  for (let i = 1; i < n; i++) { const t = i / n, j = jit(r, amp); out.push([x0 + (x1 - x0) * t + nx * j, y0 + (y1 - y0) * t + ny * j]); }
  return out;
}
{
  const c = PAL.yellow, hi = shade(c, 7);
  const body = 'M16 16H296V228L226 296H16Z';
  add('sticky-note', 'Sticky note with curled corner', 'sticky note post-it memo reminder paper yellow note curl corner', svg(320, 316,
    path('M24 30H304V234L234 304H24Z', '#1f2430', { opacity: 0.12 }) + path(body, c) + path('M16 16H296V50H16Z', hi) +
    path('M296 228Q262 236 244 232Q232 232 228 246L226 296Z', shade(c, -9)), '0 0 320 316'));
}
{
  const c = PAL.amber, pin = PAL.red;
  add('pinned-note', 'Square note with a push pin', 'pinned note push pin paper memo reminder board pin thumbtack notice', svg(320, 340,
    g(path('M0 0H280V280H0Z', '#1f2430', { opacity: 0.13, transform: tr(10, 14) }) + path('M0 0H280V280H0Z', c) + path('M0 0H280V30H0Z', shade(c, 8)), { transform: tr(18, 38) + ' ' + rot(-3, 140, 140) }) +
    ellipse(172, 70, 22, 9, '#1f2430', { opacity: 0.18 }) +
    circle(158, 56, 27, shade(pin, -16)) + circle(158, 52, 27, pin) + circle(150, 43, 9, '#ffffff', { opacity: 0.55 }), '0 0 320 340'));
}
{
  /* torn coloured paper with a white fibre edge along the bottom */
  const rn = K.rng(11), rn2 = K.rng(23);
  const top = [[20, 40]].concat(tornEdge(20, 40, 380, 34, 2, 30, rn2), [[380, 34]]);
  const right = [[384, 150], [378, 214]];
  const bot = tornEdge(378, 214, 22, 222, 10, 12, rn);
  const left = [[16, 130]];
  const fibre = poly(top.concat(right, bot.map(p => [p[0], p[1] + 9]), [[22, 231]], left));
  const paper = poly(top.concat(right, tornEdge(378, 206, 22, 208, 8, 13, K.rng(5)), [[22, 208]], left));
  const c = PAL.rose;
  add('torn-paper', 'Torn paper strip', 'torn paper rip ripped scrap strip note label background pink rough edge', svg(400, 262,
    path(fibre, '#1f2430', { opacity: 0.12, transform: tr(4, 8) }) + path(fibre, '#fffaf0') + path(paper, c), '0 0 400 262'));
}
{
  /* lined notebook scrap with punched holes */
  const lines = [0, 1, 2, 3, 4, 5].map(i => line(62, 92 + i * 42, 326, 92 + i * 42, PAL.sky, 3, { opacity: 0.9 })).join('');
  add('notebook-paper', 'Lined notebook paper with holes', 'notebook paper lined sheet note school homework page holes margin writing letter', svg(360, 380,
    path(rrect(24, 22, 320, 340, 8), '#1f2430', { opacity: 0.12 }) + path(rrect(20, 14, 320, 340, 8), '#ffffff') + path(rrect(20, 14, 320, 340, 8), 'none', { stroke: '#d9dde6', 'stroke-width': 2 }) +
    lines + line(86, 14, 86, 354, PAL.red, 3, { opacity: 0.75 }) +
    [113, 197, 281].map(y => circle(42, y, 11, '#e9ecf2') + circle(42, y + 2, 9, '#cfd5e0')).join(''), '0 0 360 380'));
}
{
  /* kraft tag with a reinforced hole and a string */
  const c = PAL.tan;
  const tag = 'M78 10H222L262 62V338Q262 352 248 352H52Q38 352 38 338V62Z';
  add('kraft-tag', 'Kraft paper gift tag', 'kraft tag gift label price tag brown paper string hang hole luggage handmade', svg(300, 380,
    path(tag, '#1f2430', { opacity: 0.13, transform: tr(8, 10) }) + path(tag, c) + path('M78 10H222L262 62H38Z', shade(c, -8)) +
    path('M62 96H238V330H62Z', 'none', { stroke: shade(c, -18), 'stroke-width': 3, 'stroke-dasharray': '10 9', opacity: 0.7, 'stroke-linecap': 'round' }) +
    circle(150, 52, 26, shade(c, 14)) + circle(150, 52, 26, 'none', { stroke: shade(c, -14), 'stroke-width': 3 }) + circle(150, 52, 13, '#fffaf0') +
    stroke('M150 52C150 22 188 6 214 8C240 10 258 30 246 44', PAL.red, 6, { opacity: 0.9 }), '0 0 300 380'));
}
{
  /* masking tape with torn ends */
  const c = '#e8d3a8', r1 = K.rng(3), r2 = K.rng(9);
  const left = [], right = [];
  for (let i = 0; i <= 9; i++) { const y = 20 + i * 14.4; left.push([18 + (i % 2 ? 7 : -1) + jit(r1, 2), y]); right.push([382 - (i % 2 ? 7 : -1) + jit(r2, 2), y]); }
  const d = poly(left.concat(right.slice().reverse()));
  add('tape-masking', 'Masking tape strip', 'masking tape strip sticky tape adhesive beige torn paper craft label scrapbook', svg(400, 170,
    path(d, '#1f2430', { opacity: 0.12, transform: tr(0, 6) }) + path(d, c, { opacity: 0.95 }) +
    [34, 58, 80, 104, 126].map((y, i) => line(60 + (i * 37) % 60, y + 2, 140 + (i * 53) % 150, y + 2, shade(c, -10), 2.5, { opacity: 0.55 })).join('') +
    path('M40 30H360V44H40Z', '#ffffff', { opacity: 0.25 }), '0 0 400 170'));
}
/* Sutherland-Hodgman clip of a polygon to a rectangle */
function clipRect(pts, x0, y0, x1, y1) {
  const edges = [[(p) => p[0] >= x0, (a, b) => [x0, a[1] + (b[1] - a[1]) * (x0 - a[0]) / (b[0] - a[0])]], [(p) => p[0] <= x1, (a, b) => [x1, a[1] + (b[1] - a[1]) * (x1 - a[0]) / (b[0] - a[0])]], [(p) => p[1] >= y0, (a, b) => [a[0] + (b[0] - a[0]) * (y0 - a[1]) / (b[1] - a[1]), y0]], [(p) => p[1] <= y1, (a, b) => [a[0] + (b[0] - a[0]) * (y1 - a[1]) / (b[1] - a[1]), y1]]];
  let out = pts;
  for (const [inside, cut] of edges) { const inp = out; out = []; inp.forEach((cur, i) => { const prev = inp[(i + inp.length - 1) % inp.length]; if (inside(cur)) { if (!inside(prev)) out.push(cut(prev, cur)); out.push(cur); } else if (inside(prev)) out.push(cut(prev, cur)); }); if (!out.length) break; }
  return out;
}
function washi(id, title, tags, c, pattern) {
  const w = 400, h = 120, zig = (x0, dir) => { const p = []; for (let i = 0; i <= 8; i++) p.push([x0 + (i % 2 ? dir * 7 : 0), 10 + i * 12.5]); return p; };
  const d = poly(zig(14, 1).concat(zig(386, -1).reverse()));
  const cid = 'w' + id.replace(/[^a-z]/g, '');
  add(id, title, tags, svg(w, h + 20,
    path(d, '#1f2430', { opacity: 0.1, transform: tr(0, 6) }) + path(d, c) +
    '<defs><clipPath id="' + cid + '"><path d="' + d + '"/></clipPath></defs>' + g(pattern(c, w, h), { 'clip-path': 'url(#' + cid + ')' }) +
    path(d, '#ffffff', { opacity: 0.12 }), '0 4 400 118'));
}
washi('tape-washi-stripes', 'Striped washi tape', 'washi tape stripes decorative tape scrapbook planner journal diagonal pink', PAL.pink, (c) => {
  let s = ''; for (let x = -60; x < 400; x += 40) { const q = clipRect([[x, 130], [x + 20, 130], [x + 70, 0], [x + 50, 0]], 4, 4, 396, 126); if (q.length > 2) s += path(poly(q), '#ffffff', { opacity: 0.55 }); } return s;
});
washi('tape-washi-dots', 'Polka dot washi tape', 'washi tape polka dots decorative tape scrapbook planner journal cute teal', PAL.teal, (c) => {
  let s = ''; for (let r = 0; r < 3; r++) for (let x = 0; x < 10; x++) s += circle(30 + x * 38 + (r % 2 ? 19 : 0), 28 + r * 32, 8, '#ffffff', { opacity: 0.85 }); return s;
});
washi('tape-washi-zigzag', 'Zigzag washi tape', 'washi tape zigzag chevron decorative tape scrapbook planner journal violet', PAL.violet, (c) => {
  let s = ''; for (const y of [34, 64, 94]) { const p = []; for (let i = 0; i <= 18; i++) p.push([i * 22 + 4, y + (i % 2 ? 9 : -9)]); s += stroke(poly(p, false), '#ffffff', 5, { opacity: 0.8 }); } return s;
});
/* ===================================================== brush & marker */
{
  const c = PAL.blue;
  const d = 'M16 128C70 40 190 14 384 52C270 44 150 62 96 118C70 140 36 146 16 128Z';
  add('brush-swash', 'Paint swash', 'paint swash swoosh brush stroke curve flourish blue accent underline background', svg(400, 160,
    path(d, c) + path('M48 112C96 62 190 36 330 46', 'none', { stroke: shade(c, 14), 'stroke-width': 5, 'stroke-linecap': 'round', opacity: 0.7 }), '0 0 400 160'));
}
{
  const c = '#ffe45c', body = 'M34 34L376 26Q398 26 394 48L386 90Q383 104 366 104L30 98Q10 98 14 78L18 48Q20 36 34 34Z';
  add('highlighter', 'Highlighter mark', 'highlighter marker highlight yellow stroke emphasis text underline neon study', svg(410, 130,
    path(body, c) + path('M18 40L110 36L96 100L14 98Q10 96 14 80Z', '#ffc800', { opacity: 0.35 }), '0 0 410 130'));
}
{
  /* round brush blob with a few splatters */
  const c = PAL.orange, r = rng(5), pts = [];
  for (let i = 0; i < 10; i++) { const a = i * 36 + 10, rr = 100 + (r() - 0.5) * 12; pts.push(polar(190, 160, rr, a)); }
  const sp = [[330, 64, 9], [352, 108, 5], [60, 74, 7], [92, 258, 10], [306, 268, 6], [34, 190, 5]];
  add('brush-blob', 'Round paint blob', 'paint blob splat splash round brush dab circle background spot orange ink drop', svg(400, 320,
    path(smooth(pts, true), c) + sp.map(p => circle(p[0], p[1], p[2], c)).join('') + path('M120 120Q135 92 170 84', 'none', { stroke: '#ffffff', 'stroke-width': 9, 'stroke-linecap': 'round', opacity: 0.4 }), '0 0 400 320'));
}
{
  /* painted ring: width swells and tapers along the stroke, dry bristle wisps trail off both ends, one thin dry streak runs inside */
  const c = PAL.teal, o = [], i2 = [], N = 36, A0 = -80, SP = 320;
  const wob = (k) => 5 * Math.sin(k / 4);
  for (let k = 0; k <= N; k++) {
    const a = A0 + k * (SP / N), t = k / N, w = 4 + 38 * Math.pow(Math.sin(Math.PI * Math.pow(t, 0.75)), 1.1);
    o.push(polar(200, 160, 126 + w / 2 + wob(k), a)); i2.push(polar(200, 160, 126 - w / 2 + wob(k), a));
  }
  const d = smooth(o, false) + 'L' + pt(i2[N][0], i2[N][1]) + smooth(i2.slice().reverse(), false).replace(/^M[^C]*/, '') + 'Z';
  const arc = (rr, a0, a1, w, col, op) => { const q = []; for (let k = 0; k <= 12; k++) q.push(polar(200, 160, rr + wob(((a0 + (a1 - a0) * k / 12) - A0) / (SP / N)), a0 + (a1 - a0) * k / 12)); return stroke(smooth(q, false), col, w, { opacity: op }); };
  const wisps = arc(118, A0 - 22, A0 + 40, 2.6, c) + arc(130, A0 - 16, A0 + 34, 2.2, c) + arc(124, A0 - 30, A0 + 20, 1.8, c) +
    arc(120, A0 + SP - 36, A0 + SP + 20, 2.6, c) + arc(134, A0 + SP - 30, A0 + SP + 14, 2.2, c) + arc(128, A0 + SP - 40, A0 + SP + 24, 1.8, c);
  const streak = arc(132, A0 + 90, A0 + 200, 3, shade(c, 22), 0.75) + arc(118, A0 + 120, A0 + 230, 3, shade(c, -14), 0.5);
  add('brush-ring', 'Painted ring', 'brush ring circle paint stroke frame round highlight circle around hand painted teal', svg(400, 320, path(d, c) + wisps + streak, '0 0 400 320'));
}

/* ===================================================== hand-drawn doodles (one stroke width per item, round caps and joins) */
/* an open arrowhead at (x,y) for a line travelling in direction ang (degrees) */
function head(x, y, ang, len, spread) {
  const a = polar(x, y, len, ang + 180 - spread), b = polar(x, y, len, ang + 180 + spread);
  return poly([a, [x, y], b], false);
}
const dirOf = (p, q) => Math.atan2(q[1] - p[1], q[0] - p[0]) * 180 / Math.PI;
/* cubic point and a doodle arrow: body d plus heads, all in one stroke path so joins stay round */
function arrow(d, tipPrev, tip, color, sw, len) {
  return stroke(d + head(tip[0], tip[1], dirOf(tipPrev, tip), len || sw * 3.6, 34), color, sw);
}
{
  const d = 'M34 232C60 92 200 24 338 104';
  add('doodle-arrow-curve', 'Curved doodle arrow', 'arrow curved hand drawn doodle pointing direction swoosh marker navy sketch', svg(380, 270,
    arrow(d, [286, 62], [338, 104], PAL.navy, 14), '0 0 380 270'));
}
{
  const d = 'M26 236C120 250 196 214 204 150C210 94 140 76 128 124C116 176 214 190 282 134C306 114 326 94 342 68';
  add('doodle-arrow-loop', 'Looping doodle arrow', 'arrow loop curl hand drawn doodle path swirl direction marker orange sketch', svg(380, 280,
    arrow(d, [316, 98], [342, 68], PAL.orange, 13), '0 0 380 280'));
}
{
  const d = 'M44 112C120 56 244 156 336 96';
  add('doodle-arrow-double', 'Double headed doodle arrow', 'double arrow two way both directions hand drawn doodle exchange swap marker teal', svg(380, 190,
    stroke(d + head(336, 96, dirOf([244, 156], [336, 96]), 46, 34) + head(44, 112, dirOf([120, 56], [44, 112]), 46, 34), PAL.teal, 13), '0 0 380 190'));
}
{
  const d = 'M44 236V118Q44 66 96 66H318';
  add('doodle-arrow-bent', 'Bent doodle arrow', 'arrow bent elbow corner turn hand drawn doodle next step flow marker purple sketch', svg(380, 280,
    arrow(d, [290, 66], [326, 66], PAL.purple, 14, 46), '0 0 380 280'));
}
{
  const c = PAL.pink;
  add('doodle-underline-swoosh', 'Swoosh underline', 'underline swoosh flourish emphasis brush stroke hand drawn doodle title highlight pink', svg(400, 90,
    path('M14 66C110 22 280 14 386 34C282 40 130 66 14 66Z', c), '0 0 400 90'));
}
{
  const c = PAL.blue;
  add('doodle-underline-double', 'Double underline', 'double underline two lines emphasis hand drawn doodle marker title important blue stroke', svg(400, 100,
    stroke('M18 34C120 22 270 20 382 30', c, 13) + stroke('M60 72C160 60 270 58 350 66', c, 13), '0 0 400 100'));
}
{
  /* scribble circle: one continuous line that goes round twice, the second lap a little tighter and offset */
  const pts = [], n = 64;
  for (let k = 0; k <= n; k++) {
    const t = k / n, a = -105 + t * 770, s = 1 - 0.14 * t;
    pts.push([200 + 164 * s * Math.cos(K.rad(a)) + 16 * t, 130 + 98 * s * Math.sin(K.rad(a)) - 12 * t]);
  }
  add('doodle-circle', 'Scribble circle', 'circle scribble hand drawn ring around highlight emphasis marker loop encircle red doodle', svg(400, 270,
    stroke(smooth(pts, false), PAL.red, 9), '0 0 400 270'));
}
{
  /* outer star outline drawn in one go: the line overshoots slightly where it closes */
  const r = rng(4), cx = 160, cy = 164, v = [];
  for (let i = 0; i < 10; i++) { const q = polar(cx, cy, i % 2 ? 62 : 140, -90 + i * 36); v.push([q[0] + (r() - 0.5) * 5, q[1] + (r() - 0.5) * 5]); }
  const order = v.concat([v[0], [v[1][0] * 0.55 + v[0][0] * 0.45 + 3, v[1][1] * 0.55 + v[0][1] * 0.45 + 3]]);
  add('doodle-star', 'Scribble star', 'star hand drawn doodle one line sketch rating favourite marker yellow gold outline', svg(320, 320,
    stroke(poly(order, false), PAL.gold, 13), '0 0 320 320'));
}
{
  const d = 'M170 282C54 206 22 130 52 82C80 40 142 46 170 96C198 46 260 40 288 82C318 130 286 206 170 282';
  add('doodle-heart', 'Hand drawn heart', 'heart love doodle hand drawn outline valentine romance favourite like marker pink sketch', svg(340, 320,
    stroke(d + 'M170 282', PAL.pink, 13), '0 0 340 320'));
}
{
  const sp = (x, y, r, c) => path('M' + pt(x, y - r) + 'Q' + pt(x + r * 0.14, y - r * 0.14) + ' ' + pt(x + r, y) + 'Q' + pt(x + r * 0.14, y + r * 0.14) + ' ' + pt(x, y + r) + 'Q' + pt(x - r * 0.14, y + r * 0.14) + ' ' + pt(x - r, y) + 'Q' + pt(x - r * 0.14, y - r * 0.14) + ' ' + pt(x, y - r) + 'Z', c);
  const c = PAL.gold;
  add('doodle-sparkles', 'Sparkle cluster', 'sparkles stars twinkle shine glitter magic cluster new shiny hand drawn doodle gold', svg(340, 320,
    sp(150, 170, 120, c) + sp(274, 78, 52, shade(c, -6)) + sp(262, 248, 36, c) + sp(52, 60, 30, shade(c, -6)) + circle(318, 160, 9, c) + circle(60, 276, 8, c), '0 0 340 320'));
}
{
  const parts = [];
  for (let i = 0; i < 12; i++) { const a = -90 + i * 30, r0 = 78, r1 = i % 2 ? 112 : 136, p = polar(150, 150, r0, a), q = polar(150, 150, r1, a); parts.push('M' + pt(p[0], p[1]) + 'L' + pt(q[0], q[1])); }
  add('doodle-burst-lines', 'Emphasis burst lines', 'burst rays lines emphasis radiate pop attention sunburst hand drawn doodle around highlight orange', svg(300, 300,
    stroke(parts.join(''), PAL.orange, 13), '0 0 300 300'));
}
{
  add('doodle-squiggle', 'Squiggle line', 'squiggle wavy line wave divider hand drawn doodle underline decoration marker violet', svg(400, 90,
    stroke(K.wave(22, 378, 45, 22, 72), PAL.violet, 13), '0 0 400 90'));
}
{
  add('doodle-check', 'Bold check mark', 'check mark tick done correct yes approved hand drawn doodle marker green complete', svg(320, 280,
    stroke('M40 148C74 172 96 200 112 238C150 150 214 80 282 40', PAL.emerald, 26), '0 0 320 280'));
}
{
  add('doodle-cross', 'Bold cross mark', 'cross mark x wrong no incorrect cancel close hand drawn doodle marker red delete', svg(280, 280,
    stroke('M44 48C100 100 168 166 236 236M236 44C176 104 112 166 44 236', PAL.red, 26), '0 0 280 280'));
}
{
  const L = 'M122 24C86 24 76 46 76 80V120C76 146 58 158 30 160C58 162 76 174 76 200V240C76 274 86 296 122 296';
  add('doodle-braces', 'Curly brackets', 'curly braces brackets group bracket hand drawn doodle list bracket pair marker navy', svg(300, 320,
    stroke(L, PAL.navy, 13) + mirrorX(stroke(L, PAL.navy, 13), 150), '0 0 300 320'));
}

/* ===================================================== marks, pins and arrow badges */
{
  /* quotation marks drawn as shapes: two round dots with curved tails */
  const blob = (cx, cy) => circle(cx, cy, 36) + path('M' + pt(cx + 36, cy) + 'C' + pt(cx + 36, cy + 34) + ' ' + pt(cx + 22, cy + 52) + ' ' + pt(cx - 20, cy + 68) + 'C' + pt(cx - 2, cy + 46) + ' ' + pt(cx - 14, cy + 30) + ' ' + pt(cx - 33.8, cy + 12.3) + 'Z');
  const closing = (c) => g(blob(60, 56), { fill: c }) + g(blob(168, 56), { fill: c });
  const c = PAL.indigo;
  add('quote-close', 'Closing quotation marks', 'quote quotation marks closing testimonial review speech citation text mark indigo', svg(240, 190, closing(c), '0 0 240 190'));
  add('quote-open', 'Opening quotation marks', 'quote quotation marks opening testimonial review speech citation text mark coral', svg(240, 190,
    g(closing(PAL.coral), { transform: rot(180, 120, 95) }), '0 0 240 190'));
}
{
  /* dotted travel path ending in a map pin */
  const c = PAL.red, pc = PAL.navy;
  const d = 'M44 70C130 20 232 84 168 150C110 208 170 262 250 244L326 214';
  const px = 326, ty = 214;
  const pin = 'M' + pt(px, ty) + 'C' + pt(px - 8, ty - 30) + ' ' + pt(px - 34, ty - 52) + ' ' + pt(px - 34, ty - 82) + 'A34 34 0 1 1 ' + pt(px + 34, ty - 82) + 'C' + pt(px + 34, ty - 52) + ' ' + pt(px + 8, ty - 30) + ' ' + pt(px, ty) + 'Z';
  add('travel-path-pin', 'Dotted path to a map pin', 'dotted path route journey trip map pin location destination travel directions walk', svg(380, 280,
    stroke(d.replace(/L326 214$/, 'L318 204'), pc, 11, { 'stroke-dasharray': '0 22' }) + circle(44, 70, 17, 'none', { stroke: pc, 'stroke-width': 8 }) +
    ellipse(px, ty + 2, 22, 7, '#1f2430', { opacity: 0.15 }) + path(pin, c) + circle(px, ty - 82, 14, '#ffffff'), '0 0 380 280'));
}
{
  const c = PAL.gold;
  const crown = 'M48 232L38 92L118 160L190 58L262 160L342 92L332 232Z';
  add('doodle-crown', 'Crown doodle', 'crown king queen royal winner best vip hand drawn doodle gold princess champion', svg(380, 300,
    stroke(crown + 'M48 232H332', c, 13) + [[38, 74], [190, 40], [342, 74]].map(p => circle(p[0], p[1], 15, c)).join('') + stroke('M92 196H288', c, 13), '0 0 380 300'));
}
{
  const c = PAL.yellow, d = poly([[196, 14], [58, 172], [146, 172], [110, 300], [258, 120], [170, 120], [236, 14]]);
  add('doodle-lightning', 'Lightning bolt doodle', 'lightning bolt flash energy power electric fast zap thunder storm doodle yellow navy', svg(320, 330,
    path(d, '#1f2430', { opacity: 0.0 }) + path(d, c, { stroke: PAL.navy, 'stroke-width': 11, 'stroke-linejoin': 'round' }) +
    stroke('M300 60L322 40M296 110L328 106M24 70L6 52', PAL.navy, 9), '0 0 336 330'));
}
{
  const c = PAL.orange, d = K.roundPoly([[16, 16], [248, 16], [346, 90], [248, 164], [16, 164]], 0.1);
  add('arrow-tag', 'Rounded arrow tag', 'arrow tag label pointer sign right next direction button banner orange rounded pentagon', svg(362, 190,
    path(d, shade(c, -14), { transform: tr(0, 8) }) + path(d, c) + circle(56, 90, 14, '#ffffff') + path('M96 34H236', 'none', { stroke: '#ffffff', 'stroke-width': 6, 'stroke-linecap': 'round', opacity: 0.35 }), '0 0 362 190'));
}
{
  const c = PAL.green;
  add('arrow-circle', 'Circle with arrow', 'arrow circle button next go forward right badge round icon green', svg(260, 270,
    circle(130, 142, 118, shade(c, -14)) + circle(130, 130, 118, c) +
    stroke('M72 130H182M146 94L184 130L146 166', '#ffffff', 18) + path('M40 90Q56 52 96 36', 'none', { stroke: '#ffffff', 'stroke-width': 8, 'stroke-linecap': 'round', opacity: 0.35 }), '0 0 260 270'));
}
{
  const c = PAL.blue;
  add('paper-clip', 'Paper clip', 'paper clip attach attachment office document stationery clip note blue', svg(160, 320,
    stroke('M96 96V214A26 26 0 0 1 44 214V62A42 42 0 0 1 128 62V240A54 54 0 0 1 20 240V100', c, 14), '0 0 160 320'));
}





/* tight viewBoxes measured from the drawing (bounding box plus stroke and a small margin) */
const FIT = {
  "gx-cal-bubble-round":"9.3 5.3 381.4 304.4",
  "gx-cal-bubble-square":"9.3 5.3 381.4 294.4",
  "gx-cal-bubble-thought":"19.1 31.1 365.8 332.8",
  "gx-cal-bubble-shout":"14.3 15.3 377.6 285.6",
  "gx-cal-bubble-oval":"4.6 8.6 390.7 299.7",
  "gx-cal-bubble-chat-pair":"6.9 4.9 406.2 321.2",
  "gx-cal-bubble-outline":"11 11 378.1 292.1",
  "gx-cal-bubble-typing":"14.4 14.4 291.2 188.2",
  "gx-cal-sticky-note":"10.2 10.2 299.5 299.5",
  "gx-cal-pinned-note":"4.6 18.7 317.6 326.7",
  "gx-cal-torn-paper":"8.6 26 386.9 229",
  "gx-cal-notebook-paper":"11.5 5.5 340.9 364.9",
  "gx-cal-kraft-tag":"27.9 -2.3 252.2 374.3",
  "gx-cal-tape-masking":"6.5 11.4 387.1 152.9",
  "gx-cal-tape-washi-stripes":"-3.8 -3.8 407.7 137.7",
  "gx-cal-tape-washi-dots":"6.3 2.3 400.4 121.4",
  "gx-cal-tape-washi-zigzag":"-6.4 -0.4 416.8 126.8",
  "gx-cal-brush-swash":"6.1 25.2 387.7 123.3",
  "gx-cal-highlighter":"4.3 18.3 397.9 93.3",
  "gx-cal-brush-blob":"17.9 43.9 350.1 241.1",
  "gx-cal-brush-ring":"52.7 23.7 303.3 284.1",
  "gx-cal-doodle-arrow-curve":"20.9 42.7 330.2 202.4",
  "gx-cal-doodle-arrow-loop":"13.2 55.2 341.6 196.6",
  "gx-cal-doodle-arrow-double":"31.7 56.4 316.7 94.4",
  "gx-cal-doodle-arrow-bent":"31.4 27.7 307.3 221",
  "gx-cal-doodle-underline-swoosh":"6.6 16.2 386.9 57.3",
  "gx-cal-doodle-underline-double":"4.2 9.8 391.6 76",
  "gx-cal-doodle-circle":"39.6 21.3 334.2 211",
  "gx-cal-doodle-star":"14.2 12.9 288.5 277.7",
  "gx-cal-doodle-heart":"29.8 42.4 280.5 251.2",
  "gx-cal-doodle-sparkles":"15.9 19.9 317.2 276.2",
  "gx-cal-doodle-burst-lines":"20.3 2.1 259.5 295.9",
  "gx-cal-doodle-squiggle":"8.4 9.4 383.2 71.3",
  "gx-cal-doodle-check":"22.2 22.2 277.7 233.7",
  "gx-cal-doodle-cross":"27.2 27.2 225.7 225.7",
  "gx-cal-doodle-braces":"18.1 12.1 263.9 295.9",
  "gx-cal-quote-close":"20.4 16.4 187.2 111.2",
  "gx-cal-quote-open":"32.4 62.4 187.2 111.2",
  "gx-cal-travel-path-pin":"14.8 40 357.3 219.7",
  "gx-cal-doodle-crown":"9.8 11.8 360.4 233.4",
  "gx-cal-doodle-lightning":"-5.9 2.1 345.9 309.9",
  "gx-cal-arrow-tag":"6.5 6.5 344.1 175",
  "gx-cal-arrow-circle":"-2 -2 263.9 275.9",
  "gx-cal-paper-clip":"7.5 7.5 133 299"
};
items.forEach(it => { const v = FIT[it.id]; if (v) it.svg = it.svg.replace(/viewBox="[^"]*"/, 'viewBox="' + v + '"'); });
// end fit

module.exports = { pack: { id: 'gfx-callouts', title: 'Callouts & doodles', group: 'design', tags: 'callout speech bubble note tape doodle arrow' }, items };
