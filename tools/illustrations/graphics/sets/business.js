'use strict';
/* Business, office & local services: drawn for JustEdit (tools/illustrations/graphics/kit.js).
   Flat vector with tonal shading, light from the top left, no outlines. Solid objects use a small orthographic camera
   (cam below) so boxes, screens and stands keep one consistent perspective across the set. */
const K = require('../kit');
const { f, pt, svg, path, rect, circle, ellipse, line, g, stroke, poly, rrect, circ, star, softStar, roundPoly, smooth, shade, hex, PAL, tr, rot, mirrorX, polar, rad } = K;

const items = [];
/* box = the painted bounds [x0, y0, x1, y1]; the viewBox adds an even margin of about 3 percent */
function add(id, title, tags, body, box) {
  const [x0, y0, x1, y1] = box, m = 0.03 * Math.sqrt((x1 - x0) * (y1 - y0));
  items.push({ id: 'gx-biz-' + id, title, tags, svg: svg(0, 0, body, [x0 - m, y0 - m, x1 - x0 + 2 * m, y1 - y0 + 2 * m].map(f).join(' ')) });
}

/* neutral greys (low saturation, so the build treats them as ink and paper), l in percent */
const N = (l) => hex(220, 0.08, l / 100);
const WH = '#ffffff';
/* gradients: stops [[offset, colour], ...], direction in the shape's own box (0..1) */
const lin = (id, stops, x1, y1, x2, y2) => '<linearGradient id="' + id + '" x1="' + f(x1 || 0) + '" y1="' + f(y1 || 0) + '" x2="' + f(x2 == null ? 1 : x2) + '" y2="' + f(y2 || 0) + '">' +
  stops.map(s => '<stop offset="' + s[0] + '" stop-color="' + s[1] + '"/>').join('') + '</linearGradient>';
const radial = (id, stops, cx, cy, r) => '<radialGradient id="' + id + '" cx="' + f(cx) + '" cy="' + f(cy) + '" r="' + f(r) + '">' +
  stops.map(s => '<stop offset="' + s[0] + '" stop-color="' + s[1] + '"/>').join('') + '</radialGradient>';
const defs = (s) => '<defs>' + s + '</defs>';
const url = (id) => 'url(#' + id + ')';
const clip = (id, d) => '<clipPath id="' + id + '"><path d="' + d + '"/></clipPath>';
/* a horizontal cylinder shade: lit on the left, dark on the right */
const cylG = (id, c, a, b) => lin(id, [[0, shade(c, a == null ? 10 : a)], [0.42, c], [1, shade(c, b == null ? -18 : b)]]);

/* orthographic camera: yaw turns the object (positive = we see its front and right side), pitch looks down */
function cam(yaw, pitch, ox, oy, s) {
  s = s || 1;
  const cy = Math.cos(rad(yaw)), sy = Math.sin(rad(yaw)), cp = Math.cos(rad(pitch)), sp = Math.sin(rad(pitch));
  const P = (x, y, z) => { const xr = x * cy - z * sy, zr = x * sy + z * cy; return [ox + s * xr, oy - s * y * cp + s * zr * sp]; };
  P.sp = sp; P.s = s;
  return P;
}
/* a flat face through 3D points; a hairline stroke in the same colour closes seams between faces */
const quad = (P, pts, fill, a) => path(poly(pts.map(p => P(p[0], p[1], p[2]))), fill, Object.assign({ stroke: fill.startsWith('url') ? null : fill, 'stroke-width': 0.8, 'stroke-linejoin': 'round' }, a));
/* the three visible faces of a box (top, front, right) */
function box(P, x0, x1, y0, y1, z0, z1, top, front, side) {
  return quad(P, [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], front) +
    quad(P, [[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]], side) +
    quad(P, [[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]], top);
}
/* the side of an upright cylinder between two screen heights (front half) */
const cylSide = (cx, yTop, yBot, rx, ry) => 'M' + pt(cx - rx, yTop) + 'V' + f(yBot) + 'A' + f(rx) + ' ' + f(ry) + ' 0 0 0 ' + pt(cx + rx, yBot) + 'V' + f(yTop) + 'A' + f(rx) + ' ' + f(ry) + ' 0 0 1 ' + pt(cx - rx, yTop) + 'Z';
/* a speech bubble: rounded box with a tail at the bottom left (or right when flip) */
function bubble(x, y, w, h, r, flip) {
  const b = y + h, t = flip ? [x + w - 30, x + w - 8, x + w - 70] : [x + 30, x + 8, x + 70];
  return rrect(x, y, w, h, r) + 'M' + pt(t[0], b - 2) + 'Q' + pt(t[0] - (flip ? -4 : 4), b + 18) + ' ' + pt(t[1], b + 30) + 'Q' + pt((t[1] + t[2]) / 2, b + 26) + ' ' + pt(t[2], b - 2) + 'Z';
}

/* an arrowhead as a rounded triangle: base centre x,y, pointing along ang degrees */
function arrowHead(x, y, ang, w, l) {
  const c = Math.cos(rad(ang)), s = Math.sin(rad(ang));
  return roundPoly([[x - s * w, y + c * w], [x + c * l, y + s * l], [x + s * w, y - c * w]], 0.12);
}
/* points turned by ang degrees around cx,cy */
const turn = (pts, cx, cy, ang) => { const c = Math.cos(rad(ang)), s = Math.sin(rad(ang)); return pts.map(p => [cx + p[0] * c - p[1] * s, cy + p[0] * s + p[1] * c]); };

/* ================================================================ office */

function briefcase() {
  const c = '#9a5a2e', hi = shade(c, 8), d = shade(c, -8), dd = shade(c, -16), gd = '#f2b632';
  const latch = (x) => path(rrect(x, 200, 46, 50, 9), shade(gd, -14)) + path(rrect(x, 200, 46, 22, [9, 9, 0, 0]), shade(gd, 10)) + path(rrect(x + 4, 204, 38, 40, 7), gd) + rect(x + 13, 232, 20, 6, shade(gd, -34));
  return path(rrect(192, 38, 176, 112, 44) + rrect(224, 70, 112, 90, 18), dd, { 'fill-rule': 'evenodd' }) +
    stroke('M210 104Q210 54 260 54H300', shade(c, 6), 7) +
    path(rrect(186, 112, 58, 28, 8), shade(gd, -10)) + path(rrect(316, 112, 58, 28, 8), shade(gd, -10)) +
    path(rrect(24, 126, 512, 318, 34), c) +
    path(rrect(24, 126, 512, 98, [34, 34, 0, 0]), hi) +

    rect(24, 224, 512, 12, dd) +
    path(rrect(24, 398, 512, 46, [0, 0, 34, 34]), d) +
    path(rrect(42, 144, 476, 282, 22), 'none', { stroke: shade(c, 24), 'stroke-width': 3, 'stroke-dasharray': '10 8', 'stroke-linecap': 'round', opacity: 0.55 }) +
    latch(110) + latch(404) +
    path(rrect(256, 206, 48, 40, 8), shade(gd, -10)) + path(rrect(260, 210, 40, 32, 6), gd) + circle(280, 222, 5, shade(gd, -40)) + rect(278, 224, 4, 10, shade(gd, -40));
}
add('briefcase', 'Leather briefcase', 'briefcase business office work job career professional bag lawyer corporate', briefcase(), [24, 38, 536, 444]);

function laptop() {
  const P = cam(26, 30, 300, 320), T = 12, W2 = 172, D2 = 114;
  const c = '#3a86ff';
  let s = box(P, -W2, W2, 0, T, -D2, D2, N(92), N(76), N(62));
  s += quad(P, [[-30, 4, D2], [30, 4, D2], [30, T, D2], [-30, T, D2]], N(66));
  s += quad(P, [[-152, T, -100], [152, T, -100], [152, T, 4], [-152, T, 4]], N(82));
  const cols = 13, x0 = -148, kw = 296 / cols, kz = 100 / 5;
  for (let r = 0; r < 5; r++) {
    for (let k = 0; k < cols; k++) {
      if (r === 4 && k > 4 && k < 9) continue;
      let a = x0 + k * kw + 1.6, b = x0 + (k + 1) * kw - 1.6;
      if (r === 4 && k === 4) b = x0 + 9 * kw - 1.6;
      const z0 = -98 + r * kz + 1.6, z1 = -98 + (r + 1) * kz - 1.6;
      s += quad(P, [[a, T, z0], [b, T, z0], [b, T, z1], [a, T, z1]], N(28), { 'stroke-width': 0.4 });
    }
  }
  s += quad(P, [[-50, T, 22], [50, T, 22], [50, T, 96], [-50, T, 96]], N(86));
  /* lid, hinged at the back edge and tilted back */
  const a = rad(13), H = 236, th = 8, zH = -D2 + 3;
  const L = (x, h, o) => P(x, T + h * Math.cos(a) - o * Math.sin(a), zH - h * Math.sin(a) - o * Math.cos(a));
  const Q = (pts, fill, at) => path(poly(pts.map(p => L(p[0], p[1], p[2] || 0))), fill, Object.assign({ stroke: fill.startsWith('url') ? null : fill, 'stroke-width': 0.8, 'stroke-linejoin': 'round' }, at));
  s += Q([[-W2, H, 0], [W2, H, 0], [W2, H, th], [-W2, H, th]], N(80));
  s += Q([[W2, 0, 0], [W2, H, 0], [W2, H, th], [W2, 0, th]], N(60));
  s += Q([[-W2, 0], [W2, 0], [W2, H], [-W2, H]], N(16));
  s += defs(lin('scr', [[0, shade(c, 12)], [1, shade(c, -24)]], 0, 0, 1, 1));
  s += Q([[-158, 16], [158, 16], [158, 222], [-158, 222]], url('scr'));
  s += Q([[-158, 222], [-70, 222], [40, 16], [-48, 16]], WH, { opacity: 0.1, stroke: null });
  s += Q([[-20, 222], [10, 222], [120, 16], [90, 16]], WH, { opacity: 0.07, stroke: null });
  const cm = L(0, 229, 0); s += circle(cm[0], cm[1], 2.6, N(40));
  return s;
}
add('laptop', 'Laptop computer', 'laptop computer notebook work office online business remote it tech freelancer', laptop(), [94, -3, 531, 410]);

function phoneChat() {
  const c = '#3a86ff', a = '#ff8a3d';
  let s = path(rrect(130, 46, 214, 462, 36), N(34)) + path(rrect(120, 40, 214, 462, 36), N(16)) +
    rect(336, 150, 6, 44, N(28)) + rect(336, 206, 6, 30, N(28)) +
    path(rrect(132, 52, 190, 438, 26), N(96)) +
    path(rrect(132, 52, 190, 70, [26, 26, 0, 0]), c) + path(rrect(200, 62, 54, 14, 7), N(16)) +
    circle(166, 99, 13, shade(c, 28)) + path(rrect(188, 92, 70, 8, 4), WH, { opacity: 0.85 }) + path(rrect(188, 106, 44, 6, 3), WH, { opacity: 0.55 }) +
    path(rrect(146, 140, 116, 34, 15), N(86)) +
    path(rrect(190, 186, 118, 34, 15), shade(c, 30)) +
    path(rrect(146, 232, 134, 50, 15), N(86)) +
    path(rrect(210, 294, 98, 34, 15), shade(c, 30)) +
    path(rrect(146, 340, 92, 34, 15), N(86)) +
    path(rrect(144, 446, 166, 32, 16), N(88)) + circle(294, 462, 12, c);
  /* bubbles floating out of the screen */
  s += path(bubble(274, 70, 236, 112, 30), shade(c, -16), { transform: tr(0, 8) }) + path(bubble(274, 70, 236, 112, 30), c) +
    path(rrect(290, 82, 120, 12, 6), WH, { opacity: 0.22 }) +
    circle(346, 126, 13, WH) + circle(392, 126, 13, WH) + circle(438, 126, 13, WH, { opacity: 0.7 });
  s += path(bubble(300, 250, 200, 92, 28, true), shade(a, -16), { transform: tr(0, 8) }) + path(bubble(300, 250, 200, 92, 28, true), a) +
    path(rrect(328, 278, 140, 12, 6), WH) + path(rrect(328, 302, 96, 12, 6), WH, { opacity: 0.75 });
  return s;
}
add('phone-chat', 'Smartphone with chat bubbles', 'smartphone phone mobile chat message bubbles text contact support whatsapp sms social customer', phoneChat(), [120, 40, 510, 508]);

function monitor() {
  const c = '#3a86ff';
  let s = ellipse(300, 494, 124, 20, N(58)) + ellipse(300, 486, 124, 20, N(84)) + ellipse(290, 482, 70, 7, WH, { opacity: 0.35 }) +
    path('M272 360H328L318 486H282Z', N(74)) + path('M300 360H328L318 486H300Z', N(62)) +
    path(rrect(24, 24, 552, 348, 20), N(18)) +
    path(rrect(24, 316, 552, 56, [0, 0, 20, 20]), N(86)) + path(rrect(24, 344, 552, 28, [0, 0, 20, 20]), N(78)) +
    defs(lin('sky', [[0, shade(c, 26)], [1, shade(c, 4)]], 0, 0, 0, 1) + clip('scrn', rrect(40, 40, 520, 266, 6))) +
    g(rect(40, 40, 520, 266, url('sky')) + circle(450, 110, 30, WH, { opacity: 0.85 }) +
      path(smooth([[40, 230], [140, 170], [250, 210], [360, 150], [470, 190], [560, 160]], false) + 'V306H40Z', shade(c, -8)) +
      path(smooth([[40, 270], [150, 230], [280, 262], [400, 224], [520, 252], [560, 244]], false) + 'V306H40Z', shade(c, -22)) +
      path('M40 40H200L110 306H40Z', WH, { opacity: 0.08 }), { 'clip-path': url('scrn') });
  return s;
}
add('monitor', 'Desktop computer monitor', 'monitor computer desktop screen display office pc website it tech work', monitor(), [24, 24, 576, 514]);

function deskCalendar() {
  const P = cam(24, 16, 300, 400), W2 = 176, Hh = 260, Dz = 74;
  const c = '#e63946';
  const F = (x, t, o) => P(x, Hh * t + (o || 0) * 0.27, Dz * (1 - t) + (o || 0) * 0.96);
  const FQ = (pts, fill, at) => path(poly(pts.map(p => F(p[0], p[1], p[2]))), fill, Object.assign({ stroke: fill, 'stroke-width': 0.8, 'stroke-linejoin': 'round' }, at));
  let s = quad(P, [[W2, 0, Dz], [W2, Hh, 0], [W2, 0, -Dz]], shade(c, -34));
  s += quad(P, [[W2 - 4, 0, -Dz + 6], [W2 - 4, Hh - 10, 0], [W2 + 2, Hh, 0], [W2 + 2, 0, -Dz]], shade(c, -22));
  s += FQ([[-W2, 0], [W2, 0], [W2, 1], [-W2, 1]], shade(c, -20));
  s += FQ([[W2, 0.02, 0], [W2, 0.92, 0], [W2, 0.92, 9], [W2, 0.02, 9]], N(78));
  s += FQ([[-W2 + 8, 0.02, 9], [W2, 0.02, 9], [W2, 0.92, 9], [-W2 + 8, 0.92, 9]], WH);
  s += FQ([[-W2 + 8, 0.7, 9], [W2, 0.7, 9], [W2, 0.92, 9], [-W2 + 8, 0.92, 9]], c);
  s += FQ([[-W2 + 8, 0.86, 9], [W2, 0.86, 9], [W2, 0.92, 9], [-W2 + 8, 0.92, 9]], shade(c, 10));
  s += FQ([[-W2 + 8, 0.02, 9], [W2, 0.02, 9], [W2, 0.07, 9], [-W2 + 8, 0.07, 9]], N(93));
  for (let x = -150; x <= 150; x += 25) {
    const a = F(x, 0.955, 9), b = P(x, Hh + 16, -6), e = P(x, Hh - 10, -12);
    s += ellipse(a[0], a[1], 4.2, 3, N(30)) + stroke('M' + pt(a[0], a[1]) + 'Q' + pt(b[0], b[1]) + ' ' + pt(e[0], e[1]), N(40), 4.5);
  }
  return s;
}
add('desk-calendar', 'Desk calendar with a blank page', 'calendar desk date schedule appointment booking event day planner reminder deadline', deskCalendar(), [109, 127, 493, 439]);

function envelope() {
  const c = '#d9a066', r = '#c8102e';
  let s = defs(clip('env', rrect(20, 20, 560, 372, 24))) +
    g(rect(20, 20, 560, 372, c) +
      path(poly([[20, 20], [300, 224], [20, 392]]), shade(c, -5)) +
      path(poly([[580, 20], [300, 224], [580, 392]]), shade(c, -12)) +
      path(poly([[20, 392], [300, 196], [580, 392]]), shade(c, 3)) +
      path('M20 20L270 226Q300 252 330 226L580 20Z', N(10), { opacity: 0.16 }) +
      path('M20 20L270 210Q300 234 330 210L580 20Z', shade(c, 9)), { 'clip-path': url('env') });
  s += path(K.wavyCircle(300, 222, 44, 9, 2.6), shade(r, -10)) + circle(300, 222, 33, r) + circle(300, 222, 33, 'none', { stroke: shade(r, -14), 'stroke-width': 3 }) +
    path(softStar(300, 222, 5, 17, 7.5, -90, 0.2), shade(r, 14)) + path('M272 206Q280 190 298 186', 'none', { stroke: WH, 'stroke-width': 4, 'stroke-linecap': 'round', opacity: 0.45 });
  return s;
}
add('envelope', 'Sealed envelope with wax seal', 'envelope mail letter post invitation contact email message wax seal send', envelope(), [20, 20, 580, 392]);

function openEnvelope() {
  const c = '#4a7fe0', a = '#ff8a3d';
  let s = defs(clip('pk', rrect(30, 0, 540, 500, [0, 0, 24, 24]))) +
    path('M30 206L268 54Q300 34 332 54L570 206Z', shade(c, -14)) +
    g(rect(30, 204, 540, 296, shade(c, -24)), { 'clip-path': url('pk') }) +
    path(rrect(82, 96, 436, 330, 12), N(86), { transform: tr(4, 6) }) + path(rrect(82, 96, 436, 330, 12), WH) +
    path(rrect(122, 134, 170, 18, 9), a) + path(rrect(122, 176, 356, 12, 6), N(84)) + path(rrect(122, 202, 320, 12, 6), N(84)) +
    path(rrect(122, 228, 340, 12, 6), N(84)) + path(rrect(122, 254, 220, 12, 6), N(84)) +
    g(path(poly([[30, 204], [300, 374], [30, 500]]), c) + path(poly([[570, 204], [300, 374], [570, 500]]), shade(c, -9)) +
      path('M30 500L270 338Q300 318 330 338L570 500Z', shade(c, 7)) + path('M30 204L300 374L570 204', 'none', { stroke: shade(c, 18), 'stroke-width': 3, opacity: 0.6 }), { 'clip-path': url('pk') });
  return s;
}
add('open-envelope', 'Open envelope with a letter', 'envelope letter mail open message newsletter contact invitation post email inbox', openEnvelope(), [30, 44, 570, 500]);

function pen(len, c, cap) {
  /* a ballpoint pen along +x from its tip at 0,0, 30 wide, lit side up */
  const hi = shade(c, 12), d = shade(c, -14);
  return path('M0 0L30 -9H44V9H30Z', N(70)) + path('M0 0L30 -9V0Z', N(84)) + path('M0 0L6 -2V2Z', N(20)) +
    path(rrect(44, -13, 56, 26, 4), N(26)) + path(rrect(44, -13, 56, 9, [4, 4, 0, 0]), N(40)) +
    path(rrect(100, -15, len - 100, 30, [0, 15, 15, 0]), c) + path(rrect(100, -15, len - 100, 11, [0, 15, 0, 0]), hi) + path(rrect(100, 6, len - 112, 9, 0), d) +
    (cap ? path(rrect(len - 120, -22, 104, 10, 5), N(76)) + path(rrect(len - 120, -22, 104, 4, 2), N(88)) : '');
}

function signedDocument() {
  const c = '#1d4e9e';
  let s = path(rrect(66, 44, 340, 470, 16), N(86), { transform: rot(-5, 236, 280) }) +
    path('M106 30H356L444 118V538Q444 556 426 556H106Q88 556 88 538V48Q88 30 106 30Z', N(30), { opacity: 0.12, transform: tr(6, 8) }) +
    path('M106 30H356L444 118V538Q444 556 426 556H106Q88 556 88 538V48Q88 30 106 30Z', WH) +
    path('M356 30V100Q356 118 374 118H444Z', N(86)) +
    path(rrect(128, 82, 150, 22, 11), c) + path(rrect(128, 120, 96, 12, 6), N(80));
  [[176, 270], [202, 250], [228, 266], [254, 200], [298, 264], [324, 240], [350, 176]].forEach(([y, w]) => { s += path(rrect(128, y, w, 11, 5.5), N(86)); });
  s += line(128, 486, 300, 486, N(50), 3) +
    stroke('M136 470C150 430 160 420 164 440C168 462 156 480 172 470C190 456 196 438 204 446C212 454 206 470 222 464C238 458 246 446 262 452C272 456 280 458 292 452', c, 4.5);
  s += g(pen(300, '#e63946', true), { transform: tr(300, 452) + ' ' + rot(-56) });
  return s;
}
add('signed-document', 'Document with signature and pen', 'document signature sign contract agreement paper pen form approval legal deal', signedDocument(), [46, 30, 480, 564]);

function rubberStamp() {
  const P = cam(30, 24, 300, 430), c = '#e63946';
  let s = box(P, -114, 114, -16, 0, -70, 70, N(30), N(22), N(14));
  s += box(P, -124, 124, 0, 58, -80, 80, shade(c, 12), c, shade(c, -16));
  s += quad(P, [[-96, 58, -60], [96, 58, -60], [96, 58, 60], [-96, 58, 60]], WH);
  s += quad(P, [[-74, 58, -16], [40, 58, -16], [40, 58, -6], [-74, 58, -6]], N(84)) + quad(P, [[-74, 58, 8], [74, 58, 8], [74, 58, 18], [-74, 58, 18]], N(84));
  const top = P(0, 58, 0), ry = P.sp;
  const yy = (h) => P(0, h, 0)[1];
  s += defs(cylG('nk', shade(c, -6), 14, -22) + radial('kn', [[0, shade(c, 22)], [0.45, c], [1, shade(c, -26)]], 0.36, 0.3, 0.78));
  s += ellipse(top[0], top[1], 40, 40 * ry, shade(c, -10));
  s += path(cylSide(top[0], yy(150), yy(64), 30, 30 * ry), url('nk'));
  s += path(cylSide(top[0], yy(172), yy(150), 46, 46 * ry), url('nk')) + ellipse(top[0], yy(172), 46, 46 * ry, shade(c, -4));
  s += circle(top[0], yy(220), 68, url('kn')) + ellipse(top[0] - 24, yy(220) - 30, 18, 11, WH, { opacity: 0.35, transform: rot(-30, top[0] - 24, yy(220) - 30) });
  return s;
}
add('rubber-stamp', 'Rubber stamp', 'stamp rubber approved seal office official document approval paperwork notary', rubberStamp(), [152, 161, 448, 493]);

function folder() {
  const c = '#f2a93b';
  let s = path('M40 70Q40 50 60 50H206Q224 50 234 64L252 88H540Q560 88 560 108V440Q560 460 540 460H60Q40 460 40 440Z', shade(c, -16)) +
    path(rrect(84, 60, 396, 300, 8), N(90), { transform: rot(-4, 282, 210) }) +
    path(rrect(116, 72, 400, 300, 8), WH, { transform: rot(3, 316, 222) });
  s += g(path(rrect(150, 104, 150, 16, 8), shade(c, -6)) + path(rrect(150, 136, 300, 10, 5), N(84)) + path(rrect(150, 158, 270, 10, 5), N(84)), { transform: rot(3, 316, 222) });
  s += path('M24 186Q20 166 40 166H560Q580 166 576 186L550 440Q548 460 528 460H72Q52 460 50 440Z', c) +
    path('M24 186Q20 166 40 166H560Q580 166 576 186L574 204H26Z', shade(c, 10)) +
    path('M50 440Q52 460 72 460H528Q548 460 550 440L552 420H48Z', shade(c, -7));
  return s;
}
add('folder', 'Folder with papers', 'folder file documents papers office records archive paperwork organise business', folder(), [23, 47, 577, 460]);

function cardStack() {
  const P = cam(28, 56, 300, 300), c = '#169c9c';
  let s = box(P, -160, 160, 0, 34, -96, 96, N(97), N(86), N(74));
  for (let y = 5; y < 34; y += 5.5) s += path(poly([P(-160, y, 96), P(160, y, 96), P(160, y, -96)], false), 'none', { stroke: N(72), 'stroke-width': 1.2 });
  const R = (x, z, y) => { const a = rad(-16), xr = x * Math.cos(a) - z * Math.sin(a) + 14, zr = x * Math.sin(a) + z * Math.cos(a) - 6; return P(xr, y, zr); };
  const RQ = (pts, fill, y, at) => path(poly(pts.map(p => R(p[0], p[1], y))), fill, at);
  s += RQ([[-160, -96], [160, -96], [160, 96], [-160, 96]], N(10), 34, { opacity: 0.1, transform: tr(4, 6) });
  s += RQ([[-160, 96], [160, 96], [160, 96], [-160, 96]], N(80), 37);
  s += path(poly([R(-160, 96, 34), R(160, 96, 34), R(160, 96, 37.5), R(-160, 96, 37.5)]), N(84)) + path(poly([R(160, 96, 34), R(160, -96, 34), R(160, -96, 37.5), R(160, 96, 37.5)]), N(74));
  s += RQ([[-160, -96], [160, -96], [160, 96], [-160, 96]], WH, 37.5);
  s += RQ([[-160, -96], [-56, -96], [-56, 96], [-160, 96]], c, 37.5);
  const lc = R(-108, 0, 37.5); s += ellipse(lc[0], lc[1], 30, 30 * P.sp, WH, { transform: rot(-3, lc[0], lc[1]) }) + ellipse(lc[0], lc[1], 16, 16 * P.sp, shade(c, 6));
  s += RQ([[-28, -56], [100, -56], [100, -40], [-28, -40]], shade(c, -10), 37.5) + RQ([[-28, -24], [60, -24], [60, -14], [-28, -14]], N(80), 37.5);
  [20, 42, 64].forEach(z => { s += RQ([[-28, z], [120, z], [120, z + 9], [-28, z + 9]], N(86), 37.5); });
  return s;
}
add('business-cards', 'Stack of business cards', 'business card visiting card contact networking stack print brand identity professional', cardStack(), [113, 148, 495, 433]);

function fountainPen(c) {
  /* along +x from the nib tip at 0,0 */
  const hi = shade(c, 14), d = shade(c, -12);
  return path('M0 0C18 -3 38 -13 64 -15V15C38 13 18 3 0 0Z', N(80)) + path('M0 0C18 -3 38 -13 64 -15V0Z', N(92)) +
    line(6, 0, 44, 0, N(30), 2.4) + circle(46, 0, 3.6, N(30)) +
    path(rrect(64, -14, 40, 28, 3), N(22)) + path(rrect(64, -14, 40, 9, [3, 3, 0, 0]), N(36)) +
    path('M104 -18H300Q330 -18 330 0Q330 18 300 18H104Z', c) + path('M104 -18H300Q326 -18 329 -6H104Z', hi) + path('M104 9H316Q312 18 300 18H104Z', d) +
    rect(104, -18, 10, 36, N(76)) + rect(262, -18, 8, 36, N(76)) +
    path(rrect(240, -26, 84, 9, 4.5), N(70)) + path(rrect(240, -26, 84, 4, 2), N(86));
}

function contract() {
  const c = '#1d3d7a', gd = '#e8a317';
  let s = path(rrect(70, 40, 350, 490, 14), N(88), { transform: rot(4, 245, 285) }) +
    path(rrect(66, 30, 350, 500, 14), N(30), { opacity: 0.12, transform: tr(6, 8) }) +
    path(rrect(66, 30, 350, 500, 14), WH) +
    path(rrect(146, 72, 190, 20, 10), c) + path(rrect(176, 104, 130, 10, 5), N(80));
  [[146, 290], [170, 270], [194, 284], [218, 220], [256, 290], [280, 260], [304, 286], [328, 180]].forEach(([y, w]) => { s += path(rrect(100, y, w, 10, 5), N(86)); });
  s += line(240, 452, 380, 452, N(55), 3) + stroke('M246 440C258 410 270 404 268 424C266 444 280 446 290 430C298 418 306 424 304 436C302 446 318 440 330 432', c, 4);
  const tail = (x, a) => g(path(poly([[-17, 0], [17, 0], [17, 96], [0, 80], [-17, 96]]), shade(gd, -6)) + path(poly([[0, 0], [17, 0], [17, 96], [0, 80]]), shade(gd, -18)), { transform: tr(x, 440) + ' ' + rot(a) });
  s += tail(130, 14) + tail(168, -14) +
    path(K.scallop(150, 432, 48, 20, 4), shade(gd, -10)) + circle(150, 432, 46, gd) + circle(150, 432, 34, shade(gd, -8)) + circle(150, 432, 30, shade(gd, 8)) +
    path(star(150, 432, 5, 17, 7), WH);
  s += g(fountainPen(c), { transform: tr(344, 424) + ' ' + rot(-60) });
  return s;
}
add('contract', 'Contract with seal and fountain pen', 'contract agreement deal legal document seal certificate fountain pen signing lawyer notary', contract(), [53, 28, 525, 542]);

function clipboard() {
  const c = '#b9773f', gr = '#1b9e5a';
  let s = path(rrect(40, 52, 400, 548, 26), shade(c, -14)) + path(rrect(40, 44, 400, 548, 26), c) + path(rrect(40, 44, 400, 40, [26, 26, 0, 0]), shade(c, 8)) +
    path(rrect(78, 98, 324, 462, 10), N(84), { transform: tr(4, 5) }) + path(rrect(78, 98, 324, 462, 10), WH);
  s += path('M168 112V70Q168 52 186 52H204A36 36 0 0 1 276 52H294Q312 52 312 70V112Q312 122 302 122H178Q168 122 168 112Z', N(64)) +
    path('M168 86V70Q168 52 186 52H204A36 36 0 0 1 276 52H294Q312 52 312 70V86Z', N(80)) + circle(240, 48, 13, shade(c, -2)) + circle(240, 48, 13, 'none', { stroke: N(58), 'stroke-width': 3 });
  s += path(rrect(118, 154, 170, 18, 9), shade(c, -20));
  [210, 290, 370, 450].forEach((y, i) => {
    s += path(rrect(118, y, 40, 40, 10), 'none', { stroke: N(70), 'stroke-width': 4 }) + path(rrect(180, y + 8, i === 3 ? 120 : 186, 10, 5), N(84)) + path(rrect(180, y + 26, 110, 8, 4), N(90));
    if (i < 3) s += stroke('M126 ' + f(y + 20) + 'L140 ' + f(y + 34) + 'L170 ' + f(y - 4), gr, 9);
  });
  return s;
}
add('clipboard-checklist', 'Clipboard with checklist', 'clipboard checklist list tasks to do plan done tick check survey inspection quality', clipboard(), [40, 12, 440, 600]);

function barChart() {
  const c = '#3a86ff', a = '#ff6b35';
  let s = path(rrect(36, 456, 528, 16, 8), N(40));
  const bars = [[70, 130], [190, 200], [310, 280], [430, 370]];
  bars.forEach(([x, h], i) => {
    const y = 456 - h, k = shade(c, 12 - i * 6);
    s += path(poly([[x + 92, y], [x + 110, y - 14], [x + 110, 456 - 6], [x + 92, 456]]), shade(k, -16)) +
      path(poly([[x, y], [x + 18, y - 14], [x + 110, y - 14], [x + 92, y]]), shade(k, 14)) +
      rect(x, y, 92, h, k) + rect(x, y, 30, h, shade(k, 6));
  });
  const pts = [[40, 360], [170, 250], [262, 300], [484, 92]];
  const dd = poly(pts, false);
  s += stroke(dd, shade(a, -18), 30, { transform: tr(0, 7) }) + stroke(dd, a, 30);
  const [p, q] = [pts[2], pts[3]], ang = Math.atan2(q[1] - p[1], q[0] - p[0]) * 180 / Math.PI;
  s += path(arrowHead(q[0], q[1] + 7, ang, 46, 62), shade(a, -18)) + path(arrowHead(q[0], q[1], ang, 46, 62), a);
  return s;
}
add('bar-chart-growth', 'Rising bar chart with arrow', 'growth chart graph bar profit sales increase success business report progress statistics', barChart(), [25, 51, 565, 473]);

function pieChart() {
  const c = '#4b3fbf', a = '#f2b632', cx = 280, cy = 230, R = 230, sp = 0.6, T = 50;
  const ry = R * sp;
  const at = (deg, dx, dy, h) => [cx + (dx || 0) + R * Math.cos(rad(deg)), cy + (dy || 0) + R * Math.sin(rad(deg)) * sp + (h || 0)];
  const wall = (a0, a1, col, dx, dy) => { const p0 = at(a0, dx, dy), p1 = at(a1, dx, dy), q1 = at(a1, dx, dy, T), q0 = at(a0, dx, dy, T); return path('M' + pt(...p0) + 'A' + f(R) + ' ' + f(ry) + ' 0 0 1 ' + pt(...p1) + 'L' + pt(...q1) + 'A' + f(R) + ' ' + f(ry) + ' 0 0 0 ' + pt(...q0) + 'Z', col); };
  const top = (a0, a1, col, dx, dy) => { const p0 = at(a0, dx, dy), p1 = at(a1, dx, dy); return path('M' + pt(cx + (dx || 0), cy + (dy || 0)) + 'L' + pt(...p0) + 'A' + f(R) + ' ' + f(ry) + ' 0 ' + (a1 - a0 > 180 ? 1 : 0) + ' 1 ' + pt(...p1) + 'Z', col, { stroke: col, 'stroke-width': 0.8, 'stroke-linejoin': 'round' }); };
  const cut = (deg, col, dx, dy) => { const p = at(deg, dx, dy), q = at(deg, dx, dy, T); return path(poly([[cx + (dx || 0), cy + (dy || 0)], p, q, [cx + (dx || 0), cy + (dy || 0) + T]]), col); };
  const s1 = c, s2 = shade(c, 18), s3 = shade(c, -12);
  let s = wall(70, 180, shade(s1, -18)) + wall(0, 20, shade(s3, -16)) + cut(20, shade(s3, -26));
  s += top(70, 200, s1) + top(200, 290, s2) + top(290, 380, s3);
  const dx = 46 * Math.cos(rad(45)), dy = 46 * Math.sin(rad(45)) * sp;
  s += cut(70, shade(a, -14), dx, dy) + wall(20, 70, shade(a, -22), dx, dy) + top(20, 70, a, dx, dy);
  return s;
}
add('pie-chart', 'Pie chart with one slice out', 'pie chart graph share market statistics data report analysis percent business finance', pieChart(), [49, 91, 529, 429]);

function easelChart() {
  const c = '#169c9c';
  let s = stroke('M260 360V586', N(36), 16) +
    stroke('M150 350L86 598', N(54), 18) + stroke('M370 350L434 598', N(46), 18) +
    path(rrect(228, 22, 64, 34, 8), N(56)) +
    path(rrect(28, 40, 464, 324, 16), N(74)) + path(rrect(28, 40, 464, 12, [16, 16, 0, 0]), N(84)) + path(rrect(44, 56, 432, 292, 6), WH) +
    path(rrect(40, 356, 440, 22, 6), N(62)) + path(rrect(40, 356, 440, 8, [6, 6, 0, 0]), N(76)) + path(rrect(330, 344, 60, 12, 6), shade(c, -10));
  for (let i = 0; i < 4; i++) s += line(84, 100 + i * 56, 452, 100 + i * 56, N(92), 2);
  s += stroke('M84 84V316H452', N(70), 4);
  const pts = [[96, 290], [170, 244], [234, 262], [306, 176], [370, 196], [440, 104]];
  s += path(smooth(pts, false, 0.35) + 'L440 316H96Z', c, { opacity: 0.16 }) + stroke(smooth(pts, false, 0.35), c, 7);
  pts.forEach(p => { s += circle(p[0], p[1], 10, c) + circle(p[0], p[1], 4.5, WH); });
  return s;
}
add('chart-board', 'Line chart on a presentation board', 'presentation board easel chart graph meeting training seminar workshop report growth whiteboard', easelChart(), [28, 22, 492, 606]);

function target() {
  const c = '#e63946', a = '#f2b632';
  let s = circle(268, 288, 236, shade(c, -30));
  [[236, c], [194, WH], [152, c], [110, WH], [68, c], [28, WH]].forEach(([r, col], i) => { s += circle(260, 280, r, i === 0 ? c : col); });
  s += path('M260 44A236 236 0 0 0 44 220', 'none', { stroke: WH, 'stroke-width': 8, 'stroke-linecap': 'round', opacity: 0.25 });
  s += ellipse(266, 286, 22, 10, N(10), { opacity: 0.25, transform: rot(-45, 266, 286) });
  /* arrow from the top right, stuck in the centre */
  const A = (pts) => poly(turn(pts, 260, 280, -45));
  s += line(...turn([[4, 0], [300, 0]], 260, 280, -45).flat(), N(30), 12) + line(...turn([[8, -2], [296, -2]], 260, 280, -45).flat(), N(46), 4) +
    path(A([[236, -6], [272, -48], [322, -48], [290, -6]]), a) + path(A([[236, 6], [272, 48], [322, 48], [290, 6]]), shade(a, -16)) +
    path(A([[296, -9], [318, -9], [318, 9], [296, 9]]), N(26));
  return s;
}
add('target-arrow', 'Target with arrow in the bullseye', 'target goal aim bullseye arrow success focus objective strategy marketing achievement dart', target(), [24, 18, 522, 524]);

function rocket() {
  const c = '#4b3fbf', fl = '#ff8a1f';
  const half = 'M260 40C318 88 342 168 342 252C342 322 334 378 324 424H260Z';
  let s = '';
  /* smoke */
  [[150, 560, 54, N(90)], [92, 586, 40, N(84)], [370, 560, 54, N(86)], [430, 586, 40, N(80)], [210, 596, 44, N(94)], [312, 596, 44, N(90)]].forEach(([x, y, r, col]) => { s += circle(x, y, r, col); });
  s += path('M226 440Q206 520 260 600Q314 520 294 440Z', fl) + path('M240 440Q230 500 260 556Q290 500 280 440Z', shade(fl, 22));
  s += path(rrect(214, 412, 92, 34, 10), N(40)) + path(rrect(214, 412, 46, 34, [10, 0, 0, 10]), N(52));
  const fin = 'M196 300C150 330 118 380 118 470L210 418Z';
  s += path(fin, shade(c, 6)) + mirrorX(path(fin, shade(c, -14)), 260);
  s += path(half, N(94)) + mirrorX(path(half, N(82)), 260) + path('M260 40V424H244C240 300 236 160 260 40Z', WH, { opacity: 0.5 });
  s += defs(clip('rk', half + 'M260 40C202 88 178 168 178 252C178 322 186 378 196 424H260Z')) +
    g(rect(160, 30, 200, 100, c) + rect(260, 30, 100, 100, shade(c, -12)) + rect(160, 30, 100, 100, shade(c, 6)), { 'clip-path': url('rk') });
  s += path('M248 410H272V330Q272 316 260 316Q248 316 248 330Z', shade(c, -10));
  s += circle(260, 222, 50, shade(c, -12)) + circle(260, 222, 37, '#7fd3f5') + path('M260 185A37 37 0 0 0 223 222H260Z', '#b7e8fa') + circle(246, 208, 8, WH, { opacity: 0.8 });
  return s;
}
add('rocket', 'Rocket launching', 'rocket launch startup start up growth boost new business idea fast success space', rocket(), [52, 30, 470, 640]);

function lightbulb() {
  const c = '#ffc21a';
  let s = '';
  [-195, -160, -125, -90, -55, -20, 15].forEach(a => {
    const p0 = polar(260, 220, 184, a - 0), p1 = polar(260, 220, 226, a);
    s += line(p0[0], p0[1], p1[0], p1[1], shade(c, -6), 16);
  });
  const bulb = 'M206 430C206 372 112 330 112 222A148 148 0 0 1 408 222C408 330 314 372 314 430Z';
  s += defs(radial('gl', [[0, shade(c, 30)], [0.5, c], [1, shade(c, -12)]], 0.36, 0.3, 0.8)) + path(bulb, url('gl'));
  s += stroke('M154 194A110 110 0 0 1 238 116', WH, 14, { opacity: 0.6 });
  s += stroke('M236 430V320L214 270M284 430V320L306 270', shade(c, -34), 6) + stroke('M214 270Q226 246 238 270Q250 294 260 270Q270 246 282 270Q294 294 306 270', shade(c, -34), 6);
  [[198, 430, N(78)], [204, 462, N(66)], [204, 490, N(66)]].forEach(([x, y, col]) => { s += path(rrect(x, y, 2 * (260 - x), 30, 12), col); });
  s += path(rrect(198, 430, 124, 10, [12, 12, 0, 0]), N(88)) + line(212, 476, 308, 470, N(52), 4) + line(212, 504, 308, 498, N(52), 4);
  s += path('M222 520H298Q298 556 260 556Q222 556 222 520Z', N(30));
  return s;
}
add('lightbulb', 'Light bulb idea', 'idea light bulb creative innovation think solution brainstorm tip inspiration smart', lightbulb(), [34, -14, 486, 556]);

function gear(cx, cy, rO, rR, n, start, hole) {
  const p = [], pitch = 360 / n, hb = pitch * 0.29, ht = pitch * 0.16;
  for (let i = 0; i < n; i++) {
    const a = start + i * pitch;
    p.push(polar(cx, cy, rR, a - hb), polar(cx, cy, rO, a - ht), polar(cx, cy, rO, a + ht), polar(cx, cy, rR, a + hb), polar(cx, cy, rR, a + pitch / 2));
  }
  return roundPoly(p, 0.16) + (hole ? circ(cx, cy, hole) : '');
}
function gearDraw(cx, cy, rO, rR, n, start, c) {
  return path(gear(cx + 8, cy + 10, rO, rR, n, start, rR * 0.26), shade(c, -24), { 'fill-rule': 'evenodd' }) +
    path(gear(cx, cy, rO, rR, n, start, rR * 0.26), c, { 'fill-rule': 'evenodd' }) +
    path(circ(cx, cy, rR * 0.8) + circ(cx, cy, rR * 0.5), shade(c, 10), { 'fill-rule': 'evenodd' }) +
    path(circ(cx, cy, rR * 0.5) + circ(cx, cy, rR * 0.26), shade(c, -8), { 'fill-rule': 'evenodd' });
}
function gears() {
  return gearDraw(214, 300, 196, 160, 12, -20, '#3a86ff') + gearDraw(214 + 278 * Math.cos(rad(-38)), 300 + 278 * Math.sin(rad(-38)), 120, 88, 7, 142, '#ff8a1f');
}
add('gears', 'Pair of gears', 'gears cogs settings process engineering mechanism teamwork workflow service repair system', gears(), [19, 15, 560, 504]);

function puzzlePiece(x, y, L, e) {
  /* e = [top, right, bottom, left]: 1 knob out, -1 socket, 0 flat; clockwise */
  const pts = [[x, y], [x + L, y], [x + L, y + L], [x, y + L]];
  let d = 'M' + pt(x, y);
  for (let i = 0; i < 4; i++) {
    const A = pts[i], B = pts[(i + 1) % 4], t = e[i];
    if (!t) { d += 'L' + pt(B[0], B[1]); continue; }
    const dx = (B[0] - A[0]) / L, dy = (B[1] - A[1]) / L, nx = dy * t, ny = -dx * t;
    const m1 = [A[0] + dx * L * 0.37, A[1] + dy * L * 0.37], m2 = [A[0] + dx * L * 0.63, A[1] + dy * L * 0.63];
    const n1 = [m1[0] + nx * 8, m1[1] + ny * 8], n2 = [m2[0] + nx * 8, m2[1] + ny * 8];
    d += 'L' + pt(m1[0], m1[1]) + 'Q' + pt(m1[0] + nx * 4 + dx * 6, m1[1] + ny * 4 + dy * 6) + ' ' + pt(n1[0] + dx * 2, n1[1] + dy * 2) +
      'A' + f(L * 0.16) + ' ' + f(L * 0.16) + ' 0 1 ' + (t > 0 ? 1 : 0) + ' ' + pt(n2[0] - dx * 2, n2[1] - dy * 2) +
      'Q' + pt(m2[0] + nx * 4 - dx * 6, m2[1] + ny * 4 - dy * 6) + ' ' + pt(m2[0], m2[1]) + 'L' + pt(B[0], B[1]);
  }
  return d + 'Z';
}
function puzzle() {
  const c = '#3a86ff', a = '#ff8a1f';
  const pa = puzzlePiece(60, 150, 230, [1, 1, -1, 0]), pb = puzzlePiece(296, 150, 230, [-1, 0, 1, -1]);
  const piece = (d, col, id) => path(d, shade(col, -22), { transform: tr(7, 9) }) + path(d, col) +
    g(path(d, 'none', { stroke: shade(col, 16), 'stroke-width': 14, transform: tr(7, 7) }) + path(d, 'none', { stroke: shade(col, -10), 'stroke-width': 10, transform: tr(-6, -6) }), { 'clip-path': url(id) });
  return defs(clip('pa', pa) + clip('pb', pb)) + piece(pa, c, 'pa') + g(piece(pb, a, 'pb'), { transform: tr(72, -58) });
}
add('puzzle', 'Two puzzle pieces fitting together', 'puzzle pieces jigsaw solution teamwork partnership fit together problem solving strategy collaboration', puzzle(), [54, 75, 605, 400]);

function coinsGrowth() {
  const gd = '#f2b632', gr = '#1b9e5a', rx = 64, ry = 21, th = 15;
  let s = defs(cylG('cs', shade(gd, -4), 14, -24));
  const r = K.rng(7);
  const stack = (cx, base, n) => {
    let o = '';
    for (let i = 0; i < n; i++) {
      const x = cx + (i && i < n - 1 ? (r() - 0.5) * 4 : 0), yb = base - i * th, yt = yb - th;
      o += path(cylSide(x, yt, yb, rx, ry), url('cs')) + path('M' + pt(x - rx, yt) + 'A' + f(rx) + ' ' + f(ry) + ' 0 0 0 ' + pt(x + rx, yt), 'none', { stroke: shade(gd, 16), 'stroke-width': 2, opacity: 0.8 });
    }
    const yt = base - n * th;
    return o + ellipse(cx, yt, rx, ry, shade(gd, 12)) + ellipse(cx, yt, rx - 12, ry - 4, shade(gd, -6)) + ellipse(cx, yt + 1.6, rx - 15, ry - 5.4, shade(gd, 6));
  };
  s += stack(110, 470, 4) + stack(262, 470, 7) + stack(414, 470, 11);
  const d = 'M44 340Q290 352 486 92';
  s += stroke(d, shade(gr, -16), 26, { transform: tr(0, 7) }) + stroke(d, gr, 26);
  const ang = Math.atan2(92 - 352, 486 - 290) * 180 / Math.PI;
  s += path(arrowHead(486, 99, ang, 42, 58), shade(gr, -16)) + path(arrowHead(486, 92, ang, 42, 58), gr);
  return s;
}
add('coins-growth', 'Coin stacks with growth arrow', 'coins money savings investment growth profit finance income budget gold wealth', coinsGrowth(), [31, 48, 521, 491]);

function hourglass() {
  const w = '#8a5a35', sd = '#f2b632';
  const glass = 'M110 72H290C290 170 222 236 210 300C222 364 290 430 290 528H110C110 430 178 364 190 300C178 236 110 170 110 72Z';
  let s = defs(clip('hg', glass) + cylG('sd', sd, 12, -18));
  s += path(glass, N(95)) + path('M200 72H290C290 170 222 236 210 300C222 364 290 430 290 528H200Z', N(89));
  s += g(path('M100 176Q200 194 300 176V300H100Z', url('sd')) + rect(196, 290, 8, 190, sd) +
    path('M100 540V500Q150 440 200 428Q250 440 300 500V540Z', url('sd')), { 'clip-path': url('hg') });
  s += path('M128 96C130 160 164 214 186 262', 'none', { stroke: WH, 'stroke-width': 10, 'stroke-linecap': 'round', opacity: 0.9 }) +
    path('M130 506C134 452 160 404 180 372', 'none', { stroke: WH, 'stroke-width': 8, 'stroke-linecap': 'round', opacity: 0.7 });
  s += path(rrect(74, 66, 22, 468, 8), shade(w, 6)) + path(rrect(304, 66, 22, 468, 8), shade(w, -14));
  [[36, 1], [526, -1]].forEach(([y, k]) => {
    s += path(rrect(56, y, 288, 40, 14), shade(w, -10)) + path(rrect(56, y, 288, 26, 14), k > 0 ? shade(w, 8) : w) + path(rrect(68, y + 4, 200, 8, 4), WH, { opacity: 0.18 });
  });
  return s;
}
add('hourglass', 'Hourglass with sand', 'hourglass sand timer time deadline wait patience limited offer countdown history', hourglass(), [56, 36, 344, 566]);

function hand(cx, cy, ang, len, w, tail) {
  return roundPoly(turn([[-tail, -w * 0.7], [len - w, -w * 0.35], [len, 0], [len - w, w * 0.35], [-tail, w * 0.7]], cx, cy, ang), 0.15);
}
function wallClock() {
  const c = '#1d3557', a = '#e63946';
  let s = circle(258, 260, 232, shade(c, -12)) + circle(250, 250, 232, c) +
    path('M46 210A208 208 0 0 1 210 46', 'none', { stroke: shade(c, 18), 'stroke-width': 10, 'stroke-linecap': 'round' }) +
    circle(250, 250, 198, shade(c, -16)) + circle(250, 250, 190, WH) +
    defs(clip('fc', circ(250, 250, 190))) + g(circle(242, 242, 196, 'none', { stroke: N(86), 'stroke-width': 14 }), { 'clip-path': url('fc') });
  for (let i = 0; i < 60; i++) {
    const a5 = i % 5 === 0, p0 = polar(250, 250, a5 ? 172 : 172, i * 6), p1 = polar(250, 250, a5 ? 146 : 162, i * 6);
    s += line(p0[0], p0[1], p1[0], p1[1], a5 ? c : N(66), a5 ? 9 : 3);
  }
  s += path(hand(254, 256, 215, 100, 22, 22), N(10), { opacity: 0.12 }) + path(hand(254, 256, -30, 140, 16, 22), N(10), { opacity: 0.12 }) +
    path(hand(250, 250, 215, 100, 22, 22), c) + path(hand(250, 250, -30, 140, 16, 22), c) +
    line(...turn([[-40, 0], [150, 0]], 250, 250, 128).flat(), a, 5) + circle(250, 250, 15, a) + circle(250, 250, 6, WH);
  return s;
}
add('wall-clock', 'Wall clock', 'clock time hours opening hours schedule appointment deadline office wall watch', wallClock(), [18, 18, 490, 492]);

function mapPin() {
  const m = '#2a9d8f', r = '#e63946', X0 = 40, Y0 = 300, PW = 130, H = 220;
  const off = (u) => { const i = Math.max(0, Math.min(3, Math.floor(u / PW))), t = (u - i * PW) / PW, z = [0, -26, 0, -26, 0]; return z[i] + (z[i + 1] - z[i]) * t; };
  const M = (u, v) => [X0 + u + v * 0.16, Y0 + v * 0.6 + off(u)];
  const MQ = (pts, fill, a) => path(poly(pts.map(p => M(p[0], p[1]))), fill, a);
  const road = (u0, v0, u1, v1) => { const p = [[u0, v0]]; [130, 260, 390].forEach(fu => { if ((fu - u0) * (fu - u1) < 0) p.push([fu, v0 + (v1 - v0) * (fu - u0) / (u1 - u0)]); }); p.push([u1, v1]); return poly(p.map(q => M(q[0], q[1])), false); };
  const blob = (u, v, ru, rv) => { const p = []; for (let i = 0; i < 14; i++) { const a = i * Math.PI * 2 / 14, k = 1 + 0.12 * Math.sin(i * 2.3); p.push(M(u + ru * k * Math.cos(a), v + rv * k * Math.sin(a))); } return smooth(p, true); };
  let s = '';
  for (let i = 0; i < 4; i++) s += MQ([[i * PW, 0], [(i + 1) * PW, 0], [(i + 1) * PW, H], [i * PW, H]], i % 2 ? '#e6e1d6' : '#f5f2ea');
  s += path(blob(80, 60, 52, 40), shade(m, 22)) + path(blob(430, 160, 62, 44), shade(m, 22)) + path(blob(300, 186, 40, 26), shade(m, 30));
  const rd = [[0, 120, 520, 96, 14], [190, 0, 214, 220, 11], [360, 0, 330, 220, 9], [0, 200, 210, 220, 7]];
  rd.forEach(q => { s += stroke(road(q[0], q[1], q[2], q[3]), N(78), q[4] + 4); });
  rd.forEach(q => { s += stroke(road(q[0], q[1], q[2], q[3]), WH, q[4]); });
  for (let i = 1; i < 4; i++) s += stroke(poly([M(i * PW, 0), M(i * PW, H)], false), N(70), 2, { opacity: 0.5 });
  s += stroke(road(60, 176, 196, 120) + road(196, 120, 286, 108), r, 6, { 'stroke-dasharray': '2 13' });
  const [tx, ty] = M(290, 104);
  s += ellipse(tx, ty, 52, 15, N(10), { opacity: 0.22 });
  const pin = 'M' + pt(tx, ty) + 'C' + pt(tx - 28, ty - 52) + ' ' + pt(tx - 98, ty - 110) + ' ' + pt(tx - 98, ty - 192) + 'A98 98 0 0 1 ' + pt(tx + 98, ty - 192) + 'C' + pt(tx + 98, ty - 110) + ' ' + pt(tx + 28, ty - 52) + ' ' + pt(tx, ty) + 'Z';
  s += path(pin, r) + path('M' + pt(tx, ty) + 'C' + pt(tx + 28, ty - 52) + ' ' + pt(tx + 98, ty - 110) + ' ' + pt(tx + 98, ty - 192) + 'A98 98 0 0 0 ' + pt(tx, ty - 290) + 'V' + f(ty) + 'Z', shade(r, -10)) +
    circle(tx, ty - 192, 42, WH) + path('M' + pt(tx - 72, ty - 214) + 'A76 76 0 0 1 ' + pt(tx - 22, ty - 264), 'none', { stroke: WH, 'stroke-width': 10, 'stroke-linecap': 'round', opacity: 0.35 });
  return s;
}
add('map-pin', 'Location pin on a folded map', 'location pin map address directions find us visit store place gps navigation local', mapPin(), [40, 66, 595, 434]);

function ratingCard() {
  const gd = '#f5b301', c = '#3a86ff';
  let s = path(rrect(20, 30, 560, 330, 30), N(30), { opacity: 0.12, transform: tr(6, 10) }) + path(rrect(20, 30, 560, 330, 30), WH, { stroke: N(90), 'stroke-width': 2 }) +
    defs(clip('av', circ(112, 128, 54))) + circle(112, 128, 54, shade(c, 34)) +
    g(circle(112, 114, 22, c) + ellipse(112, 178, 42, 32, c), { 'clip-path': url('av') }) +
    path(rrect(192, 92, 210, 22, 11), N(28)) + path(rrect(192, 130, 140, 14, 7), N(80)) +
    path(rrect(192, 162, 300, 10, 5), N(90)) + path(rrect(192, 182, 220, 10, 5), N(90));
  for (let i = 0; i < 5; i++) {
    const x = 104 + i * 98;
    s += path(softStar(x, 266, 5, 42, 18, -90, 0.12), shade(gd, -16), { transform: tr(0, 5) }) + path(softStar(x, 266, 5, 42, 18, -90, 0.12), gd) +
      path('M' + pt(x, 225) + 'L' + pt(x - 10, 252) + 'L' + pt(x - 38, 253) + 'Q' + pt(x - 22, 256) + ' ' + pt(x, 266) + 'Z', shade(gd, 16), { opacity: 0.9 });
  }
  return s;
}
add('rating-card', 'Five-star review card', 'review rating five stars feedback testimonial customer satisfaction quality google review best', ratingCard(), [20, 30, 586, 370]);

function bell() {
  const c = '#f2b632', r = '#e63946';
  const half = 'M240 78C318 78 360 136 362 218L368 330C372 370 392 390 412 408H240Z';
  let s = circle(240, 64, 26, shade(c, -10)) + circle(234, 58, 10, shade(c, 12)) +
    path('M196 446A44 44 0 0 0 284 446Z', shade(c, -24)) +
    mirrorX(path(half, c), 240) + path(half, shade(c, -12)) +
    path('M168 120Q132 160 130 230L126 330', 'none', { stroke: shade(c, 18), 'stroke-width': 14, 'stroke-linecap': 'round', opacity: 0.8 }) +
    path(rrect(46, 400, 388, 46, 23), shade(c, -6)) + path(rrect(46, 400, 388, 18, [23, 23, 0, 0]), shade(c, 8)) +
    circle(372, 118, 64, WH) + circle(372, 118, 52, r) + path('M340 100A36 36 0 0 1 368 80', 'none', { stroke: WH, 'stroke-width': 7, 'stroke-linecap': 'round', opacity: 0.45 });
  s += stroke('M60 172Q38 222 56 272', c, 12) + stroke('M424 216Q446 266 428 316', c, 12);
  return s;
}
add('notification-bell', 'Notification bell', 'bell notification alert reminder new message subscribe news update ring announcement', bell(), [41, 38, 442, 490]);

function cloudUpload() {
  const c = '#3d8ef0';
  const parts = (dy) => [rrect(56, 196 + dy, 488, 184, 92), circ(204, 214 + dy, 112), circ(344, 176 + dy, 138), circ(462, 254 + dy, 92)];
  let s = '<defs><linearGradient id="cg" gradientUnits="userSpaceOnUse" x1="0" y1="40" x2="0" y2="380"><stop offset="0" stop-color="' + shade(c, 18) + '"/><stop offset="1" stop-color="' + shade(c, -4) + '"/></linearGradient></defs>';
  parts(14).forEach(d => { s += path(d, shade(c, -20)); });
  parts(0).forEach(d => { s += path(d, url('cg')); });
  s += path('M128 230A92 92 0 0 1 196 126', 'none', { stroke: WH, 'stroke-width': 12, 'stroke-linecap': 'round', opacity: 0.3 });
  s += path(rrect(272, 214, 56, 130, 16), WH) + path(roundPoly([[300, 128], [378, 222], [222, 222]], 0.12), WH);
  return s;
}
add('cloud-upload', 'Cloud upload', 'cloud upload storage backup online data sync save internet hosting digital', cloudUpload(), [56, 38, 554, 394]);

function house() {
  const P = cam(30, 18, 300, 470), wl = '#f6e7cf', rf = '#d1495b', gl = '#8fd0f0';
  const ry = (z) => 262 - Math.abs(z) / 108 * 122;
  let s = box(P, -160, 160, -12, 0, -98, 98, N(80), N(66), N(54));
  /* back roof slope and the right gable */
  s += quad(P, [[-166, 140, -110], [166, 140, -110], [166, 262, 0], [-166, 262, 0]], shade(rf, -26));
  s += box(P, -150, 150, 0, 150, -90, 90, wl, wl, shade(wl, -14));
  s += quad(P, [[150, 150, 90], [150, 150, -90], [150, 252, 0]], shade(wl, -14));
  s += quad(P, [[150, 150, 90], [150, 150, -90], [150, 162, -80], [150, 162, 80]], shade(wl, -26), { opacity: 0.5 });
  { const p = []; for (let k = 0; k < 16; k++) { const q = k * Math.PI / 8; p.push(P(150, 188 + 16 * Math.sin(q), 16 * Math.cos(q))); } s += path(smooth(p, true), WH) ; const p2 = []; for (let k = 0; k < 16; k++) { const q = k * Math.PI / 8; p2.push(P(150, 188 + 11 * Math.sin(q), 11 * Math.cos(q))); } s += path(smooth(p2, true), shade(gl, -24)); }
  /* front: door and windows */
  s += quad(P, [[-118, 0, 90], [-66, 0, 90], [-66, 100, 90], [-118, 100, 90]], shade(rf, -18)) + quad(P, [[-118, 0, 90], [-108, 0, 90], [-108, 100, 90], [-118, 100, 90]], shade(rf, -30));
  const dk = P(-76, 50, 90); s += circle(dk[0], dk[1], 4, N(88));
  [[-34, 30], [56, 120]].forEach(([x0, x1]) => {
    s += quad(P, [[x0 - 6, 44, 90], [x1 + 6, 44, 90], [x1 + 6, 116, 90], [x0 - 6, 116, 90]], WH) +
      quad(P, [[x0, 50, 90], [x1, 50, 90], [x1, 110, 90], [x0, 110, 90]], gl) +
      quad(P, [[x0, 80, 90], [(x0 + x1) / 2, 110, 90], [(x0 + x1) / 2 + 14, 110, 90], [x0, 92, 90]], WH, { opacity: 0.5, stroke: null }) +
      quad(P, [[(x0 + x1) / 2 - 2, 50, 90], [(x0 + x1) / 2 + 2, 50, 90], [(x0 + x1) / 2 + 2, 110, 90], [(x0 + x1) / 2 - 2, 110, 90]], WH) +
      quad(P, [[x0 - 10, 38, 92], [x1 + 10, 38, 92], [x1 + 10, 44, 96], [x0 - 10, 44, 96]], N(88));
  });
  /* chimney rising out of the front slope */
  const cx0 = 60, cx1 = 100, cz0 = 10, cz1 = 42;
  /* front roof slope with its thickness */
  s += quad(P, [[-166, 140, 110], [166, 140, 110], [166, 132, 110], [-166, 132, 110]], shade(rf, -20));
  s += quad(P, [[-166, 140, 110], [166, 140, 110], [166, 262, 0], [-166, 262, 0]], rf);
  s += quad(P, [[166, 140, 110], [166, 262, 0], [166, 252, 0], [166, 132, 110]], shade(rf, -30));
  s += quad(P, [[166, 262, 0], [166, 140, -110], [166, 132, -110], [166, 252, 0]], shade(rf, -34));
  s += quad(P, [[cx0, ry(cz1), cz1], [cx1, ry(cz1), cz1], [cx1, 320, cz1], [cx0, 320, cz1]], shade(rf, -6)) +
    quad(P, [[cx1, ry(cz1), cz1], [cx1, ry(cz0), cz0], [cx1, 320, cz0], [cx1, 320, cz1]], shade(rf, -22));
  s += box(P, cx0 - 6, cx1 + 6, 320, 332, cz0 - 6, cz1 + 6, N(84), N(70), N(58));
  for (let k = 1; k < 5; k++) { const z = 110 - k * 22; s += quad(P, [[-166, ry(z), z], [166, ry(z), z], [166, ry(z) + 2.5, z - 1], [-166, ry(z) + 2.5, z - 1]], shade(rf, 8), { stroke: null }); }
  return s;
}
add('house', 'House with a chimney', 'house home property real estate rent buy sell new home family residential mortgage', house(), [101, 163, 500, 533]);

function houseKey() {
  const gd = '#e8a317', t = '#3a86ff';
  const bow = roundPoly([[60, 160], [150, 72], [240, 160], [240, 300], [60, 300]], 0.1);
  let s = circle(150, 262, 64, 'none', { stroke: N(62), 'stroke-width': 9 }) +
    stroke('M150 326Q170 344 160 380', N(46), 4);
  s += path(bow + circ(150, 214, 34), shade(gd, -16), { 'fill-rule': 'evenodd', transform: tr(5, 6) }) +
    path(bow + circ(150, 214, 34), gd, { 'fill-rule': 'evenodd' }) +
    path(roundPoly([[80, 168], [150, 100], [220, 168], [220, 282], [80, 282]], 0.1) + circ(150, 214, 46), shade(gd, 10), { 'fill-rule': 'evenodd' });
  const shaft = 'M236 206H514Q528 206 528 220V228Q528 242 514 242H498L488 252V272H468V256H452V280H430V256H414V242H236Z';
  s += path(shaft, shade(gd, -16), { transform: tr(5, 6) }) + path(shaft, gd) + rect(236, 206, 278, 10, shade(gd, 12)) + line(262, 226, 480, 226, shade(gd, -16), 4);
  /* the ring passes in front of the bow, below the hole */
  s += path('M92 286A64 64 0 0 0 208 286', 'none', { stroke: N(72), 'stroke-width': 9, 'stroke-linecap': 'round' });
  const tag = roundPoly([[100, 410], [130, 374], [190, 374], [220, 410], [220, 556], [100, 556]], 0.08);
  s += path(tag, shade(t, -18), { transform: tr(5, 6) }) + path(tag, t) + path(roundPoly([[110, 414], [134, 386], [186, 386], [210, 414], [210, 546], [110, 546]], 0.08), 'none', { stroke: WH, 'stroke-width': 3, 'stroke-dasharray': '7 7', opacity: 0.6 }) +
    circle(160, 398, 10, WH) + stroke('M160 398Q148 360 160 326', N(46), 4);
  return s;
}
add('house-key', 'House key with a tag', 'key house key home keys real estate property rent new home move in tag landlord', houseKey(), [60, 76, 533, 562]);

function saleSign() {
  const c = '#e63946';
  let s = ellipse(84, 594, 80, 12, N(10), { opacity: 0.14 }) +
    path(rrect(66, 40, 32, 556, 6), N(94)) + rect(84, 40, 14, 556, N(82)) +
    circle(82, 34, 20, N(90)) + circle(76, 28, 7, WH) +
    path(rrect(66, 66, 386, 28, 6), N(94)) + rect(66, 84, 386, 10, N(80)) + path(rrect(444, 62, 16, 36, 5), N(78));
  [170, 384].forEach(x => { s += ellipse(x, 106, 6, 12, 'none', { stroke: N(46), 'stroke-width': 4.5 }) + ellipse(x, 128, 6, 12, 'none', { stroke: N(46), 'stroke-width': 4.5 }); });
  s += path(rrect(122, 140, 324, 222, 16), shade(c, -24), { transform: tr(6, 7) }) + path(rrect(122, 140, 324, 222, 16), c) + path(rrect(122, 140, 324, 26, [16, 16, 0, 0]), shade(c, 8)) +
    path(rrect(142, 160, 284, 182, 8), 'none', { stroke: WH, 'stroke-width': 5 });
  return s;
}
add('sale-sign', 'Real estate sign board', 'for sale sign board real estate property to let rent house sale agent signpost', saleSign(), [4, 14, 460, 606]);

function apartment() {
  const P = cam(28, 14, 300, 560), c = '#d9734e', gl = '#9fd8f2';
  let s = box(P, -116, 116, 0, 420, -84, 84, shade(c, 14), c, shade(c, -18));
  s += box(P, -120, 120, 420, 436, -88, 88, shade(c, 20), shade(c, 4), shade(c, -14));
  s += box(P, -60, 10, 436, 476, -60, -10, shade(c, 10), shade(c, -4), shade(c, -22));
  const r = K.rng(3);
  for (let row = 0; row < 8; row++) {
    const y0 = 78 + row * 42, y1 = y0 + 28;
    for (let i = 0; i < 4; i++) {
      const x0 = -96 + i * 50, x1 = x0 + 34, lit = r() < 0.3;
      s += quad(P, [[x0, y0, 84], [x1, y0, 84], [x1, y1, 84], [x0, y1, 84]], lit ? shade(gl, 10) : gl, { stroke: null }) + quad(P, [[x0, y0, 84], [x1, y0, 84], [x1, y0 + 3, 84], [x0, y0 + 3, 84]], shade(c, -14), { stroke: null });
    }
    for (let i = 0; i < 3; i++) {
      const z1 = 66 - i * 52, z0 = z1 - 34;
      s += quad(P, [[116, y0, z1], [116, y0, z0], [116, y1, z0], [116, y1, z1]], shade(gl, -26), { stroke: null });
    }
  }
  s += quad(P, [[-32, 0, 84], [32, 0, 84], [32, 58, 84], [-32, 58, 84]], shade(gl, -34)) + quad(P, [[-1.5, 0, 84], [1.5, 0, 84], [1.5, 58, 84], [-1.5, 58, 84]], shade(c, -10));
  s += box(P, -46, 46, 60, 68, 84, 108, N(90), N(72), N(60));
  [-96, -46, 50, 100].forEach((x, i) => { if (i === 1 || i === 2) return; s += quad(P, [[x - 4, 10, 84], [x + 38, 10, 84], [x + 38, 52, 84], [x - 4, 52, 84]], gl); });
  return s;
}
add('apartment', 'Apartment building', 'apartment building flat tower real estate property city office residential housing society', apartment(), [152, 78, 448, 592]);

function blueprint() {
  const c = '#1f5fbf';
  let grid = '';
  for (let x = 66; x < 540; x += 26) grid += 'M' + x + ' 104V396';
  for (let y = 120; y < 396; y += 26) grid += 'M48 ' + y + 'H544';
  let s = path(rrect(48, 90, 496, 306, 6), N(10), { opacity: 0.14, transform: tr(6, 8) }) + rect(48, 90, 496, 306, c) +
    path(grid, 'none', { stroke: WH, 'stroke-width': 1.5, opacity: 0.14 });
  s += stroke('M98 150H300M340 150H494V350H98V150M300 150V250M98 250H180M220 250H300V350M300 280H420M460 280H494', WH, 6, { 'stroke-linecap': 'square', 'stroke-linejoin': 'miter' }) +
    stroke('M300 150Q338 152 340 190M180 250Q182 212 220 212M420 280Q422 318 460 318', WH, 2.5, { opacity: 0.75 }) +
    stroke('M120 150H180M400 350H470', shade(c, 40), 6, { 'stroke-linecap': 'butt' }) +
    stroke('M98 128H300', WH, 2, { opacity: 0.6, 'stroke-dasharray': '1 0' }) + stroke('M98 122V134M300 122V134', WH, 2, { opacity: 0.6 }) +
    stroke('M518 150V350', WH, 2, { opacity: 0.6 }) + stroke('M512 150H524M512 350H524', WH, 2, { opacity: 0.6 });
  s += '<defs><linearGradient id="rl" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + shade(c, 26) + '"/><stop offset="0.45" stop-color="' + shade(c, 8) + '"/><stop offset="1" stop-color="' + shade(c, -16) + '"/></linearGradient></defs>' +
    path(rrect(28, 46, 536, 62, 31), url('rl')) + path(rrect(48, 56, 480, 10, 5), WH, { opacity: 0.25 }) +
    ellipse(533, 77, 22, 31, shade(c, -6)) + ellipse(533, 77, 14, 21, shade(c, 18)) + ellipse(533, 77, 5, 8, shade(c, -22));
  return s;
}
add('blueprint', 'House plan blueprint', 'blueprint floor plan house plan architect construction builder design interior property drawing', blueprint(), [28, 46, 564, 404]);

/* ================================================================ beauty, wellness and health */

function scissorsComb() {
  const c = '#e0457b', k = N(26);
  let s = '';
  /* comb behind, on a diagonal */
  const ca = -32, C = (pts) => poly(turn(pts, 300, 300, ca));
  s += path(C([[-210, -46], [210, -46], [210, -10], [-210, -10]]), shade(k, -4)) + path(C([[-210, -46], [210, -46], [210, -36], [-210, -36]]), N(40));
  for (let i = 0; i < 26; i++) { const x = -204 + i * 16, l = i < 10 ? 52 : 36; s += path(C([[x, -12], [x + 9, -12], [x + 9, l - 12], [x + 4.5, l - 6], [x, l - 12]]), k); }
  /* open scissors */
  const P = [262, 338];
  const blade = (tip, side) => {
    const dx = tip[0] - P[0], dy = tip[1] - P[1], L = Math.hypot(dx, dy), ux = dx / L, uy = dy / L, nx = -uy * side, ny = ux * side;
    const m = (a, b) => pt(P[0] + ux * L * a + nx * b, P[1] + uy * L * a + ny * b);
    return ['M' + m(0, 18) + 'Q' + m(0.55, 17) + ' ' + pt(tip[0], tip[1]) + 'Q' + m(0.5, -2) + ' ' + m(0, -8) + 'Z', 'M' + m(0, 18) + 'Q' + m(0.55, 17) + ' ' + pt(tip[0], tip[1]) + 'Q' + m(0.5, 8) + ' ' + m(0, 6) + 'Z'];
  };
  const handle = (ring, side, rest) => {
    const dx = ring[0] - P[0], dy = ring[1] - P[1], L = Math.hypot(dx, dy), ux = dx / L, uy = dy / L, nx = -uy, ny = ux;
    let o = path(poly([[P[0] + nx * 9, P[1] + ny * 9], [ring[0] - ux * 40 + nx * 8, ring[1] - uy * 40 + ny * 8], [ring[0] - ux * 40 - nx * 8, ring[1] - uy * 40 - ny * 8], [P[0] - nx * 9, P[1] - ny * 9]]), N(70));
    o += circle(ring[0], ring[1], 40, 'none', { stroke: shade(c, -14), 'stroke-width': 18, transform: tr(3, 4) }) + circle(ring[0], ring[1], 40, 'none', { stroke: c, 'stroke-width': 18 }) +
      path('M' + pt(ring[0] - 36, ring[1] - 18) + 'A40 40 0 0 1 ' + pt(ring[0] - 8, ring[1] - 39), 'none', { stroke: shade(c, 22), 'stroke-width': 6, 'stroke-linecap': 'round' });
    
    return o;
  };
  const bA = blade([174, 40], 1), bB = blade([356, 44], -1);
  s += handle([168, 474], -1, true) + path(bB[0], N(72)) + path(bB[1], N(88));
  s += handle([358, 478], 1, false) + path(bA[0], N(78)) + path(bA[1], N(94));
  s += circle(P[0], P[1], 15, N(56)) + circle(P[0], P[1], 8, N(84));
  return s;
}
add('scissors-comb', 'Salon scissors and comb', 'scissors comb salon hair cut haircut barber hairdresser beauty parlour stylist grooming', scissorsComb(), [97, 40, 487, 531]);

function hairDryer() {
  const c = '#ff5c8a';
  let s = defs(lin('hb', [[0, shade(c, 14)], [0.5, c], [1, shade(c, -16)]], 0, 0, 0, 1) + radial('hr', [[0, shade(c, 16)], [0.7, c], [1, shade(c, -18)]], 0.38, 0.32, 0.75));
  s += stroke('M196 470C200 530 120 548 96 506C76 470 110 446 128 474', N(34), 8);
  const hdl = roundPoly([[160, 250], [262, 250], [234, 486], [152, 486]], 0.12);
  s += path(hdl, shade(c, -10)) + path(roundPoly([[160, 250], [216, 250], [190, 486], [152, 486]], 0.12), c) +
    path(rrect(184, 318, 36, 22, 8), WH) + path(rrect(180, 356, 34, 52, 10), N(26)) + path(rrect(186, 362, 22, 22, 7), N(88));
  s += path('M210 112H420Q440 112 440 132V256Q440 276 420 276H210Z', url('hb'));
  s += path('M440 138L512 156Q520 158 520 166V222Q520 230 512 232L440 250Z', N(28)) + path('M440 138L512 156Q520 158 520 166V180L440 166Z', N(44));
  s += circle(200, 194, 118, url('hr'));
  s += circle(200, 194, 84, shade(c, -12)) + circle(200, 194, 84, 'none', { stroke: shade(c, 10), 'stroke-width': 4 });
  for (let i = 0; i < 4; i++) s += circle(200, 194, 66 - i * 17, 'none', { stroke: shade(c, -26), 'stroke-width': 6 });
  s += circle(200, 194, 10, shade(c, -26)) + path('M110 160A96 96 0 0 1 166 96', 'none', { stroke: WH, 'stroke-width': 9, 'stroke-linecap': 'round', opacity: 0.45 });
  s += rect(300, 124, 120, 10, WH, { opacity: 0.25 });
  [[154, 0], [194, 1], [234, 2]].forEach(([y]) => { s += stroke(K.wave(538, 600, y, 6, 30), N(78), 6); });
  return s;
}
add('hair-dryer', 'Hair dryer', 'hair dryer blow dryer salon beauty parlour hair styling blowout spa grooming', hairDryer(), [81, 75, 603, 533]);

function lipstickCompact() {
  const r = '#d6224f', gd = '#e8b04a';
  let s = defs(cylG('lg', gd, 16, -22) + cylG('lr', r, 14, -20) + lin('mr', [[0, '#f4f7fb'], [1, '#cfd8e3']], 0, 0, 1, 1));
  /* compact: mirror lid standing up, powder base in front */
  s += circle(214, 196, 150, shade(gd, -14)) + circle(208, 190, 150, gd) + circle(208, 190, 126, shade(gd, -16)) + circle(208, 190, 120, url('mr'));
  s += path('M118 212L222 92L254 104L150 238Z', WH, { opacity: 0.7 }) + path('M160 262L262 146L276 156L176 278Z', WH, { opacity: 0.5 });
  s += path(rrect(176, 330, 64, 20, 6), shade(gd, -26));
  s += ellipse(208, 404, 168, 62, shade(gd, -22)) + path('M40 384V404A168 62 0 0 0 376 404V384Z', shade(gd, -14)) + ellipse(208, 384, 168, 62, gd) +
    ellipse(208, 384, 136, 46, shade(gd, -12)) + ellipse(208, 388, 126, 40, shade(r, 36)) + ellipse(180, 376, 60, 16, shade(r, 44));
  /* lipstick */
  s += path('M442 210L442 120Q442 100 458 92L504 66Q516 60 516 74V210Z', url('lr')) + path('M442 120Q442 100 458 92L504 66Q516 60 516 74V82L454 116Q448 120 448 130V210H442Z', shade(r, 16), { opacity: 0.6 });
  s += path(rrect(432, 204, 94, 78, 6), url('lg')) + path(rrect(420, 276, 118, 214, 14), url('lg')) + rect(420, 296, 118, 6, shade(gd, -24)) + rect(432, 204, 94, 6, shade(gd, 20));
  return s;
}
add('lipstick-compact', 'Lipstick and compact mirror', 'lipstick makeup compact mirror cosmetics beauty parlour salon bridal makeup artist glamour', lipstickCompact(), [40, 40, 538, 490]);

function spaStones() {
  const gr = '#3aa45c';
  let s = defs(radial('st', [[0, N(80)], [0.6, N(62)], [1, N(44)]], 0.38, 0.3, 0.8));
  const leaf = (x, y, l, w, a, col) => {
    const pts = turn([[0, 0], [l * 0.35, -w], [l, 0], [l * 0.35, w]], x, y, a);
    const mid = turn([[0, 0], [l, 0]], x, y, a);
    return path('M' + pt(...pts[0]) + 'Q' + pt(...pts[1]) + ' ' + pt(...pts[2]) + 'Q' + pt(...pts[3]) + ' ' + pt(...pts[0]) + 'Z', col) +
      path('M' + pt(...pts[0]) + 'Q' + pt(...pts[1]) + ' ' + pt(...pts[2]) + 'Z', shade(col, 10)) + stroke('M' + pt(...mid[0]) + 'L' + pt(...mid[1]), shade(col, -16), 3);
  };
  s += stroke('M330 330Q380 230 460 150', shade(gr, -18), 7) + leaf(392, 250, 140, 34, -60, gr) + leaf(420, 200, 130, 30, -12, shade(gr, -8)) + leaf(456, 154, 96, 24, -50, shade(gr, 6));
  s += ellipse(270, 450, 220, 22, N(10), { opacity: 0.12 });
  [[260, 392, 196, 62], [248, 296, 150, 52], [268, 210, 112, 44], [256, 140, 72, 34]].forEach(([x, y, rx, ry]) => {
    s += ellipse(x, y, rx, ry, url('st')) + path('M' + pt(x - rx * 0.62, y - ry * 0.42) + 'Q' + pt(x - rx * 0.1, y - ry * 0.95) + ' ' + pt(x + rx * 0.4, y - ry * 0.62), 'none', { stroke: WH, 'stroke-width': 6, 'stroke-linecap': 'round', opacity: 0.35 });
  });
  s += leaf(150, 330, 130, 30, -150, shade(gr, -4)) + leaf(176, 348, 110, 26, 168, gr);
  return s;
}
add('spa-stones', 'Spa stones with leaves', 'spa stones zen massage wellness relax balance therapy ayurveda salon beauty calm', spaStones(), [36, 79, 549, 472]);

/* the screen ellipse of a circle of radius r on the plane x = const (axis along x), and its two silhouette tangent points */
function discX(P, x, r) {
  const c = P(x, 0, 0), a = P(x, 0, r), b = P(x, r, 0), A = [a[0] - c[0], a[1] - c[1]], B = [b[0] - c[0], b[1] - c[1]];
  const sxx = A[0] * A[0] + B[0] * B[0], syy = A[1] * A[1] + B[1] * B[1], sxy = A[0] * A[1] + B[0] * B[1];
  const phi = 0.5 * Math.atan2(2 * sxy, sxx - syy), m = (sxx + syy) / 2, q = Math.sqrt(((sxx - syy) / 2) ** 2 + sxy * sxy);
  const rx = Math.sqrt(m + q), ry = Math.sqrt(Math.max(0, m - q)), e1 = [c[0] + rx * Math.cos(phi), c[1] + rx * Math.sin(phi)], e2 = [c[0] - rx * Math.cos(phi), c[1] - rx * Math.sin(phi)];
  const d = 'M' + pt(...e1) + 'A' + f(rx) + ' ' + f(ry) + ' ' + f(phi * 180 / Math.PI) + ' 1 1 ' + pt(...e2) + 'A' + f(rx) + ' ' + f(ry) + ' ' + f(phi * 180 / Math.PI) + ' 1 1 ' + pt(...e1) + 'Z';
  const o = P(0, 0, 0), u1 = P(1, 0, 0), u = [u1[0] - o[0], u1[1] - o[1]];
  const th = Math.atan2(B[0] * u[1] - B[1] * u[0], A[0] * u[1] - A[1] * u[0]);
  const at = (k) => [c[0] + A[0] * Math.cos(k) + B[0] * Math.sin(k), c[1] + A[1] * Math.cos(k) + B[1] * Math.sin(k)];
  return { d, t1: at(th), t2: at(th + Math.PI) };
}
function rodCyl(P, x0, x1, r, side, face) {
  /* a cylinder lying along x: hull band and the visible right end face */
  const e0 = discX(P, x0, r), e1 = discX(P, x1, r);
  return path(e0.d, side) + path(poly([e0.t1, e1.t1, e1.t2, e0.t2]), side, { stroke: side.startsWith('url') ? null : side, 'stroke-width': 0.8 }) + path(e1.d, face);
}
function dumbbell() {
  const P = cam(26, 12, 300, 200), c = '#e63946';
  let s = defs('<linearGradient id="db" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + shade(c, 14) + '"/><stop offset="0.5" stop-color="' + c + '"/><stop offset="1" stop-color="' + shade(c, -22) + '"/></linearGradient>' +
    '<linearGradient id="dm" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + N(92) + '"/><stop offset="0.5" stop-color="' + N(72) + '"/><stop offset="1" stop-color="' + N(48) + '"/></linearGradient>');
  const parts = [[-214, -204, 30, 'dm'], [-204, -176, 74, 'db'], [-176, -132, 96, 'db'], [-132, -120, 28, 'dm'], [-120, 120, 13, 'dm'], [120, 132, 28, 'dm'], [132, 176, 96, 'db'], [176, 204, 74, 'db'], [204, 214, 30, 'dm']];
  parts.forEach(([x0, x1, r, gid]) => { s += rodCyl(P, x0, x1, r, url(gid), gid === 'db' ? shade(c, -8) : N(64)); });
  s += path(discX(P, 176, 70).d, 'none', { stroke: shade(c, -18), 'stroke-width': 3 });
  for (let x = -100; x <= 100; x += 9) s += stroke(poly([P(x, 12, 4), P(x + 4, -12, 4)], false), N(52), 2);
  return s;
}
add('dumbbell', 'Dumbbell', 'dumbbell weights gym fitness workout exercise strength training bodybuilding sport health', dumbbell(), [84, 88, 516, 312]);

function kettlebell() {
  const c = '#169c9c';
  let s = defs(radial('kb', [[0, shade(c, 18)], [0.55, c], [1, shade(c, -22)]], 0.36, 0.3, 0.8) + lin('kh', [[0, shade(c, 10)], [1, shade(c, -18)]]));
  s += path('M118 270C96 120 136 50 220 50C304 50 344 120 322 270L270 260C282 160 268 112 220 112C172 112 158 160 170 260Z', url('kh'));
  s += path('M140 150C150 96 180 72 214 66', 'none', { stroke: WH, 'stroke-width': 8, 'stroke-linecap': 'round', opacity: 0.35 });
  s += ellipse(220, 498, 120, 16, N(10), { opacity: 0.14 });
  s += path('M128 480C70 440 48 386 48 330A172 172 0 0 1 392 330C392 386 370 440 312 480Z', url('kb'));
  s += path('M128 480H312Q300 494 280 494H160Q140 494 128 480Z', shade(c, -26));
  s += circle(220, 346, 62, shade(c, -8)) + circle(220, 346, 54, shade(c, 6));
  s += path('M90 300A140 140 0 0 1 170 196', 'none', { stroke: WH, 'stroke-width': 12, 'stroke-linecap': 'round', opacity: 0.3 });
  return s;
}
add('kettlebell', 'Kettlebell', 'kettlebell weight gym fitness workout exercise strength training crossfit sport', kettlebell(), [48, 50, 392, 514]);

function yogaMat() {
  const P = cam(24, 16, 300, 200), c = '#8e5cd9', r = 74, x0 = -200, x1 = 200;
  let s = '<defs><linearGradient id="ym" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + shade(c, 16) + '"/><stop offset="0.5" stop-color="' + c + '"/><stop offset="1" stop-color="' + shade(c, -20) + '"/></linearGradient></defs>';
  s += ellipse(P(0, -r, 0)[0] + 10, P(0, -r, 0)[1] + 4, 250, 22, N(10), { opacity: 0.12 });
  s += rodCyl(P, x0, x1, r, url('ym'), shade(c, -2));
  /* spiral on the end */
  const sp = []; for (let t = 0; t <= 8 * Math.PI; t += Math.PI / 8) { const rr = 6 + (r - 10) * t / (8 * Math.PI); sp.push(P(x1 + 0.5, rr * Math.sin(t), rr * Math.cos(t))); }
  s += path(smooth(sp, false), 'none', { stroke: shade(c, -24), 'stroke-width': 4, 'stroke-linecap': 'round' });
  /* straps */
  [-120, 96].forEach(x => {
    const band = []; for (let i = 0; i <= 12; i++) { const a = -Math.PI / 2 + i * Math.PI / 12; band.push(P(x, (r + 3) * Math.sin(a), (r + 3) * Math.cos(a))); }
    const band2 = band.map((q, i) => { const a = -Math.PI / 2 + i * Math.PI / 12; return P(x + 26, (r + 3) * Math.sin(a), (r + 3) * Math.cos(a)); }).reverse();
    s += path(smooth(band, false) + 'L' + pt(...band2[0]) + smooth(band2, false).replace(/^M[^C]+/, '') + 'Z', N(26));
  });
  return s;
}
add('yoga-mat', 'Rolled yoga mat', 'yoga mat rolled fitness meditation wellness exercise pilates studio class health', yogaMat(), [60, 104, 560, 297]);

function firstAid() {
  const P = cam(26, 22, 300, 440), c = '#e63946';
  let s = box(P, -170, 170, 0, 210, -76, 76, shade(c, 14), c, shade(c, -18));
  s += quad(P, [[-170, 168, 76], [170, 168, 76], [170, 176, 76], [-170, 176, 76]], shade(c, -14)) + quad(P, [[170, 168, 76], [170, 168, -76], [170, 176, -76], [170, 176, 76]], shade(c, -28));
  s += quad(P, [[-26, 34, 76], [26, 34, 76], [26, 150, 76], [-26, 150, 76]], WH) + quad(P, [[-70, 66, 76], [70, 66, 76], [70, 118, 76], [-70, 118, 76]], WH);
  [-120, 120].forEach(x => { s += quad(P, [[x - 14, 152, 76], [x + 14, 152, 76], [x + 14, 186, 76], [x - 14, 186, 76]], N(80)) + quad(P, [[x - 8, 160, 76], [x + 8, 160, 76], [x + 8, 166, 76], [x - 8, 166, 76]], N(56)); });
  /* handle */
  const h = (x, y) => P(x, y, 0);
  s += box(P, -86, -62, 210, 222, -14, 14, N(62), N(44), N(36)) + box(P, 62, 86, 210, 222, -14, 14, N(62), N(44), N(36));
  s += stroke('M' + pt(...h(-74, 222)) + 'C' + pt(...h(-74, 290)) + ' ' + pt(...h(74, 290)) + ' ' + pt(...h(74, 222)), N(28), 18) +
    stroke('M' + pt(...h(-70, 236)) + 'C' + pt(...h(-66, 278)) + ' ' + pt(...h(0, 286)) + ' ' + pt(...h(30, 280)), N(48), 5);
  return s;
}
add('first-aid-kit', 'First aid kit', 'first aid kit medical emergency health safety clinic box medicine help care', firstAid(), [113, 176, 487, 494]);

function tooth() {
  const c = '#4aa8e6';
  const shape = 'M220 72C190 52 140 40 100 62C48 92 46 166 58 224C70 282 88 320 92 382C96 444 108 484 138 490C168 494 176 444 184 402C190 370 202 352 220 352C238 352 250 370 256 402C264 444 272 494 302 490C332 484 344 444 348 382C352 320 370 282 382 224C394 166 392 92 340 62C300 40 250 52 220 72Z';
  let s = defs(lin('th', [[0, shade(c, 40)], [0.5, shade(c, 34)], [1, shade(c, 18)]], 0, 0, 1, 0.6) + clip('tc', shape));
  s += path(shape, shade(c, 6), { transform: tr(6, 8) }) + path(shape, url('th'));
  s += g(path(shape, 'none', { stroke: shade(c, 24), 'stroke-width': 26, transform: tr(-14, -6) }) + path(shape, 'none', { stroke: '#ffffff', 'stroke-width': 18, transform: tr(12, 10) }), { 'clip-path': url('tc') });
  s += path('M98 118Q114 82 160 78', 'none', { stroke: WH, 'stroke-width': 14, 'stroke-linecap': 'round', opacity: 0.85 });
  s += path(softStar(380, 62, 4, 40, 9, -90, 0.1), c) + path(softStar(424, 132, 4, 21, 5, -90, 0.1), shade(c, 12));
  return s;
}
add('tooth', 'Shiny tooth', 'tooth dentist dental clinic teeth smile oral care hygiene orthodontist clean white', tooth(), [38, 23, 444, 500]);

function medicine() {
  const am = '#e07b1a', t = '#169c9c';
  let s = defs(cylG('mb', am, 12, -14));
  s += path(rrect(66, 166, 228, 320, 26), url('mb')) + path(rrect(84, 176, 18, 296, 9), WH, { opacity: 0.25 });
  s += path(rrect(66, 248, 228, 160, 4), WH) + path(rrect(66, 248, 228, 160, 4), 'none', { stroke: N(88), 'stroke-width': 2 }) +
    path(rrect(160, 270, 40, 100, 6), t) + path(rrect(130, 300, 100, 40, 6), t) + path(rrect(110, 382, 140, 10, 5), N(84));
  s += path(rrect(52, 92, 256, 86, 18), N(80)) + path(rrect(52, 92, 256, 50, [18, 18, 0, 0]), N(94));
  for (let x = 74; x < 300; x += 22) s += rect(x, 120, 8, 52, N(84), { opacity: 0.8 });
  s += path(rrect(52, 92, 256, 14, [18, 18, 0, 0]), WH);
  /* capsules and tablets */
  const cap = (x, y, a) => g(path(rrect(-70, -26, 140, 52, 26), shade(t, -16), { transform: tr(3, 5) }) + path(rrect(-70, -26, 70, 52, [26, 0, 0, 26]), t) + path(rrect(0, -26, 70, 52, [0, 26, 26, 0]), N(94)) +
    path(rrect(-54, -16, 44, 10, 5), WH, { opacity: 0.4 }), { transform: tr(x, y) + ' ' + rot(a) });
  s += cap(420, 440, -24) + cap(460, 330, 30);
  s += ellipse(352, 486, 44, 18, N(70)) + ellipse(352, 478, 44, 18, N(96)) + line(326, 478, 378, 478, N(80), 4);
  return s;
}
add('medicine', 'Medicine bottle and pills', 'medicine pills capsules tablets pharmacy chemist medical store prescription health clinic drug', medicine(), [52, 92, 536, 504]);

function heartPulse() {
  const c = '#e63946';
  const heart = 'M260 132C230 70 150 48 98 88C36 136 44 230 108 300C160 356 222 396 260 432C298 396 360 356 412 300C476 230 484 136 422 88C370 48 290 70 260 132Z';
  const ecg = 'M24 262H172L196 214L226 330L260 140L292 300L312 262H496';
  let s = defs(radial('hp', [[0, shade(c, 18)], [0.6, c], [1, shade(c, -16)]], 0.34, 0.28, 0.85) + clip('hc', heart));
  s += path(heart, shade(c, -24), { transform: tr(6, 9) }) + path(heart, url('hp'));
  s += path('M92 150Q104 104 150 96', 'none', { stroke: WH, 'stroke-width': 14, 'stroke-linecap': 'round', opacity: 0.4 });
  s += stroke(ecg, shade(c, -20), 12) + g(stroke(ecg, WH, 12), { 'clip-path': url('hc') });
  return s;
}
add('heart-pulse', 'Heart with pulse line', 'heart pulse heartbeat ecg health cardiology hospital clinic care life medical fitness', heartPulse(), [18, 67, 502, 441]);

/* ================================================================ trades and creative */

function wrenchScrewdriver() {
  const c = '#f77f00', cx = 270, cy = 270;
  const T = (pts, a) => turn(pts, cx, cy, a);
  const P2 = (p) => pt(p[0], p[1]);
  let s = '';
  /* combination wrench, open end to the top right */
  const wa = -45, jaw = [[200, 22], [244.6, 22], [244.6, -22], [200, -22]].map(p => [p[0], p[1]]);
  const jt = T([[196, 22], [240.4, 22], [240.4, -22], [196, -22]], wa);
  const head = (dx, dy, col) => {
    const q = jt.map(p => [p[0] + dx, p[1] + dy]);
    return path('M' + P2(q[0]) + 'L' + P2(q[1]) + 'A50 50 0 1 1 ' + P2(q[2]) + 'L' + P2(q[3]) + 'Q' + P2(T([[184, 0]], wa)[0].map((v, i) => v + (i ? dy : dx))) + ' ' + P2(q[0]) + 'Z', col);
  };
  const handle = (dx, dy, col) => path(roundPoly(T([[-170, -17], [150, -13], [150, 13], [-170, 17]], wa).map(p => [p[0] + dx, p[1] + dy]), 0.2), col);
  const ring = (dx, dy, col) => { const o = T([[-196, 0]], wa)[0]; return path(circ(o[0] + dx, o[1] + dy, 46) + K.ngon(o[0] + dx, o[1] + dy, 6, 24, wa) , col, { 'fill-rule': 'evenodd' }); };
  s += handle(5, 7, N(46)) + head(5, 7, N(46)) + ring(5, 7, N(46));
  s += handle(0, 0, N(74)) + head(0, 0, N(74)) + ring(0, 0, N(74));
  s += stroke(poly(T([[-150, -8], [130, -6]], wa), false), N(90), 6) + path(roundPoly(T([[-120, -6], [110, -4], [110, 6], [-120, 8]], wa), 0.3), N(64));
  { const o = T([[-196, 0]], wa)[0]; s += path('M' + pt(o[0] - 36, o[1] + 12) + 'A38 38 0 0 1 ' + pt(o[0] - 8, o[1] - 36), 'none', { stroke: N(90), 'stroke-width': 5, 'stroke-linecap': 'round' }); }
  /* screwdriver, tip to the top left */
  const sa = 225;
  s += stroke(poly(T([[0, 0], [176, 0]], sa), false), N(46), 18, { transform: tr(4, 6) }) + stroke(poly(T([[0, 0], [176, 0]], sa), false), N(76), 16) +
    stroke(poly(T([[10, -3], [170, -3]], sa), false), N(92), 4) + path(poly(T([[170, -8], [200, -4], [200, 4], [170, 8]], sa)), N(66));
  s += path(roundPoly(T([[-10, -20], [10, -20], [10, 20], [-10, 20]], sa), 0.3), N(70));
  const hd = roundPoly(T([[-200, -34], [-24, -30], [-12, -22], [-12, 22], [-24, 30], [-200, 34]], sa), 0.22);
  s += path(hd, shade(c, -24), { transform: tr(5, 7) }) + path(hd, c);
  [-16, 0, 16].forEach(y => { s += stroke(poly(T([[-180, y], [-44, y * 0.9]], sa), false), shade(c, -14), 7); });
  s += stroke(poly(T([[-184, -24], [-40, -22]], sa), false), shade(c, 22), 5, { opacity: 0.8 });
  return s;
}
add('wrench-screwdriver', 'Crossed wrench and screwdriver', 'tools wrench spanner screwdriver repair service fix maintenance plumber mechanic handyman workshop', wrenchScrewdriver(), [85, 82, 463, 462]);

function toolbox() {
  const P = cam(26, 20, 300, 420), c = '#e63946';
  let s = box(P, -180, 180, 0, 150, -80, 80, shade(c, 14), c, shade(c, -18));
  s += quad(P, [[-180, 150, 80], [180, 150, 80], [180, 196, 52], [-180, 196, 52]], shade(c, 6)) +
    quad(P, [[180, 150, 80], [180, 150, -80], [180, 196, -52], [180, 196, 52]], shade(c, -22)) +
    quad(P, [[-180, 196, -52], [180, 196, -52], [180, 196, 52], [-180, 196, 52]], shade(c, 16));
  s += quad(P, [[-180, 142, 80], [180, 142, 80], [180, 150, 80], [-180, 150, 80]], shade(c, -26)) + quad(P, [[180, 142, 80], [180, 142, -80], [180, 150, -80], [180, 150, 80]], shade(c, -34));
  [-120, 120].forEach(x => { s += quad(P, [[x - 18, 112, 80], [x + 18, 112, 80], [x + 18, 160, 80], [x - 18, 160, 80]], N(78)) + quad(P, [[x - 10, 120, 80], [x + 10, 120, 80], [x + 10, 128, 80], [x - 10, 128, 80]], N(50)); });
  s += quad(P, [[-60, 40, 80], [60, 40, 80], [60, 86, 80], [-60, 86, 80]], shade(c, -8));
  s += box(P, -110, -90, 196, 212, -10, 10, N(60), N(44), N(36)) + box(P, 90, 110, 196, 212, -10, 10, N(60), N(44), N(36));
  const H = (x, y) => P(x, y, 0);
  s += stroke('M' + pt(...H(-100, 210)) + 'L' + pt(...H(-100, 252)) + 'Q' + pt(...H(-100, 266)) + ' ' + pt(...H(-84, 266)) + 'L' + pt(...H(84, 266)) + 'Q' + pt(...H(100, 266)) + ' ' + pt(...H(100, 252)) + 'L' + pt(...H(100, 210)), N(30), 16) +
    stroke('M' + pt(...H(-60, 270)) + 'L' + pt(...H(60, 270)), N(52), 4);
  return s;
}
add('toolbox', 'Toolbox', 'toolbox tool box repair service maintenance handyman workshop mechanic construction diy kit', toolbox(), [96, 140, 504, 480]);

function camera() {
  const c = '#e63946';
  let s = path('M212 108L232 70Q238 60 250 60H350Q362 60 368 70L388 108Z', N(34)) + path('M232 70Q238 60 250 60H350Q362 60 368 70L372 78H228Z', N(48)) +
    path(rrect(270, 44, 60, 18, 5), N(40));
  s += path(rrect(440, 84, 84, 26, 8), N(30)) + path(rrect(440, 84, 84, 10, [8, 8, 0, 0]), N(44)) +
    path(rrect(64, 88, 70, 24, 10), shade(c, -14)) + path(rrect(64, 86, 70, 14, 7), c);
  s += path(rrect(28, 104, 544, 300, 40), N(32)) + path(rrect(28, 104, 544, 26, [40, 40, 0, 0]), N(44));
  s += path(rrect(28, 104, 120, 300, [40, 0, 0, 40]), N(24)) + path(rrect(40, 140, 22, 230, 11), N(34));
  s += path(rrect(470, 140, 70, 40, 10), N(30)) + circle(505, 160, 12, N(44));
  /* lens */
  s += defs(radial('lz', [[0, '#5b6fd8'], [0.55, '#2a2f7a'], [1, '#10122e']], 0.42, 0.38, 0.7));
  s += circle(336, 262, 152, N(16)) + circle(330, 256, 152, N(40)) + circle(330, 256, 134, N(22));
  for (let i = 0; i < 36; i++) { const a = polar(330, 256, 134, i * 10), b = polar(330, 256, 146, i * 10); s += line(a[0], a[1], b[0], b[1], N(22), 3); }
  s += circle(330, 256, 112, N(36)) + circle(330, 256, 100, N(14)) + circle(330, 256, 84, url('lz')) +
    circle(330, 256, 52, '#151838') + circle(330, 256, 52, 'none', { stroke: '#3a46a8', 'stroke-width': 3 }) +
    path('M282 216A64 64 0 0 1 338 190', 'none', { stroke: WH, 'stroke-width': 10, 'stroke-linecap': 'round', opacity: 0.55 }) + circle(300, 226, 9, WH, { opacity: 0.8 }) + circle(364, 296, 6, WH, { opacity: 0.35 });
  s += path('M218 136A136 136 0 0 1 300 120', 'none', { stroke: N(60), 'stroke-width': 6, 'stroke-linecap': 'round' });
  return s;
}
add('camera', 'DSLR camera', 'camera dslr photography photographer photo studio shoot wedding portrait lens picture', camera(), [28, 44, 572, 414]);

function clapperboard() {
  const k = N(28);
  const clipX = (pts, a, b) => { [[a, 1], [b, -1]].forEach(([e, sg]) => { const o = []; pts.forEach((p, i) => { const q = pts[(i + 1) % pts.length], pin = (p[0] - e) * sg >= 0, qin = (q[0] - e) * sg >= 0; if (pin) o.push(p); if (pin !== qin) o.push([e, p[1] + (q[1] - p[1]) * (e - p[0]) / (q[0] - p[0])]); }); pts = o; }); return pts; };
  const stripes = (x, y, w, h) => { let o = ''; for (let i = -1; i < 8; i++) { const q = clipX([[x + i * 64, y + h], [x + i * 64 + 32, y + h], [x + i * 64 + 62, y], [x + i * 64 + 30, y]], x, x + w); if (q.length > 2) o += path(poly(q), WH); } return o; };
  let s = defs(clip('cb1', rrect(40, 176, 480, 58, 8)) + clip('cb2', rrect(40, 104, 480, 58, 8)));
  s += path(rrect(46, 230, 480, 286, 18), N(10), { opacity: 0.16 }) + path(rrect(40, 224, 480, 286, 18), k) + path(rrect(40, 224, 480, 18, [18, 18, 0, 0]), N(40));
  s += stroke('M72 330H488M72 420H488M280 330V510', N(42), 4);
  s += path(rrect(40, 176, 480, 58, 8), k) + g(stripes(40, 176, 480, 58), { 'clip-path': url('cb1') });
  s += g(path(rrect(40, 104, 480, 58, 8), N(12), { transform: tr(4, 6) }) + path(rrect(40, 104, 480, 58, 8), k) + g(stripes(40, 104, 480, 58), { 'clip-path': url('cb2') }), { transform: rot(-16, 52, 166) });
  s += circle(58, 172, 16, N(70)) + circle(58, 172, 7, N(40));
  return s;
}
add('clapperboard', 'Film clapperboard', 'clapperboard film movie video production shoot cinema director action youtube studio', clapperboard(), [23, -24, 526, 517]);

module.exports = { pack: { id: 'gfx-business', title: 'Business & services', group: 'objects', tags: 'business office service work professional' }, items };
