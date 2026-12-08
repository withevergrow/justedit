/* JustEdit word art: Rebus puzzle. Two modes in one style.
     Pictures: words and sounds of a phrase are swapped for our own pictograms, letters and digits (I love you: eye, heart, U).
     Position: the classic word-placement puzzles (STAND over I: "I understand"), built from a layout and one or two words.
   Everything here is our own: the pictograms are drawn below as vector paths on a 100 x 100 box, in one flat style
   (a few flat colours and an outline in the letter colour). Nothing is fetched except the chosen font. Contract: docs/WORDART.md. */
(function () {
  'use strict';
  var W = window.LE && window.LE.wordart;
  if (!W) return;
  var doc = document, F = 100, TAU = Math.PI * 2;

  /* ============================== Pictograms ============================== */
  var COL = {
    R: '#EF4444', O: '#FB923C', Y: '#FACC15', G: '#4ADE80', D: '#16A34A', I: '#BEF264', B: '#60A5FA', N: '#2563EB', A: '#BFDBFE',
    P: '#A78BFA', K: '#F9A8D4', S: '#FFD08A', M: '#B45309', L: '#E0A458', E: '#CBD5E1', F: '#64748B', W: '#FFFFFF', Q: '#FFF3D6'
  };
  function RR(x, y, w, h, r) {
    r = Math.min(r || 0, w / 2, h / 2);
    if (!r) return 'M' + x + ' ' + y + 'h' + w + 'v' + h + 'h' + (-w) + 'Z';
    var a = 'a' + r + ' ' + r + ' 0 0 1 ';
    return 'M' + (x + r) + ' ' + y + 'h' + (w - 2 * r) + a + r + ' ' + r + 'v' + (h - 2 * r) + a + (-r) + ' ' + r + 'h' + (2 * r - w) + a + (-r) + ' ' + (-r) + 'v' + (2 * r - h) + a + r + ' ' + (-r) + 'Z';
  }
  function CI(cx, cy, r) { return 'M' + (cx - r) + ' ' + cy + 'a' + r + ' ' + r + ' 0 1 0 ' + (2 * r) + ' 0a' + r + ' ' + r + ' 0 1 0 ' + (-2 * r) + ' 0Z'; }

  /* The pen every pictogram draws with. o: { ink, look: 'colour' | 'mono' | 'line', accent, hollow } */
  function Pen(x, o) { this.x = x; this.o = o; this.w = 4.2; }
  var PP = Pen.prototype;
  PP.col = function (k) {
    if (!k) return null;
    var c = COL[k] || k, o = this.o;
    if (o.look === 'line') return o.hollow;
    if (o.look === 'mono') { var l = W.lum(c); return l > 0.7 ? W.lighten(o.accent, 0.84) : l > 0.3 ? W.lighten(o.accent, 0.45) : o.accent; }
    return c;
  };
  PP.paint = function (path, fill, lw, rule) {
    var x = this.x, c = this.col(fill);
    if (c) { x.fillStyle = c; if (rule) x.fill(path, rule); else x.fill(path); }
    if (lw !== 0) { x.lineWidth = lw || this.w; x.strokeStyle = this.o.ink; x.stroke(path); }
  };
  PP.p = function (fill, d, lw, rule) { this.paint(new Path2D(d), fill, lw, rule); };
  PP.c = function (fill, cx, cy, r, lw) { this.p(fill, CI(cx, cy, r), lw); };
  PP.e = function (fill, cx, cy, rx, ry, rot, lw) { var p = new Path2D(); p.ellipse(cx, cy, rx, ry, (rot || 0) * Math.PI / 180, 0, TAU); this.paint(p, fill, lw); };
  PP.r = function (fill, x, y, w, h, rad, lw) { this.p(fill, RR(x, y, w, h, rad), lw); };
  PP.l = function (d, lw) { var x = this.x; x.lineWidth = lw || this.w; x.strokeStyle = this.o.ink; x.stroke(new Path2D(d)); };
  /* a coloured stroke with no outline; `keep` draws it in the letter colour when the pictures are outlines only */
  PP.s = function (col, d, lw, keep) { var x = this.x; x.lineWidth = lw || this.w; x.strokeStyle = keep && this.o.look === 'line' ? this.o.ink : this.col(col); x.stroke(new Path2D(d)); };
  PP.dot = function (cx, cy, r, ry) { var x = this.x, p = new Path2D(); p.ellipse(cx, cy, r, ry || r, 0, 0, TAU); x.fillStyle = this.o.ink; x.fill(p); };
  PP.k = function (d) { var x = this.x; x.fillStyle = this.o.ink; x.fill(new Path2D(d)); };
  PP.tube = function (fill, d, w) { var x = this.x, p = new Path2D(d); x.lineWidth = w + this.w * 1.7; x.strokeStyle = this.o.ink; x.stroke(p); x.lineWidth = w; x.strokeStyle = this.col(fill); x.stroke(p); };
  /* several shapes as one: the outline runs round the whole group */
  PP.u = function (fill, list) {
    var x = this.x, ps = list.map(function (d) { return new Path2D(d); });
    x.lineWidth = this.w * 2; x.strokeStyle = this.o.ink; ps.forEach(function (p) { x.stroke(p); });
    x.fillStyle = this.col(fill); ps.forEach(function (p) { x.fill(p); });
  };
  PP.t = function (cx, cy, deg, fn) { var x = this.x; x.save(); x.translate(cx, cy); x.rotate(deg * Math.PI / 180); x.translate(-cx, -cy); fn(); x.restore(); };
  PP.at = function (dx, dy, fn) { var x = this.x; x.save(); x.translate(dx, dy); fn(); x.restore(); };
  PP.clip = function (d, fn) { var x = this.x; x.save(); x.clip(new Path2D(d)); fn(); x.restore(); };

  var WAVES = 'M4 94 Q14 86 24 94 Q34 86 44 94 Q54 86 64 94 Q74 86 84 94 Q90 89 96 94';
  var PIC = {
    eye: function (g) {
      g.l('M30 27 L25 16 M50 21 L50 9 M70 27 L75 16');
      g.p('W', 'M5 53 Q50 11 95 53 Q50 95 5 53Z');
      g.c('B', 50, 53, 18);
      g.dot(50, 53, 8.5);
      g.c('W', 56, 47, 3.6, 0);
    },
    heart: function (g) {
      g.p('R', 'M50 90 C22 68 6 50 6 32 C6 18 17 8 30 8 C39 8 46 13 50 21 C54 13 61 8 70 8 C83 8 94 18 94 32 C94 50 78 68 50 90Z');
      g.s('W', 'M19 33 Q20 21 31 19', 5);
    },
    bee: function (g) {
      g.e('A', 40, 28, 13, 19, -25);
      g.e('A', 60, 26, 13, 19, 15);
      g.p('F', 'M18 52 L4 60 L18 68Z');
      g.e('Y', 50, 60, 34, 24);
      g.l('M35 43 Q29 60 35 77', 8);
      g.l('M52 41 Q46 60 52 79', 8);
      g.dot(70, 55, 3.6);
      g.l('M65 66 Q70 71 76 66', 3);
      g.l('M66 39 Q66 28 74 24 M75 42 Q78 32 86 31', 3);
      g.dot(75, 23, 3); g.dot(87, 30, 3);
    },
    leaf: function (g) {
      g.l('M18 82 L7 93', 5);
      g.p('G', 'M16 84 C8 46 34 12 90 10 C92 62 58 92 16 84Z');
      g.l('M18 82 Q48 56 76 24', 3.5);
      g.l('M36 66 L33 46 M36 66 L56 68 M54 47 L52 29 M54 47 L72 50', 3);
    },
    wave: function (g) {
      g.p('B', 'M4 90 C24 86 30 42 54 22 C68 10 90 16 93 38 C86 28 72 28 66 40 C58 56 68 78 96 90Z');
      g.s('W', 'M24 78 C36 68 40 52 50 40', 4);
      g.u('W', [CI(57, 20, 7), CI(70, 15, 7.5), CI(83, 21, 7), CI(90, 33, 5.5)]);
    },
    cup: function (g) {
      g.l('M36 21 Q30 14 36 7 M52 21 Q46 14 52 7', 3.5);
      g.p('W', 'M66 40 C96 34 96 74 62 70 L64 61 C82 64 82 46 66 49Z');
      g.p('B', 'M14 32 L74 32 C74 62 64 80 44 80 C24 80 14 62 14 32Z');
      g.e('M', 44, 32, 30, 6);
      g.l('M26 33 L22 50', 2.5);
      g.r('Y', 15, 50, 13, 13, 2, 3);
      g.p('E', 'M8 84 L80 84 Q78 93 66 93 L22 93 Q10 93 8 84Z');
    },
    key: function (g) {
      g.t(50, 50, -35, function () {
        g.p('Y', 'M40 43 L94 43 L94 57 L88 57 L88 70 L78 70 L78 57 L72 57 L72 66 L63 66 L63 57 L40 57Z');
        g.p('Y', CI(25, 50, 21) + CI(25, 50, 9), null, 'evenodd');
      });
    },
    car: function (g) {
      g.p('R', 'M6 64 L6 52 Q6 45 14 44 L26 41 L36 25 Q39 20 45 20 L66 20 Q72 20 75 25 L84 42 Q94 44 94 53 L94 64 Q94 68 90 68 L10 68 Q6 68 6 64Z');
      g.p('A', 'M43 27 L52 27 L52 41 L34 41Z', 3);
      g.p('A', 'M58 27 L66 27 Q69 27 70 29 L77 41 L58 41Z', 3);
      g.c('F', 27, 68, 11.5); g.c('E', 27, 68, 4, 0);
      g.c('F', 73, 68, 11.5); g.c('E', 73, 68, 4, 0);
      g.c('Y', 89, 53, 3, 0);
    },
    pen: function (g) {
      g.t(50, 50, 40, function () {
        g.p('Y', 'M41 64 L59 64 L56 80 L50 97 L44 80Z');
        g.l('M50 80 L50 93', 2.5);
        g.r('N', 41, 5, 18, 61, 5);
        g.r('E', 41, 55, 18, 9, 0, 3);
        g.r('E', 55, 11, 5, 26, 2.5, 3);
      });
    },
    can: function (g) {
      g.p('E', 'M20 22 L20 78 Q50 94 80 78 L80 22Z');
      g.p('R', 'M20 38 Q50 54 80 38 L80 66 Q50 82 20 66Z');
      g.s('W', 'M31 54 Q50 64 69 54', 4.5);
      g.e('W', 50, 22, 30, 10);
      g.e(null, 50, 22, 21, 6, 0, 3);
    },
    ant: function (g) {
      g.l('M42 56 L33 66 L29 85 M50 58 L50 70 L46 87 M58 56 L68 66 L74 85', 3.5);
      g.l('M77 33 Q79 19 90 17 M69 33 Q67 21 73 13', 3);
      g.e('M', 24, 50, 19, 14, -8);
      g.e('M', 50, 52, 12, 9.5);
      g.c('M', 73, 45, 12.5);
      g.c('W', 78, 43, 3.8, 0); g.dot(79, 43, 1.9);
    },
    sun: function (g) {
      for (var i = 0; i < 8; i++) g.t(50, 50, i * 45, function () { g.p('O', 'M43 21 L50 4 L57 21Z'); });
      g.c('Y', 50, 50, 27);
      g.dot(41, 46, 3.2); g.dot(59, 46, 3.2);
      g.l('M40 56 Q50 65 60 56', 3.5);
    },
    star: function (g) {
      var d = '', i, a, r;
      for (i = 0; i < 10; i++) { a = (-90 + i * 36) * Math.PI / 180; r = i % 2 ? 20 : 45; d += (i ? 'L' : 'M') + (50 + r * Math.cos(a)).toFixed(1) + ' ' + (54 + r * Math.sin(a)).toFixed(1); }
      g.p('Y', d + 'Z');
    },
    ear: function (g) {
      g.p('S', 'M28 38 C28 16 44 6 58 6 C76 6 86 22 82 40 C80 52 68 58 66 70 C64 86 52 96 40 90 C32 86 31 77 36 72 C40 68 44 62 40 54 C36 48 28 46 28 38Z');
      g.l('M42 36 C42 24 52 19 60 21 C71 25 71 38 65 46 C60 52 55 56 54 65', 3.5);
      g.l('M48 41 Q54 36 57 43', 3.5);
    },
    hand: function (g) {
      g.u('S', [RR(24, 20, 11, 44, 5.5), RR(38, 9, 11, 50, 5.5), RR(52, 12, 11, 48, 5.5), RR(66, 22, 11, 40, 5.5), 'M27 72 L8 54 Q3 48 8 43 Q13 39 18 44 L35 58Z', RR(24, 48, 53, 45, 18)]);
      g.l('M36 72 Q50 80 65 70', 3);
    },
    bell: function (g) {
      g.c('O', 50, 84, 8);
      g.c('Y', 50, 11, 6);
      g.p('Y', 'M50 14 C30 14 27 36 25 56 C24 68 16 72 10 78 L90 78 C84 72 76 68 75 56 C73 36 70 14 50 14Z');
      g.l('M21 67 L79 67', 3.5);
    },
    ball: function (g) {
      g.c('Y', 50, 50, 43);
      g.p('R', 'M50 7 A43 43 0 0 0 50 93 C32 76 32 24 50 7Z');
      g.p('B', 'M50 7 A43 43 0 0 1 50 93 C68 76 68 24 50 7Z');
    },
    cat: function (g) {
      g.p('O', 'M14 46 L16 8 L46 24Z'); g.p('O', 'M86 46 L84 8 L54 24Z');
      g.e('O', 50, 56, 40, 34);
      g.dot(35, 50, 4.5); g.dot(65, 50, 4.5);
      g.p('K', 'M45 60 L55 60 L50 66Z', 3);
      g.l('M50 66 Q50 74 42 73 M50 66 Q50 74 58 73', 3);
      g.l('M28 62 L7 58 M28 68 L7 73 M72 62 L93 58 M72 68 L93 73', 2.5);
    },
    dog: function (g) {
      g.e('L', 50, 52, 31, 34);
      g.p('M', 'M24 26 C6 26 4 60 14 72 C24 76 30 58 30 38Z');
      g.p('M', 'M76 26 C94 26 96 60 86 72 C76 76 70 58 70 38Z');
      g.e('W', 50, 68, 17, 14, 0, 3.5);
      g.p('R', 'M45 75 Q50 91 55 75Z', 3);
      g.l('M50 65 L50 72 M42 73 Q50 79 58 73', 3);
      g.dot(50, 61, 7, 5);
      g.dot(38, 44, 4); g.dot(62, 44, 4);
    },
    door: function (g) {
      g.l('M10 93 L90 93', 4);
      g.r('M', 24, 8, 52, 85, 3);
      g.r('L', 32, 16, 27, 28, 2, 3); g.r('L', 32, 52, 27, 33, 2, 3);
      g.c('Y', 67, 51, 4.5, 3);
    },
    pea: function (g) {
      g.t(50, 50, -20, function () {
        g.l('M8 50 L1 42', 5);
        g.p('D', 'M4 50 Q50 10 96 50 Q50 92 4 50Z');
        g.p('I', 'M16 50 Q50 28 84 50 Q50 74 16 50Z', 3);
        g.c('G', 30, 50, 10, 3); g.c('G', 50, 50, 11.5, 3); g.c('G', 70, 50, 10, 3);
      });
    },
    tie: function (g) {
      var blade = 'M43 26 L57 26 L68 74 L50 94 L32 74Z';
      g.p('N', blade);
      g.clip(blade, function () { g.s('B', 'M30 50 L70 34 M28 68 L72 50 M30 86 L74 68', 6); });
      g.p(null, blade);
      g.p('N', 'M38 6 L62 6 L57 26 L43 26Z');
    },
    nose: function (g) {
      g.p('S', 'M42 8 C42 36 22 56 22 70 C22 82 34 86 42 80 C46 87 54 87 58 80 C66 86 78 82 78 70 C78 56 58 36 58 8Z');
      g.l('M33 74 Q38 69 43 74 M57 74 Q62 69 67 74', 3.5);
    },
    knot: function (g) {
      g.tube('L', 'M9 66 C30 66 52 60 62 44 C72 26 56 12 44 20 C28 30 44 56 62 64 C74 69 84 66 91 66', 9);
      g.tube('L', 'M53 55 C57 52 60 48 62 44', 9);
    },
    bow: function (g) {
      g.p('R', 'M45 54 L28 90 L42 82 L50 64Z'); g.p('R', 'M55 54 L72 90 L58 82 L50 64Z');
      g.p('K', 'M46 46 C30 18 6 22 6 46 C6 70 30 72 46 54Z');
      g.p('K', 'M54 46 C70 18 94 22 94 46 C94 70 70 72 54 54Z');
      g.r('R', 41, 38, 18, 24, 6);
    },
    saw: function (g) {
      g.t(50, 50, -18, function () {
        var d = 'M36 34 L96 46 L96 56', x;
        for (x = 92; x >= 44; x -= 8) d += 'L' + x + ' 64L' + (x - 4) + ' 56';
        g.p('E', d + 'Z', 3.5);
        g.p('O', 'M6 28 Q4 22 12 22 L36 28 L38 62 L16 70 Q6 70 6 62Z M16 36 L27 38 L28 56 L17 59Z', null, 'evenodd');
      });
    },
    needle: function (g) {
      g.s('R', 'M76 22 C60 6 38 12 40 30 C42 48 70 44 68 62 C66 80 40 84 30 70', 5, true);
      g.t(50, 50, 43, function () {
        g.p('E', 'M44 10 Q50 -4 56 10 L55 76 L50 99 L45 76Z', 3.5);
        g.dot(50, 15, 2.3, 6.5);
      });
      g.s('R', 'M76 22 C84 30 92 42 88 56', 5, true);
    },
    ring: function (g) {
      g.p('Y', CI(50, 62, 31) + CI(50, 62, 20), null, 'evenodd');
      g.p('A', 'M36 22 L43 9 L57 9 L64 22 L50 38Z');
      g.l('M36 22 L64 22 M43 9 L50 22 L57 9', 2.5);
    },
    crown: function (g) {
      g.p('Y', 'M14 82 L8 30 L30 50 L50 16 L70 50 L92 30 L86 82Z');
      g.p('O', 'M12.4 68 L87.6 68 L86 82 L14 82Z');
      g.c('R', 8, 28, 5.5, 3.5); g.c('R', 50, 14, 5.5, 3.5); g.c('R', 92, 28, 5.5, 3.5);
      g.c('B', 34, 75, 3.4, 2.5); g.c('R', 50, 75, 3.4, 2.5); g.c('B', 66, 75, 3.4, 2.5);
    },
    moon: function (g) {
      g.p('Y', 'M46.5 12 A41 41 0 1 0 86 64 A32 32 0 1 1 46.5 12Z');
      g.p('Y', 'M76 16 L79 24 L87 27 L79 30 L76 38 L73 30 L65 27 L73 24Z', 3);
    },
    rain: function (g) {
      g.p('E', 'M26 56 C8 56 6 35 22 32 C22 13 46 7 56 21 C68 11 88 21 82 37 C96 39 96 56 80 56Z');
      [[28, 73], [50, 82], [72, 73]].forEach(function (q) { g.at(q[0], q[1], function () { g.p('B', 'M0 -10 C7 -1 7 9 0 9 C-7 9 -7 -1 0 -10Z', 3.5); }); });
    },
    oar: function (g) {
      g.t(50, 50, 35, function () {
        g.r('L', 46.5, 8, 7, 54, 3);
        g.r('M', 41, 3, 18, 8, 4);
        g.p('R', 'M50 54 C63 56 63 86 57 97 L43 97 C37 86 37 56 50 54Z');
        g.s('W', 'M41.5 78 L58.5 78', 5);
        g.p(null, 'M50 54 C63 56 63 86 57 97 L43 97 C37 86 37 56 50 54Z');
      });
    },
    owl: function (g) {
      g.p('M', 'M24 30 L18 6 L40 16Z'); g.p('M', 'M76 30 L82 6 L60 16Z');
      g.p('M', 'M50 10 C22 10 16 40 18 62 C20 82 34 92 50 92 C66 92 80 82 82 62 C84 40 78 10 50 10Z');
      g.e('L', 50, 71, 19, 17, 0, 3);
      g.c('W', 36, 40, 14); g.c('W', 64, 40, 14);
      g.dot(38, 41, 6); g.dot(62, 41, 6);
      g.p('O', 'M44 50 L56 50 L50 62Z', 3.5);
    },
    ice: function (g) {
      g.e('A', 50, 86, 40, 8, 0, 3);
      g.p('W', 'M50 8 L88 26 L50 44 L12 26Z');
      g.p('A', 'M12 26 L50 44 L50 86 L12 68Z');
      g.p('B', 'M88 26 L50 44 L50 86 L88 68Z');
      g.s('W', 'M20 38 L20 58 M28 42 L28 52', 3.5);
    },
    house: function (g) {
      g.r('R', 66, 14, 10, 24, 1);
      g.r('Q', 18, 44, 64, 47, 2);
      g.p('R', 'M5 50 L50 10 L95 50Z');
      g.r('M', 42, 63, 16, 28, 2, 3.5);
      g.r('A', 23, 59, 13, 13, 1.5, 3); g.r('A', 64, 59, 13, 13, 1.5, 3);
    },
    hat: function (g) {
      g.r('F', 27, 12, 46, 62, 5);
      g.r('R', 27, 55, 46, 13, 0, 3.5);
      g.r('F', 8, 70, 84, 13, 6.5);
    },
    bat: function (g) {
      g.at(0, 6, function () {
        g.p('P', 'M50 34 C54 26 60 26 62 18 C65 27 63 34 60 38 C72 28 88 30 95 46 C88 43 84 45 82 52 C78 47 72 47 70 54 C66 49 60 51 58 58 C56 64 52 68 50 73 C48 68 44 64 42 58 C40 51 34 49 30 54 C28 47 22 47 18 52 C16 45 12 43 5 46 C12 30 28 28 40 38 C37 34 35 27 38 18 C40 26 46 26 50 34Z');
        g.c('W', 45.5, 43, 2.6, 0); g.c('W', 54.5, 43, 2.6, 0);
      });
    },
    rat: function (g) {
      g.tube('K', 'M26 72 C8 76 4 56 12 46', 3.5);
      g.c('K', 56, 38, 11);
      g.p('E', 'M22 74 C16 48 40 36 60 44 C72 46 86 56 95 68 C92 76 82 78 72 78 L30 78 Q22 78 22 74Z');
      g.dot(76, 58, 3); g.dot(94, 68, 3.5);
      g.l('M84 70 L92 82 M80 71 L84 84', 2.2);
      g.l('M38 78 L36 86 M64 78 L66 86', 3.5);
    },
    pan: function (g) {
      g.p('M', 'M58 38 L84 10 Q90 4 95 9 Q100 14 94 20 L68 48Z');
      g.c('F', 38, 60, 32);
      g.c('E', 38, 60, 23, 3);
    },
    pie: function (g) {
      g.l('M38 20 Q34 14 38 8 M52 18 Q48 12 52 6 M66 20 Q62 14 66 8', 3);
      g.p('E', 'M12 60 L88 60 L80 86 Q78 90 74 90 L26 90 Q22 90 20 86Z');
      g.u('L', ['M10 60 C12 28 88 28 90 60Z', CI(14, 60, 6.5), CI(26, 60, 6.5), CI(38, 60, 6.5), CI(50, 60, 6.5), CI(62, 60, 6.5), CI(74, 60, 6.5), CI(86, 60, 6.5)]);
      g.l('M40 48 L43 40 M50 47 L50 38 M60 48 L57 40', 3);
    },
    pin: function (g) {
      g.t(50, 50, 35, function () {
        g.p('E', 'M47.5 54 L52.5 54 L50 97Z', 3);
        g.r('R', 32, 5, 36, 11, 5.5);
        g.p('R', 'M40 16 L60 16 L57 44 L43 44Z');
        g.r('R', 27, 43, 46, 11, 5.5);
      });
    },
    net: function (g) {
      g.tube('M', 'M66 44 L89 91', 6);
      var bag = 'M10 32 C12 62 28 80 40 80 C52 80 68 62 70 32Z';
      g.p('W', bag);
      g.clip(bag, function () { g.l('M0 44 L50 94 M10 30 L64 84 M26 28 L76 78 M44 28 L84 68 M80 44 L30 94 M70 30 L16 84 M54 28 L4 78 M36 28 L-4 68', 2); });
      g.p(null, bag);
      g.e('W', 40, 32, 30, 9);
    },
    nut: function (g) {
      g.l('M50 24 Q50 14 57 9', 5.5);
      g.p('L', 'M22 46 C22 76 40 92 50 94 C60 92 78 76 78 46Z');
      var cap = 'M14 48 C14 22 86 22 86 48 Q86 53 81 53 L19 53 Q14 53 14 48Z';
      g.p('M', cap);
      g.clip(cap, function () { g.s('L', 'M20 20 L50 56 M40 20 L70 56 M60 20 L90 56 M80 20 L50 56 M60 20 L30 56 M40 20 L10 56', 2.2, true); });
      g.p(null, cap);
      g.s('W', 'M32 62 Q34 74 42 82', 4);
    },
    egg: function (g) {
      g.p('W', 'M50 6 C30 6 14 40 14 60 C14 80 30 94 50 94 C70 94 86 80 86 60 C86 40 70 6 50 6Z');
      g.c('Y', 50, 60, 18, 3.5);
      g.s('W', 'M42 56 Q43 50 49 48', 3.5);
    },
    arm: function (g) {
      g.p('S', 'M92 86 L28 88 C14 88 10 76 12 64 L18 28 C14 14 22 6 34 6 C46 6 52 16 46 26 L44 46 C52 30 76 28 86 48 C92 58 94 74 92 86Z');
      g.l('M52 58 Q64 46 78 58', 3);
      g.l('M20 22 L40 22', 3);
    },
    leg: function (g) {
      g.p('S', 'M30 6 L62 6 C64 26 58 40 56 52 C54 64 56 74 58 80 L82 82 Q92 84 92 90 Q92 94 86 94 L40 94 C34 94 32 90 32 84 C34 66 28 50 28 36 C28 24 30 16 30 6Z');
      g.p('N', 'M30 6 L62 6 Q63 14 62 22 L29 22 Q29 14 30 6Z');
    },
    lips: function (g) {
      g.p('R', 'M6 48 C24 30 38 22 50 32 C62 22 76 30 94 48 C76 72 62 80 50 80 C38 80 24 72 6 48Z');
      g.l('M6 48 Q30 44 50 51 Q70 44 94 48', 3.5);
    },
    book: function (g) {
      g.p('N', 'M4 26 L50 34 L96 26 L96 84 L50 92 L4 84Z');
      g.p('W', 'M50 30 C38 18 20 18 10 22 L10 78 C20 74 38 74 50 86Z');
      g.p('W', 'M50 30 C62 18 80 18 90 22 L90 78 C80 74 62 74 50 86Z');
      g.s('F', 'M18 35 Q30 31 42 37 M18 47 Q30 43 42 49 M18 59 Q30 55 42 61 M58 37 Q70 31 82 35 M58 49 Q70 43 82 47 M58 61 Q70 55 82 59', 2.5, true);
    },
    boat: function (g) {
      g.l('M50 8 L50 66', 4);
      g.p('W', 'M55 12 L55 58 L88 58Z'); g.p('Y', 'M45 22 L45 58 L18 58Z');
      g.p('R', 'M8 66 L92 66 L80 86 L20 86Z');
      g.s('B', WAVES, 4, true);
    },
    ship: function (g) {
      g.c('E', 66, 11, 6, 3); g.c('E', 79, 8, 4.5, 3);
      g.r('R', 44, 18, 14, 26, 1);
      g.r('W', 24, 42, 52, 20, 2);
      g.c('A', 36, 52, 4, 3); g.c('A', 50, 52, 4, 3); g.c('A', 64, 52, 4, 3);
      g.p('N', 'M4 60 L96 60 L84 86 L16 86Z');
      g.s('B', WAVES, 4, true);
    },
    bed: function (g) {
      g.r('M', 6, 24, 10, 64, 3);
      g.r('M', 84, 46, 10, 42, 3);
      g.r('W', 16, 52, 68, 18, 3);
      g.r('W', 20, 40, 24, 14, 6);
      g.r('B', 44, 46, 44, 24, 5);
      g.r('M', 12, 68, 76, 9, 2);
    },
    bread: function (g) {
      g.p('L', 'M20 90 L20 46 C4 42 6 16 28 14 C40 4 60 4 72 14 C94 16 96 42 80 46 L80 90Z');
      g.p('Q', 'M29 81 L29 40 C18 36 20 24 32 23 C42 14 58 14 68 23 C80 24 82 36 71 40 L71 81Z', 0);
    },
    fish: function (g) {
      g.p('O', 'M44 32 L56 14 L66 30Z');
      g.p('O', 'M26 50 L6 28 L6 72Z');
      g.p('O', 'M20 50 C32 22 72 20 95 50 C72 80 32 78 20 50Z');
      g.l('M64 34 Q57 50 64 66', 3.5);
      g.c('W', 76, 44, 6.5, 3); g.dot(77, 44, 2.8);
      g.s('Y', 'M34 43 Q40 50 34 57 M45 41 Q52 50 45 59', 3.2, true);
    },
    fan: function (g) {
      g.r('F', 45, 72, 10, 16, 2);
      g.r('F', 28, 85, 44, 9, 4.5);
      g.c('W', 50, 42, 36);
      for (var i = 0; i < 3; i++) g.t(50, 42, i * 120, function () { g.p('B', 'M50 42 C39 34 37 18 50 11 C63 18 61 34 50 42Z', 3.5); });
      g.c('F', 50, 42, 6, 3.5);
    },
    fire: function (g) {
      g.p('O', 'M50 6 C54 26 78 38 78 62 C78 80 66 94 50 94 C34 94 22 80 22 62 C22 50 28 42 34 36 C36 46 40 50 44 50 C40 34 42 18 50 6Z');
      g.p('Y', 'M50 52 C54 62 64 66 64 76 C64 86 58 92 50 92 C42 92 36 86 36 76 C36 68 44 62 50 52Z', 3);
    },
    foot: function (g) {
      g.p('S', 'M30 46 C36 34 66 36 74 50 C80 62 68 68 66 78 C64 90 56 96 48 94 C38 92 38 80 36 70 C34 60 24 58 30 46Z');
      g.c('S', 30, 28, 10); g.c('S', 47, 22, 7.5); g.c('S', 61, 24, 7); g.c('S', 73, 31, 6.5); g.c('S', 82, 42, 6);
    },
    fork: function (g) {
      g.t(50, 50, 25, function () {
        g.p('E', 'M33 6 L33 36 Q33 50 46 52 L46 88 Q46 94 50 94 Q54 94 54 88 L54 52 Q67 50 67 36 L67 6 L60 6 L60 34 L53.5 34 L53.5 6 L46.5 6 L46.5 34 L40 34 L40 6Z');
      });
    },
    corn: function (g) {
      g.t(50, 50, 20, function () {
        var cob = 'M50 4 C64 4 70 28 70 48 C70 68 62 84 50 84 C38 84 30 68 30 48 C30 28 36 4 50 4Z';
        g.p('Y', cob);
        g.clip(cob, function () { g.s('O', 'M30 20 L70 20 M30 32 L70 32 M30 44 L70 44 M30 56 L70 56 M40 4 L40 84 M50 4 L50 84 M60 4 L60 84', 2.2, true); });
        g.p(null, cob);
        g.p('G', 'M50 96 C26 92 12 66 20 40 C30 54 44 68 50 96Z');
        g.p('G', 'M50 96 C74 92 88 66 80 40 C70 54 56 68 50 96Z');
      });
    },
    coat: function (g) {
      g.p('N', 'M34 10 L50 20 L66 10 L84 20 L94 60 L80 64 L78 46 L78 90 L22 90 L22 46 L20 64 L6 60 L16 20Z');
      g.l('M50 20 L50 90', 3);
      g.p('A', 'M34 10 L50 20 L42 38Z', 3.5); g.p('A', 'M66 10 L50 20 L58 38Z', 3.5);
      g.c('Y', 57, 52, 2.8, 0); g.c('Y', 57, 65, 2.8, 0); g.c('Y', 57, 78, 2.8, 0);
    },
    comb: function (g) {
      g.t(50, 50, -15, function () {
        for (var x = 13; x <= 83; x += 10) g.r('P', x, 44, 5, 34, 2.5, 3.5);
        g.r('P', 8, 26, 84, 22, 7);
      });
    },
    cake: function (g) {
      [30, 47, 64].forEach(function (x, i) {
        g.r(i === 1 ? 'B' : 'Y', x, 24, 6, 22, 2, 3);
        g.p('O', 'M' + (x + 3) + ' 9 C' + (x + 9) + ' 17 ' + (x + 6) + ' 23 ' + (x + 3) + ' 23 C' + x + ' 23 ' + (x - 3) + ' 17 ' + (x + 3) + ' 9Z', 3);
      });
      g.r('E', 6, 84, 88, 9, 4.5);
      g.r('K', 14, 46, 72, 40, 6);
      g.p('W', 'M14 54 Q14 44 22 44 L78 44 Q86 44 86 54 L86 58 Q80 70 74 58 Q68 70 62 58 Q56 70 50 58 Q44 70 38 58 Q32 70 26 58 Q20 70 14 58Z');
    },
    plaster: function (g) {
      g.t(50, 50, -35, function () {
        g.r('S', 4, 34, 92, 32, 16);
        g.r('Q', 34, 34, 32, 32, 0, 3);
        [[14, 44], [22, 50], [14, 56], [26, 42], [26, 58]].forEach(function (q) { g.dot(q[0], q[1], 1.8); g.dot(100 - q[0], q[1], 1.8); });
      });
    },
    pear: function (g) {
      g.l('M50 20 Q50 11 57 6', 5.5);
      g.p('D', 'M56 12 C64 3 77 5 82 10 C75 19 62 19 56 12Z', 3.5);
      g.p('I', 'M50 18 C40 18 36 28 36 38 C36 50 22 56 22 72 C22 86 36 94 50 94 C64 94 78 86 78 72 C78 56 64 50 64 38 C64 28 60 18 50 18Z');
      g.s('W', 'M33 70 Q34 80 42 85', 4);
    },
    bear: function (g) {
      g.c('M', 22, 26, 14); g.c('M', 78, 26, 14);
      g.c('L', 22, 26, 6, 0); g.c('L', 78, 26, 6, 0);
      g.c('M', 50, 54, 37);
      g.e('L', 50, 66, 17, 14, 0, 3);
      g.dot(50, 60, 7, 5);
      g.l('M50 65 L50 71 M43 73 Q50 78 57 73', 3);
      g.dot(36, 46, 4); g.dot(64, 46, 4);
    },
    deer: function (g) {
      g.tube('M', 'M38 40 C36 28 30 22 28 8 M32 24 L20 18 M35 31 L45 20 M62 40 C64 28 70 22 72 8 M68 24 L80 18 M65 31 L55 20', 3);
      g.p('L', 'M32 52 C18 52 8 44 6 36 C18 32 30 38 36 46Z'); g.p('L', 'M68 52 C82 52 92 44 94 36 C82 32 70 38 64 46Z');
      g.p('L', 'M50 95 C36 95 30 79 30 65 C30 49 38 39 50 39 C62 39 70 49 70 65 C70 79 64 95 50 95Z');
      g.dot(41, 63, 3.6); g.dot(59, 63, 3.6);
      g.e('R', 50, 85, 7, 5.5, 0, 3);
    },
    ewe: function (g) {
      g.r('F', 37, 72, 7, 21, 3); g.r('F', 61, 72, 7, 21, 3);
      g.u('W', [CI(36, 54, 15), CI(48, 40, 15), CI(64, 38, 15), CI(78, 50, 15), CI(70, 64, 15), CI(52, 66, 15), CI(56, 52, 16)]);
      g.e('F', 21, 48, 10.5, 14, -15);
      g.e('F', 31, 37, 7, 4, 30, 3);
      g.u('W', [CI(22, 33, 6)]);
      g.c('W', 18, 46, 2.6, 0);
    },
    tree: function (g) {
      g.r('M', 43, 58, 14, 36, 3);
      g.u('G', [CI(50, 30, 22), CI(30, 46, 17), CI(70, 46, 17), CI(50, 50, 18)]);
    },
    well: function (g) {
      g.r('M', 22, 30, 7, 30, 1); g.r('M', 71, 30, 7, 30, 1);
      g.l('M50 30 L50 44', 3);
      g.p('B', 'M42 44 L58 44 L56 57 L44 57Z', 3.5);
      g.p('R', 'M9 32 L50 8 L91 32Z');
      g.r('E', 20, 58, 60, 35, 4);
      g.l('M20 70 L80 70 M20 82 L80 82 M40 60 L40 70 M62 60 L62 70 M30 70 L30 82 M52 70 L52 82 M72 70 L72 82 M42 82 L42 93 M62 82 L62 93', 2.5);
      g.r('F', 15, 54, 70, 9, 4.5);
    },
    axe: function (g) {
      g.t(50, 50, 30, function () {
        g.r('L', 45, 8, 9, 86, 4.5);
        g.p('E', 'M40 14 L58 14 L78 8 C88 20 88 38 78 50 L58 42 L40 42Z');
        g.s('W', 'M77 17 C82 24 82 34 77 41', 3);
      });
    },
    lock: function (g) {
      g.tube('E', 'M32 48 L32 34 C32 8 68 8 68 34 L68 48', 8);
      g.r('Y', 16, 44, 68, 48, 9);
      g.dot(50, 62, 7);
      g.k('M46 64 L54 64 L56 80 L44 80Z');
    },
    bulb: function (g) {
      g.r('F', 42, 86, 16, 8, 4);
      g.r('E', 36, 70, 28, 18, 3);
      g.l('M36 79 L64 79', 3);
      g.p('Y', 'M50 6 C30 6 17 21 17 38 C17 52 28 58 34 70 L66 70 C72 58 83 52 83 38 C83 21 70 6 50 6Z');
      g.l('M42 68 L44 48 L50 56 L56 48 L58 68', 3);
      g.s('W', 'M28 34 Q30 20 42 16', 4);
    },
    tent: function (g) {
      g.l('M50 16 L43 5 M50 16 L57 5', 4);
      g.p('O', 'M50 14 L94 86 L6 86Z');
      g.p('F', 'M50 42 L68 86 L32 86Z');
    },
    clock: function (g) {
      g.c('R', 50, 50, 43);
      g.c('W', 50, 50, 33, 3.5);
      g.l('M50 22 L50 27 M50 73 L50 78 M22 50 L27 50 M73 50 L78 50', 3);
      g.l('M50 50 L50 31 M50 50 L64 58', 4.5);
      g.dot(50, 50, 3.5);
    },
    man: function (g) {
      g.c('S', 50, 17, 11.5);
      g.p('N', 'M33 36 Q33 31 38 31 L62 31 Q67 31 67 36 L71 62 L62 64 L60 46 L60 94 L51.5 94 L50 66 L48.5 94 L40 94 L40 46 L38 64 L29 62Z');
    },
    bus: function (g) {
      g.r('Y', 5, 20, 90, 54, 10);
      g.r('A', 13, 29, 15, 17, 2, 3); g.r('A', 33, 29, 15, 17, 2, 3); g.r('A', 53, 29, 15, 17, 2, 3); g.r('A', 73, 29, 15, 17, 2, 3);
      g.l('M5 57 L95 57', 3);
      g.c('F', 27, 76, 10); g.c('E', 27, 76, 3.5, 0); g.c('F', 73, 76, 10); g.c('E', 73, 76, 3.5, 0);
    },
    smile: function (g) {
      g.c('Y', 50, 50, 43);
      g.c('K', 25, 59, 6, 0); g.c('K', 75, 59, 6, 0);
      g.dot(36, 42, 5, 6.5); g.dot(64, 42, 5, 6.5);
      g.l('M30 60 Q50 82 70 60', 5);
    },
    note: function (g) {
      g.p('P', 'M36 20 L84 10 L84 26 L36 36Z');
      g.l('M36 22 L36 74 M84 12 L84 64', 5);
      g.e('P', 26, 76, 12, 9, -20); g.e('P', 74, 66, 12, 9, -20);
    },
    die: function (g) {
      g.t(50, 50, -10, function () {
        g.r('W', 12, 12, 76, 76, 16);
        [[31, 31], [69, 31], [50, 50], [31, 69], [69, 69]].forEach(function (q) { g.dot(q[0], q[1], 6.5); });
      });
    },
    hen: function (g) {
      g.s('O', 'M44 80 L44 93 M56 80 L56 93 M37 93 L49 93 M51 93 L63 93', 3.5, true);
      g.p('R', 'M60 16 C58 6 67 4 68 11 C70 2 79 6 75 13 C81 11 83 19 77 20Z');
      g.p('O', 'M82 26 L95 30 L82 35Z', 3.5);
      g.p('Q', 'M14 30 C14 60 30 82 54 82 C76 82 86 64 82 44 C80 34 82 28 80 22 C76 10 60 10 58 24 C56 38 44 46 32 42 C24 38 20 32 14 30Z');
      g.e('R', 79, 41, 4, 6.5, 0, 3);
      g.dot(72, 24, 2.8);
      g.l('M38 56 Q50 70 64 56', 3.5);
    },
    thumb: function (g) {
      g.r('B', 8, 44, 20, 47, 3);
      g.u('S', ['M35 48 L40 16 Q42 6 50 8 Q58 10 56 20 L52 48Z', RR(30, 42, 56, 47, 11)]);
      g.l('M60 54 L86 54 M60 65.5 L86 65.5 M60 77 L86 77', 3);
    },
    mail: function (g) {
      g.r('W', 6, 22, 88, 58, 5);
      g.l('M8 26 L50 57 L92 26', 4);
      g.l('M8 77 L36 50 M92 77 L64 50', 3);
    },
    wood: function (g) {
      g.l('M40 28 L46 15', 5);
      g.p('G', 'M46 15 C50 6 60 6 64 10 C60 18 52 20 46 15Z', 3);
      g.p('M', 'M22 28 L78 28 L78 72 L22 72 C9 72 9 28 22 28Z');
      g.l('M26 40 L48 40 M34 58 L58 58 M22 50 L32 50', 3);
      g.e('L', 78, 50, 12, 22);
      g.e(null, 78, 50, 6, 12, 0, 2.5);
    },
    globe: function (g) {
      var c = CI(50, 50, 43);
      g.p('B', c);
      g.clip(c, function () {
        g.p('G', 'M16 22 C30 12 46 14 48 26 C50 36 40 38 38 46 C36 56 24 54 16 46 C8 38 6 30 16 22Z', 3);
        g.p('G', 'M56 44 C66 37 84 41 90 52 C96 64 86 78 76 86 C66 92 62 80 60 70 C58 60 49 51 56 44Z', 3);
        g.p('G', 'M30 70 C38 64 47 70 45 80 C43 92 30 96 25 86 C22 80 25 73 30 70Z', 3);
      });
      g.p(null, c);
    },
    flower: function (g) {
      g.tube('D', 'M50 58 Q47 78 51 95', 2.5);
      g.p('G', 'M50 84 C60 70 74 70 81 74 C76 87 62 91 50 84Z', 3.5);
      for (var i = 0; i < 6; i++) g.t(50, 38, i * 60, function () { g.e('K', 50, 17, 10.5, 14); });
      g.c('Y', 50, 38, 11.5);
    },
    gift: function (g) {
      g.p('R', 'M50 28 C40 6 18 10 25 23 C30 31 44 30 50 28Z'); g.p('R', 'M50 28 C60 6 82 10 75 23 C70 31 56 30 50 28Z');
      g.r('B', 14, 44, 72, 48, 3);
      g.r('B', 8, 28, 84, 18, 3);
      g.r('Y', 43, 28, 14, 64, 0, 3.5);
    }
  };
  var PIC_IDS = Object.keys(PIC);
  var PIC_NAME = { cup: 'tea cup', can: 'tin can', needle: 'needle and thread', crown: 'crown', plaster: 'sticking plaster', ewe: 'sheep', bulb: 'light bulb', die: 'dice', thumb: 'thumbs up', mail: 'envelope', wood: 'log of wood', smile: 'smiley face', wave: 'sea wave', bow: 'ribbon bow', note: 'music note', globe: 'globe', man: 'person', lips: 'lips', oar: 'oar', ice: 'ice cube', boat: 'sailing boat' };

  function drawPic(ctx, id, x, y, size, o) {
    var fn = PIC[id];
    if (!fn) return;
    ctx.save();
    ctx.translate(x, y); ctx.scale(size / 100, size / 100);
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    fn(new Pen(ctx, { ink: o.ink || '#1F2937', look: o.look || 'colour', accent: o.accent || '#EF4444', hollow: o.hollow || '#FFFFFF' }));
    ctx.restore();
  }

  /* ============================== The rebus dictionary ============================== */
  /* Whole words. Options are split by "|"; a leading "?" marks an idea that is offered but never chosen by itself.
     Inside an option: "@name" is a pictogram, "_abc" plain letters, anything else a letter or digit read aloud. */
  var WORDS = {
    i: '@eye', eye: '@eye', aye: '@eye', love: '@heart', heart: '@heart', you: 'U|@ewe', ewe: '@ewe', are: 'R', why: 'Y', oh: 'O', owe: 'O',
    be: '@bee|B', bee: '@bee', see: 'C|@wave', sea: '@wave|C', ocean: '@wave', water: '?@wave', tea: '@cup|T', tee: 'T', coffee: '?@cup', pea: '@pea|P',
    to: '2', too: '2', two: '2', 'for': '4', four: '4', fore: '4', ate: '8', eight: '8', one: '1', won: '1', ten: '10', three: '3', five: '5', six: '6', seven: '7', nine: '9', zero: '0',
    and: '&', at: '@', plus: '+', queue: 'Q', cue: 'Q', jay: 'J', kay: 'K',
    not: '@knot', or: '@oar', so: '@needle', sew: '@needle', son: '@sun', day: '?@sun', night: '@moon',
    tonight: '2 @moon|2 _night', today: '2 _day|2 @sun', tomorrow: '2 _morrow', together: '2 _gether', into: '_in 2', onto: '_on 2',
    before: '@bee 4', because: '@bee _cause', believe: '@bee @leaf', belief: '@bee @leaf', become: '@bee _come', behind: '@bee _hind', begin: '@bee _gin',
    below: '@bee _low', beside: '@bee _side', between: '@bee _tween', beyond: '@bee _yond', being: '@bee _ing', behave: '@bee _have', beware: '@bee _ware',
    belong: '@bee _long', beloved: '@bee @heart _d', maybe: '_may @bee',
    forever: '4 _ever', forget: '4 _get', forgot: '4 _got', forgotten: '4 _got 10', forgive: '4 _give',
    great: '_gr 8', late: '_l 8', later: '_l 8 _r', mate: '_m 8', hate: '_h 8', date: '_d 8', gate: '_g 8', wait: '_w 8', skate: '_sk 8', plate: '_pl 8',
    state: '_st 8', create: '_cre 8', straight: '_str 8', weight: '_w 8', grateful: '_gr 8 _ful',
    anyone: '_any 1', someone: '_some 1', everyone: '_every 1', once: '1 _ce', wonder: '1 _der', wonderful: '1 _derful',
    your: 'U R', youre: 'U R', yours: 'U R _s', yourself: 'U R _self',
    easy: 'E Z', any: 'N E', empty: 'M T', okay: '@thumb|O K', ok: '@thumb|O K', cutie: 'Q T', icy: '@eye C', excel: 'X L',
    like: '@thumb', good: '?@thumb', happy: '@smile', birthday: '@cake|_birth @sun',
    dear: '@deer', bare: '@bear', pair: '@pear', would: '@wood', world: '@globe', earth: '@globe|@ear _th', flour: '@flower', present: '@gift',
    male: '@mail', letter: '?@mail', email: 'E @mail', sale: '@boat', sail: '@boat', home: '@house', time: '@clock', hour: '?@clock',
    king: '@crown', light: '@bulb', idea: '?@bulb', hi: '?@hand', hello: '?@hand', hot: '?@fire', cold: '?@ice',
    nice: '_n @ice', rice: '_r @ice', mice: '_m @ice', price: '_pr @ice', twice: '_tw @ice', slice: '_sl @ice', advice: '_adv @ice',
    dice: '@die', dye: '@die', aid: '@plaster', help: '?@plaster', men: '?@man', welcome: '@well _come',
    taxi: '_t @axe @eye|_t @axe _i', relax: '_rel @axe', music: '?@note', song: '?@note', aunt: '@ant', knows: '@nose',
    tulip: '2 @lips', lip: '@lips', kiss: '?@lips', candy: '@can @die', season: '@wave @sun', seesaw: 'C @saw', carpet: '@car _pet',
    cannot: '@can @knot', party: '_par @cup|_par T', clock: '@clock'
  };
  /* Parts of words: "token flags". Flags: a anywhere, p at the start, s at the end, w whole word only, ! safe to choose by itself. */
  var FRAG = {
    ewe: '@ewe w', die: '@die a', dy: '@die s', ice: '@ice a', tie: '@tie a', pie: '@pie p', bed: '@bed p!', bus: '@bus p!', fan: '@fan p!', pea: '@pea p!',
    lip: '@lips a!', lips: '@lips a!', lief: '@leaf s!', lieve: '@leaf s', leave: '@leaf a',
    be: '@bee p', love: '@heart p!', sea: '@wave p', see: 'C a', cy: 'C s', tea: '@cup p!', ty: 'T s', tee: 'T a', you: 'U p!',
    'for': '4 a!', fore: '4 a!', four: '4 a!', too: '2 p', two: '2 a!', ate: '8 s', eight: '8 a!', ait: '8 s', aight: '8 s', won: '1 p', one: '1 s', ten: '10 a', nine: '9 a',
    and: '& a', not: '@knot a', so: '@needle p', sew: '@needle a!', or: '@oar p', ore: '@oar s', son: '@sun s!',
    home: '@house a!', light: '@bulb a!', lite: '@bulb s', time: '@clock a!', king: '@crown a!', pair: '@pear a!', pare: '@pear s!', bare: '@bear a', dear: '@deer a!',
    aid: '@plaster s', wel: '@well p', ax: '@axe s', male: '@mail s', sail: '@boat a!', sale: '@boat s', world: '@globe a!', night: '@moon a!',
    el: 'L p', ex: 'X p', en: 'N p', em: 'M p', ar: 'R p'
  };
  PIC_IDS.forEach(function (id) { if (!FRAG[id]) FRAG[id] = '@' + id + ' a!'; });
  /* common words where the letters would mislead */
  var STOP = { young: 1, best: 1, the: 1, they: 1, them: 1, there: 1, their: 1, other: 1, mother: 1, father: 1, brother: 1 };

  function parseSig(sig) {
    return String(sig).split(' ').filter(Boolean).map(function (t) {
      if (t.charAt(0) === '@' && t.length > 1 && PIC[t.slice(1)]) return { k: 'pic', id: t.slice(1) };
      if (t.charAt(0) === '_' && t.length > 1) return { k: 'txt', s: t.slice(1) };
      return { k: 'sym', s: t };
    });
  }
  function fragAt(word, i, j) {
    var f = FRAG[word.slice(i, j)];
    if (!f) return null;
    var sp = f.split(' '), fl = sp[1], n = word.length;
    if (fl.indexOf('a') < 0) {
      if (fl.indexOf('w') >= 0 && (i !== 0 || j !== n)) return null;
      if (fl.indexOf('p') >= 0 && i !== 0) return null;
      if (fl.indexOf('s') >= 0 && j !== n) return null;
    }
    return { tok: sp[0], safe: fl.indexOf('!') >= 0, len: j - i };
  }
  /* every way to cut a word into up to four parts, at least one of them a picture or a sound */
  function segment(word) {
    var n = word.length, out = [];
    if (n < 2 || n > 22) return out;
    (function rec(pos, parts, lastLit, nf) {
      if (out.length > 400) return;
      if (pos === n) { if (nf) out.push(parts.slice()); return; }
      if (parts.length >= 4) return;
      for (var end = pos + 1; end <= n; end++) {
        if (end - pos <= 7) {
          var f = fragAt(word, pos, end);
          if (f) { parts.push(f); rec(end, parts, false, nf + 1); parts.pop(); }
        }
        if (!lastLit && (parts.length < 3 || end === n)) { parts.push({ lit: word.slice(pos, end), len: end - pos }); rec(end, parts, true, nf); parts.pop(); }
      }
    })(0, [], false, 0);
    return out;
  }
  var optCache = {};
  /* optionsFor('belief') → [{ sig: '@bee @leaf', ok: true, parts: [...] }, ...] best first; `ok` ideas may be chosen without asking */
  function optionsFor(key) {
    if (optCache[key]) return optCache[key];
    var out = [], seen = {};
    function add(sig, ok, score) { if (seen[sig]) return; seen[sig] = 1; out.push({ sig: sig, ok: ok, score: score, parts: parseSig(sig) }); }
    var w = Object.prototype.hasOwnProperty.call(WORDS, key) ? WORDS[key] : '', base;
    if (!w && key.length > 3 && key.slice(-1) === 's') {
      base = key.slice(0, -1);
      if (Object.prototype.hasOwnProperty.call(WORDS, base)) w = WORDS[base].split('|').map(function (o) { return o + ' _s'; }).join('|');
    }
    if (w) w.split('|').forEach(function (o, i) { var alt = o.charAt(0) === '?'; add(alt ? o.slice(1) : o, !alt, 1000 - i); });
    var n = key.length;
    segment(key).forEach(function (parts) {
      var cov = 0, maxLen = 0, safe = true, loose = 0, lits = 0, sig = [];
      parts.forEach(function (p) {
        if (p.lit) { lits++; sig.push('_' + p.lit); return; }
        cov += p.len; if (p.len > maxLen) maxLen = p.len; if (!p.safe) { safe = false; loose++; }
        sig.push(p.tok);
      });
      var plural = parts.length === 2 && !parts[0].lit && parts[1].lit === 's' && parts[0].len >= 3;
      var ok = !STOP[key] && ((lits === 0 && (safe || cov >= 3)) || (safe && cov >= 3 && cov / n >= 0.3) || plural);
      var score = cov / n * 60 + maxLen * 6 + (safe ? 20 : 0) + (parts[0].lit ? 0 : 5) - (parts.length - 1) * 8 - loose * 12;
      add(sig.join(' '), ok, score);
    });
    out.sort(function (a, b) { return b.score - a.score; });
    out = out.slice(0, 6);
    optCache[key] = out;
    return out;
  }
  function pickMap(picks) {
    var m = {};
    (Array.isArray(picks) ? picks : []).forEach(function (p) { if (typeof p !== 'string') return; var i = p.indexOf('='); if (i > 0) m[p.slice(0, i)] = p.slice(i + 1); });
    return m;
  }
  /* the idea in use for a word: an option, or null for plain letters */
  function chosen(key, picks) {
    var opts = optionsFor(key), p = picks[key], i;
    if (!opts.length || p === '-') return null;
    if (p) for (i = 0; i < opts.length; i++) if (opts[i].sig === p) return opts[i];
    for (i = 0; i < opts.length; i++) if (opts[i].ok) return opts[i];
    return null;
  }
  var WORD_RE = /^([^A-Za-z]*)([A-Za-z][A-Za-z'’]*?)([^A-Za-z]*)$/;
  function keyOf(raw) { var m = WORD_RE.exec(raw); return m ? m[2].toLowerCase().replace(/['’]/g, '') : ''; }
  function wordUnit(raw, picks, icons) {
    var icon = /^([^\w\[]*)\[icon:([a-z-]+\/[a-z0-9-]+)\]([^\w\]]*)$/i.exec(raw);
    if (icon && icons[icon[2].toLowerCase()]) return { raw: raw, parts: [
      icon[1] && { k: 'txt', s: icon[1], glue: 1 }, { k: 'pic', image: icons[icon[2].toLowerCase()] }, icon[3] && { k: 'txt', s: icon[3], glue: 1 }
    ].filter(Boolean) };
    var m = WORD_RE.exec(raw), parts = null;
    if (m) {
      var opt = chosen(keyOf(raw), picks);
      if (opt) {
        parts = opt.parts.map(function (p) { return { k: p.k, id: p.id, s: p.s }; });
        if (m[1]) parts.unshift({ k: 'txt', s: m[1], glue: 1 });
        if (m[3]) parts.push({ k: 'txt', s: m[3], glue: 1 });
      }
    }
    return { raw: raw, parts: parts || [{ k: 'txt', s: raw }] };
  }

  /* ============================== Letters ============================== */
  var FONTS = { 'Fredoka': 700, 'Baloo 2': 800, 'Lilita One': 400, 'Titan One': 400, 'Nunito': 900, 'Archivo Black': 400, 'Chewy': 400, 'Patrick Hand': 400 };
  var FONT_NAMES = Object.keys(FONTS);
  var mctx = null, capCache = {};
  function measurer() { if (!mctx) mctx = W.canvas(8, 8).getContext('2d'); return mctx; }
  function upper(s) { return String(s == null ? '' : s).toUpperCase(); }
  function letters(s) { return Array.from(String(s)); }
  function one(s, max) { return String(s == null ? '' : s).replace(/\s+/g, ' ').trim().slice(0, max || 400); }

  /* Everything a drawing needs to know about the look: colours that are sure to read, the font, a text measurer. */
  function styleOf(spec) {
    var fc = W.face(spec.font, FONTS, 'Fredoka', 'heavy'), fam = fc.family, wt = fc.w, look = spec.card, surface = null;
    if (look === 'card') surface = spec.paper; else if (look === 'sticky') surface = spec.note; else if (look === 'chalk') surface = spec.board; else if (spec.bgOn) surface = spec.bg;
    var ink = spec.ink, accent = spec.accent;
    if (surface) {
      var light = W.lum(surface) > 0.3;
      if (W.contrast(ink, surface) < 3.2) ink = light ? '#1F2430' : '#FBF7EC';
      if (look === 'chalk' && !light) accent = W.lighten(accent, 0.3);
      if (W.contrast(accent, surface) < 2) accent = light ? W.darken(accent, 0.4) : W.lighten(accent, 0.6);
    }
    var S = { fam: fam, wt: wt, ink: ink, accent: accent, surface: surface, muted: surface ? W.mix(ink, surface, 0.45) : W.mix(ink, '#8A8A8A', 0.5) };
    S.pic = { ink: ink, look: spec.picLook === 'mono' || spec.picLook === 'line' ? spec.picLook : 'colour', accent: accent, hollow: surface || '#FFFFFF' };
    S.font = function (px) { return W.css(px, fam, wt); };
    var x = measurer(), ck = fam + '|' + wt;
    x.font = S.font(F);
    if (!capCache[ck]) { var mh = x.measureText('H'); capCache[ck] = mh.actualBoundingBoxAscent > 20 ? mh.actualBoundingBoxAscent : 70; }
    S.cap = capCache[ck];
    S.mt = function (str, size) {
      x.font = S.font(F);
      var m = x.measureText(str), k = size / F, a = m.actualBoundingBoxAscent || 0, d = m.actualBoundingBoxDescent || 0;
      return { w: m.width * k, cap: S.cap * k, asc: (a > S.cap * 1.1 ? a : S.cap) * k, desc: (d > 3 ? d : 0) * k };
    };
    return S;
  }

  /* A small drawing board for the position puzzles: things are placed in any coordinates, the board keeps their box. */
  function Stage(S) { this.S = S; this.ops = []; this.x0 = 1e9; this.y0 = 1e9; this.x1 = -1e9; this.y1 = -1e9; }
  var SP = Stage.prototype;
  SP.grow = function (a, b, c, d) { if (a < this.x0) this.x0 = a; if (b < this.y0) this.y0 = b; if (c > this.x1) this.x1 = c; if (d > this.y1) this.y1 = d; };
  /* text centred on cx with its baseline on y. o: { col, sx (stretch), mirror, rot (degrees), base (turn about the baseline point) } */
  SP.text = function (str, cx, y, size, o) {
    o = o || {};
    var S = this.S, m = S.mt(str, size), sx = o.sx || 1, hw = m.w * sx / 2, rot = (o.rot || 0) * Math.PI / 180, py = o.base ? 0 : -m.cap / 2, me = this;
    if (rot) {
      var cs = Math.cos(rot), sn = Math.sin(rot);
      [[-hw, -m.asc], [hw, -m.asc], [hw, m.desc], [-hw, m.desc]].forEach(function (q) {
        var dx = q[0], dy = q[1] - py, rx = cx + dx * cs - dy * sn, ry = y + py + dx * sn + dy * cs;
        me.grow(rx, ry, rx, ry);
      });
    } else this.grow(cx - hw, y - m.asc, cx + hw, y + m.desc);
    this.ops.push(function (x) {
      x.save(); x.translate(cx, y);
      if (rot) { x.translate(0, py); x.rotate(rot); x.translate(0, -py); }
      x.scale(sx * (o.mirror ? -1 : 1), 1);
      x.font = S.font(size); x.textAlign = 'center'; x.textBaseline = 'alphabetic'; x.fillStyle = o.col || S.ink;
      x.fillText(str, 0, 0);
      x.restore();
    });
    return m;
  };
  SP.line = function (pts, lw, col, dash) {
    var me = this;
    pts.forEach(function (q) { me.grow(q[0] - lw / 2, q[1] - lw / 2, q[0] + lw / 2, q[1] + lw / 2); });
    this.ops.push(function (x) {
      x.save(); x.beginPath();
      pts.forEach(function (q, i) { if (i) x.lineTo(q[0], q[1]); else x.moveTo(q[0], q[1]); });
      x.lineWidth = lw; x.strokeStyle = col; x.lineCap = 'round'; x.lineJoin = 'round'; if (dash) x.setLineDash(dash);
      x.stroke(); x.restore();
    });
  };
  SP.rect = function (rx, ry, w, h, r, lw, col) {
    this.grow(rx - lw / 2, ry - lw / 2, rx + w + lw / 2, ry + h + lw / 2);
    this.ops.push(function (x) { x.save(); x.lineWidth = lw; x.strokeStyle = col; x.lineJoin = 'round'; x.stroke(new Path2D(RR(rx, ry, w, h, r))); x.restore(); });
  };
  SP.ring = function (cx, cy, r, lw, col, dash) {
    this.grow(cx - r - lw / 2, cy - r - lw / 2, cx + r + lw / 2, cy + r + lw / 2);
    this.ops.push(function (x) { x.save(); x.beginPath(); x.arc(cx, cy, r, 0, TAU); x.lineWidth = lw; x.strokeStyle = col; x.lineCap = 'round'; if (dash) x.setLineDash(dash); x.stroke(); x.restore(); });
  };
  /* words wrapped to a few centred lines; returns { bottom, w } */
  SP.block = function (str, cx, top, size, col, maxChars) {
    var S = this.S, lines = wrapChars(str, maxChars || 16), cap = S.cap * size / F, pitch = cap + 0.3 * size, w = 0, me = this, bottom = top;
    lines.forEach(function (ln, i) { var m = me.text(ln, cx, top + cap + i * pitch, size, { col: col }); if (m.w > w) w = m.w; bottom = top + cap + i * pitch + m.desc; });
    return { bottom: bottom, w: w };
  };
  SP.pad = function (w, h) { var cx = (this.x0 + this.x1) / 2, cy = (this.y0 + this.y1) / 2; this.grow(cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2); };
  SP.done = function () {
    var me = this;
    if (this.x1 < this.x0) this.grow(0, 0, F, F);
    return { w: this.x1 - this.x0, h: this.y1 - this.y0, draw: function (x, ox, oy) { x.save(); x.translate(ox - me.x0, oy - me.y0); me.ops.forEach(function (f) { f(x); }); x.restore(); } };
  };
  function wrapChars(str, max) {
    var out = [], cur = '';
    String(str).split(' ').forEach(function (w) {
      if (!cur) cur = w; else if ((cur + ' ' + w).length <= max) cur += ' ' + w; else { out.push(cur); cur = w; }
    });
    if (cur) out.push(cur);
    return out.length ? out : [''];
  }
  function placeholder(S) { var st = new Stage(S); st.text('?', 0, 0, 1.8 * F, { col: S.muted }); st.pad(2.6 * F, 1.6 * F); return st.done(); }

  /* ============================== Pictures mode ============================== */
  function picturesScene(spec, S, icons) {
    var cap = S.cap, PS = cap * 1.62, join = spec.join, picks = pickMap(spec.picks), mt = S.mt;
    var rows = String(spec.text).split('\n').map(function (ln) { return ln.split(/\s+/).filter(Boolean).slice(0, 80).map(function (raw) { return wordUnit(raw, picks, icons); }); }).filter(function (r) { return r.length; });
    if (!rows.length) return placeholder(S);
    var anyPic = false, plusW = 0.34 * F, plusGap = 0.17 * F;
    function sepIn(a, b) {
      if (a.glue || b.glue) return { w: 0.02 * F, plus: false };
      if (join === 'tight') return { w: (a.k === 'pic' || b.k === 'pic') ? 0.12 * F : 0.04 * F, plus: false };
      return { w: plusW + plusGap * 2, plus: true };
    }
    var sepOut = join === 'all' ? { w: plusW + 0.26 * F * 2, plus: true } : { w: 0.58 * F, plus: false };
    rows.forEach(function (row) {
      row.forEach(function (u) {
        u.w = 0;
        u.parts.forEach(function (p, i) {
          if (p.k === 'pic') { p.w = PS; anyPic = true; } else { p.t = p.k === 'txt' ? upper(p.s) : p.s; p.w = mt(p.t, F).w; }
          if (i) { p.sep = sepIn(u.parts[i - 1], p); u.w += p.sep.w; }
          u.w += p.w;
        });
      });
    });
    var LH = anyPic ? PS : cap * 1.12, gapY = anyPic ? 0.2 * F : 0.34 * F;
    function wrap(maxW) {
      var lines = [];
      rows.forEach(function (row) {
        var cur = null;
        row.forEach(function (u) {
          if (cur && cur.w + sepOut.w + u.w <= maxW) { cur.units.push(u); cur.w += sepOut.w + u.w; }
          else { cur = { units: [u], w: u.w }; lines.push(cur); }
        });
      });
      var w = 0;
      lines.forEach(function (l) { if (l.w > w) w = l.w; });
      return { lines: lines, w: w, h: lines.length * LH + (lines.length - 1) * gapY };
    }
    var total = 0, widest = 0, count = 0;
    rows.forEach(function (row) { row.forEach(function (u) { total += u.w + sepOut.w; if (u.w > widest) widest = u.w; count++; }); });
    var target = spec.card === 'sticky' ? 1.25 : 1.9, best = null, bestCost = 1e9, k, lay, cost;
    for (k = 1; k <= Math.min(count, 12); k++) {
      lay = wrap(Math.max(widest, total / k * 1.06) + 1);
      cost = Math.abs(Math.log(lay.w / lay.h / target)) + lay.lines.length * 0.02;
      if (cost < bestCost - 1e-6) { bestCost = cost; best = lay; }
    }
    var plusLW = 0.105 * F;
    function plus(x, cx, cy) {
      var a = plusW / 2 - plusLW / 2;
      x.save(); x.strokeStyle = S.muted; x.lineWidth = plusLW; x.lineCap = 'round';
      x.beginPath(); x.moveTo(cx - a, cy); x.lineTo(cx + a, cy); x.moveTo(cx, cy - a); x.lineTo(cx, cy + a); x.stroke(); x.restore();
    }
    return {
      w: best.w, h: best.h,
      draw: function (x, ox, oy) {
        x.save(); x.textAlign = 'left'; x.textBaseline = 'alphabetic'; x.font = S.font(F);
        best.lines.forEach(function (ln, li) {
          var cx = ox + (best.w - ln.w) / 2, mid = oy + li * (LH + gapY) + LH / 2, base = mid + cap / 2;
          ln.units.forEach(function (u, ui) {
            if (ui) { if (sepOut.plus) plus(x, cx + sepOut.w / 2, mid); cx += sepOut.w; }
            u.parts.forEach(function (p) {
              if (p.sep) { if (p.sep.plus) plus(x, cx + p.sep.w / 2, mid); cx += p.sep.w; }
              if (p.image) x.drawImage(p.image, cx, mid - PS / 2, PS, PS);
              else if (p.k === 'pic') drawPic(x, p.id, cx, mid - PS / 2, PS, S.pic);
              else { x.fillStyle = p.k === 'sym' ? S.accent : S.ink; x.fillText(p.t, cx, base); }
              cx += p.w;
            });
          });
        });
        x.restore();
      }
    };
  }

  /* ============================== Position mode ============================== */
  var LAYOUTS = [['over', 'Over and under'], ['inside', 'Inside'], ['repeated', 'Repeated'], ['bigsmall', 'Big and small'], ['split', 'Split'], ['backwards', 'Backwards'],
    ['updown', 'Up and down'], ['crossed', 'Crossed'], ['between', 'Between'], ['around', 'Around'], ['missing', 'Missing letter'], ['stretched', 'Stretched']];
  /* [label for the main word, label for the second word or '' when the layout has none] */
  var SLOTS = {
    over: ['Word above the line', 'Word below the line'], inside: ['Outer word', 'Word inside it'], repeated: ['Word to repeat', 'Word at the end'],
    bigsmall: ['Word', 'Word before it'], split: ['Word to split', ''], backwards: ['Word', ''], updown: ['Word', ''], crossed: ['Word going across', 'Word going down'],
    between: ['Word in the middle', 'Word above and below'], around: ['Words round the ring', 'Word in the middle'], missing: ['Word', ''], stretched: ['Word', '']
  };
  function positionScene(spec, S) {
    var cap = S.cap, st = new Stage(S), A = upper(one(spec.text, 160)), B = upper(one(spec.text2, 80)), L = SLOTS[spec.layout] ? spec.layout : 'over';
    var amt = W.clamp(W.num(spec.amount, 50), 0, 100) / 100, ink = S.ink, acc = S.accent, lw = 0.09 * F, mt = S.mt, i, m;
    if (!SLOTS[L][1]) B = '';
    if (!A && !B) return placeholder(S);
    if (!A && L !== 'inside') { A = B; B = ''; }
    if (L === 'over') {
      var a = st.block(A, 0, 0, F, ink, 16), ly = a.bottom + 0.3 * F, b = B ? st.block(B, 0, ly + 0.3 * F, F, ink, 16) : { w: 0 };
      var hw = Math.max(a.w, b.w) / 2 + 0.3 * F;
      st.line([[-hw, ly], [hw, ly]], lw, acc);
    } else if (L === 'inside') {
      if (A && B) {
        var la = letters(A), cut = Math.ceil(la.length / 2), sp = A.indexOf(' ');
        if (sp > 0) { var bestD = 1e9; la.forEach(function (c, j) { if (c === ' ' && Math.abs(j - la.length / 2) < bestD) { bestD = Math.abs(j - la.length / 2); cut = j; } }); }
        var A1 = la.slice(0, cut).join('').trim(), A2 = la.slice(cut).join('').trim(), g = 0.2 * F;
        var m1 = mt(A1, F), mb = mt(B, F), m2 = mt(A2, F), tw = m1.w + mb.w + m2.w + g * (A2 ? 2 : 1), x = -tw / 2;
        st.text(A1, x + m1.w / 2, 0, F, { col: ink }); x += m1.w + g;
        st.text(B, x + mb.w / 2, 0, F, { col: acc }); x += mb.w + g;
        if (A2) st.text(A2, x + m2.w / 2, 0, F, { col: ink });
      } else {
        m = st.text(A || B, 0, 0, F, { col: ink });
        st.rect(-m.w / 2 - 0.45 * F, -cap - 0.4 * F, m.w + 0.9 * F, cap + 0.8 * F, 0.16 * F, lw, acc);
      }
    } else if (L === 'repeated') {
      var n = Math.round(W.clamp(W.num(spec.count, 4), 2, 12)), gx = 0.5 * F, rowH = cap + 0.3 * F, cols = 1, bc = 1e9, c, rws;
      m = mt(A, F);
      for (c = 1; c <= n; c++) { rws = Math.ceil(n / c); var cst = Math.abs(Math.log((c * m.w + (c - 1) * gx) / (rws * rowH) / 1.25)); if (cst < bc - 1e-6) { bc = cst; cols = c; } }
      rws = Math.ceil(n / cols);
      for (i = 0; i < n; i++) {
        var r = Math.floor(i / cols), inRow = r === rws - 1 ? n - r * cols : cols, cc = i - r * cols;
        st.text(A, (cc - (inRow - 1) / 2) * (m.w + gx), r * rowH, F, { col: ink });
      }
      if (B) st.text(B, 0, rws * rowH, F, { col: acc });
    } else if (L === 'bigsmall') {
      var sz = spec.size, x0 = 0;
      if (B) { m = mt(B, F); st.text(B, m.w / 2, 0, F, { col: ink }); x0 = m.w + 0.34 * F; }
      if (sz === 'grow' || sz === 'shrink') {
        var ls = letters(A), nl = ls.length;
        ls.forEach(function (ch, j) {
          var t = nl > 1 ? j / (nl - 1) : 1;
          if (sz === 'shrink') t = 1 - t;
          var s = F * (0.5 + t * (1 + 1.5 * amt));
          if (ch === ' ') { x0 += 0.3 * s; return; }
          var mm = mt(ch, s);
          st.text(ch, x0 + mm.w / 2, 0, s, { col: ink });
          x0 += mm.w + 0.05 * s;
        });
      } else {
        var big = sz !== 'small', s2 = big ? F * (1.9 + 1.4 * amt) : F * (0.5 - 0.34 * amt);
        m = mt(A, s2);
        st.text(A, x0 + m.w / 2, 0, s2, { col: B ? acc : ink });
        if (!big && !B) st.pad(4.2 * F, 2.4 * F);
      }
    } else if (L === 'split') {
      var lt = letters(A), nn = lt.length, pos = Math.round(W.num(spec.pos, 0)), kk = pos > 0 ? W.clamp(pos, 1, Math.max(1, nn - 1)) : Math.ceil(nn / 2);
      var S1 = lt.slice(0, kk).join('').trim(), S2 = lt.slice(kk).join('').trim(), gap = F * (0.7 + 1.5 * amt), p1 = mt(S1, F), p2 = mt(S2, F), pts = [];
      st.text(S1, -gap / 2 - p1.w / 2, 0, F, { col: ink });
      if (S2) st.text(S2, gap / 2 + p2.w / 2, 0, F, { col: ink });
      for (i = 0; i <= 6; i++) pts.push([(i % 2 ? 1 : -1) * 0.12 * F, -cap - 0.3 * F + i * (cap + 0.6 * F) / 6]);
      st.line(pts, 0.07 * F, acc);
    } else if (L === 'backwards') {
      if (spec.back === 'mirror') st.text(A, 0, 0, F, { col: ink, mirror: true });
      else st.text(letters(A).reverse().join(''), 0, 0, F, { col: ink });
    } else if (L === 'updown') {
      var words = A.split(' ').filter(Boolean), up = spec.dir !== 'down', pitch = cap + 0.26 * F, maxN = 0, xx = 0;
      words.forEach(function (w) { maxN = Math.max(maxN, letters(w).length); });
      words.forEach(function (w) {
        var ws = letters(w), colW = 0;
        ws.forEach(function (ch) { colW = Math.max(colW, mt(ch, F).w); });
        ws.forEach(function (ch, j) { st.text(ch, xx + colW / 2, (up ? maxN - 1 - j : j) * pitch, F, { col: ink }); });
        xx += colW + 0.55 * F;
      });
    } else if (L === 'crossed') {
      var ca = letters(A.replace(/ /g, '')), cb = B ? letters(B.replace(/ /g, '')) : ca.slice(), i0 = -1, j0 = -1, bd = 1e9, shared = true, cell = cap + 0.26 * F;
      ca.forEach(function (ch, ii) { cb.forEach(function (c2, jj) { var d = Math.abs(ii - (ca.length - 1) / 2) + Math.abs(jj - (cb.length - 1) / 2); if (ch === c2 && d < bd - 1e-6) { bd = d; i0 = ii; j0 = jj; } }); });
      if (i0 < 0) { shared = false; i0 = Math.ceil(ca.length / 2); ca.splice(i0, 0, null); j0 = Math.floor(cb.length / 2); }
      ca.concat(cb).forEach(function (ch) { if (ch) cell = Math.max(cell, mt(ch, F).w + 0.14 * F); });
      ca.forEach(function (ch, ii) { if (ch && ii !== i0) st.text(ch, (ii - i0) * cell, cap / 2, F, { col: ink }); });
      cb.forEach(function (ch, jj) { st.text(ch, 0, (jj - j0) * cell + cap / 2, F, { col: jj === j0 && shared ? ink : acc }); });
    } else if (L === 'between') {
      if (B) {
        var ph = cap + 0.34 * F;
        st.text(B, 0, 0, F, { col: ink }); st.text(A, 0, ph, F, { col: acc }); st.text(B, 0, 2 * ph, F, { col: ink });
      } else {
        m = st.text(A, 0, 0, F, { col: ink });
        var half = m.w / 2 + 0.5 * F;
        [-cap - 0.3 * F, -cap - 0.66 * F, 0.3 * F, 0.66 * F].forEach(function (yy) { st.line([[-half, yy], [half, yy]], 0.06 * F, acc); });
      }
    } else if (L === 'around') {
      var chs = letters(A), adv = chs.map(function (ch) { return ch === ' ' ? 0.42 * F : mt(ch, F).w + 0.1 * F; }), tot = 0;
      adv.forEach(function (v) { tot += v; });
      var rad = Math.max(0.95 * F, tot * 1.14 / TAU), spread = Math.min(1.9, TAU * rad * 0.88 / tot), arc = tot * spread, start = -Math.PI / 2 - arc / (2 * rad), at = 0;
      chs.forEach(function (ch, j) {
        var th = start + (at + adv[j] * spread / 2) / rad;
        at += adv[j] * spread;
        if (ch !== ' ') st.text(ch, rad * Math.cos(th), rad * Math.sin(th), F, { col: ink, rot: th * 180 / Math.PI + 90, base: true });
      });
      st.ring(0, 0, rad - 0.3 * F, 0.055 * F, acc, [0.01 * F, 0.17 * F]);
      if (B) { m = mt(B, F); var sb = Math.min(F, F * (rad - 0.55 * F) * 1.7 / m.w); st.text(B, 0, cap * sb / F / 2, sb, { col: acc }); }
    } else if (L === 'missing') {
      var ml = letters(A), idx = [], q;
      ml.forEach(function (ch, j) { if (ch !== ' ') idx.push(j); });
      q = Math.round(W.num(spec.pos, 0));
      var tg = idx[(q > 0 ? W.clamp(q, 1, idx.length) : Math.ceil(idx.length / 2)) - 1] || 0;
      var M1 = ml.slice(0, tg).join(''), M2 = ml.slice(tg + 1).join(''), w1 = M1 ? mt(M1, F).w : 0, w2 = M2 ? mt(M2, F).w : 0, bw = Math.max(mt(ml[tg] || 'O', F).w, 0.5 * F), gg = 0.1 * F;
      var mx = -(w1 + w2 + bw + gg * 2) / 2;
      if (M1) st.text(M1, mx + w1 / 2, 0, F, { col: ink });
      mx += w1 + gg;
      st.line([[mx + 0.04 * F, 0.02 * F], [mx + bw - 0.04 * F, 0.02 * F]], 0.1 * F, acc);
      mx += bw + gg;
      if (M2) st.text(M2, mx + w2 / 2, 0, F, { col: ink });
      st.grow(0, -cap, 0, 0);
    } else {
      st.text(A, 0, 0, F, { col: ink, sx: 1.6 + 2.6 * amt });
    }
    return st.done();
  }

  /* ============================== The card ============================== */
  function answerOf(spec) {
    var a = one(spec.answer, 160);
    if (!a && spec.mode !== 'position') a = one(String(spec.text).replace(ICON_TOKEN, function (_, style, name) { return name.replace(/-/g, ' '); }), 160);
    return a;
  }
  function render(spec, env) {
    var S0 = W.face(spec.font, FONTS, 'Fredoka', 'heavy'), S;
    return W.font(S0.family, S0.w).then(function () {
      S = styleOf(spec);
      return spec.mode !== 'position' ? loadRebusIcons(spec.text, S.ink) : {};
    }).then(function (icons) {
      var scene = spec.mode === 'position' ? positionScene(spec, S) : picturesScene(spec, S, icons), look = spec.card, cap = S.cap, rnd = W.rng(W.num(spec.seed, 7));
      var title = spec.titleOn ? one(spec.title, 80) : '', ans = spec.answerOn ? answerOf(spec) : '';
      var cw = Math.max(scene.w, 2.2 * F), tS = 0, tM = null, aS = 0, aM = null, lim;
      if (title) {
        tS = 0.4 * F; tM = S.mt(title, tS); lim = Math.max(scene.w, 4.6 * F);
        if (tM.w > lim) { tS = Math.max(0.2 * F, tS * lim / tM.w); tM = S.mt(title, tS); }
        cw = Math.max(cw, tM.w);
      }
      if (ans) {
        ans = 'Answer: ' + ans;
        aS = 0.27 * F; aM = S.mt(ans, aS); lim = Math.max(cw, 4.6 * F);
        if (aM.w > lim) { aS = Math.max(0.13 * F, aS * lim / aM.w); aM = S.mt(ans, aS); }
        cw = Math.max(cw, aM.w);
      }
      var tH = title ? tM.cap + 0.24 * F + 0.42 * F : 0, aH = ans ? aM.cap + aM.desc + 0.5 * F : 0, ih = tH + scene.h + aH;
      var plain = look !== 'card' && look !== 'sticky' && look !== 'chalk';
      var frame = look === 'chalk' ? 0.24 * F : 0;
      var pad = plain ? (spec.bgOn ? 0.8 * F : 0.14 * F) : look === 'card' ? 0.95 * F : look === 'sticky' ? 0.8 * F : 0.8 * F + frame;
      var cardW = cw + pad * 2, cardH = ih + pad * 2 + (look === 'sticky' ? 0.2 * F : 0);
      if (look === 'sticky') { if (cardW / cardH > 1.3) cardH = cardW / 1.3; if (cardH / cardW > 1.15) cardW = cardH / 1.15; }
      else if (!plain || spec.bgOn) { if (cardW / cardH > 2.3) cardH = cardW / 2.3; if (cardH / cardW > 1.6) cardW = cardH / 1.6; }
      var tilt = look === 'sticky' ? (rnd() < 0.5 ? -1 : 1) * (1.4 + rnd() * 1.4) : 0;
      var mar = plain ? 0 : (look === 'sticky' ? 0.36 * F + 0.03 * Math.max(cardW, cardH) : 0.3 * F) + (spec.bgOn ? 0.4 * F : 0);
      var totW = cardW + mar * 2, totH = cardH + mar * 2, s = env.size / Math.max(totW, totH);
      var cv = W.canvas(totW * s, totH * s), x = cv.getContext('2d');
      x.scale(cv.width / totW, cv.height / totH);
      x.lineJoin = 'round'; x.lineCap = 'round';
      if (spec.bgOn) { x.fillStyle = spec.bg; x.fillRect(0, 0, totW, totH); }
      x.save();
      x.translate(mar, mar);
      function shadow(blur, dy, a) { x.shadowColor = 'rgba(30,20,10,' + a + ')'; x.shadowBlur = blur * s; x.shadowOffsetY = dy * s; }
      if (look === 'card') {
        x.save(); shadow(0.3 * F, 0.1 * F, 0.22); x.fillStyle = spec.paper; x.fill(new Path2D(RR(0, 0, cardW, cardH, 0.42 * F))); x.restore();
        x.lineWidth = 0.1 * F; x.strokeStyle = S.accent; x.stroke(new Path2D(RR(0.21 * F, 0.21 * F, cardW - 0.42 * F, cardH - 0.42 * F, 0.24 * F)));
      } else if (look === 'sticky') {
        x.translate(cardW / 2, cardH / 2); x.rotate(tilt * Math.PI / 180); x.translate(-cardW / 2, -cardH / 2);
        var fold = 0.55 * F, note = new Path2D('M0 0H' + cardW + 'V' + (cardH - fold) + 'L' + (cardW - fold) + ' ' + cardH + 'H0Z');
        x.save(); shadow(0.3 * F, 0.14 * F, 0.26); x.fillStyle = spec.note; x.fill(note); x.restore();
        var gr = x.createLinearGradient(0, cardH * 0.55, 0, cardH);
        gr.addColorStop(0, W.alpha(W.darken(spec.note, 0.5), 0)); gr.addColorStop(1, W.alpha(W.darken(spec.note, 0.5), 0.13));
        x.fillStyle = gr; x.fill(note);
        x.fillStyle = W.darken(spec.note, 0.16);
        x.fill(new Path2D('M' + (cardW - fold) + ' ' + cardH + 'L' + (cardW - fold * 0.86) + ' ' + (cardH - fold * 0.86) + 'L' + cardW + ' ' + (cardH - fold) + 'Z'));
        x.save(); x.translate(cardW / 2, 0.02 * F); x.rotate(-tilt * 1.6 * Math.PI / 180);
        x.fillStyle = spec.bgOn && W.lum(spec.bg) > 0.8 ? 'rgba(120,130,150,0.28)' : 'rgba(255,255,255,0.6)';
        x.fillRect(-0.85 * F, -0.2 * F, 1.7 * F, 0.44 * F);
        x.restore();
      } else if (look === 'chalk') {
        var wood = '#A9774A';
        x.save(); shadow(0.3 * F, 0.1 * F, 0.28); x.fillStyle = wood; x.fill(new Path2D(RR(0, 0, cardW, cardH, 0.2 * F))); x.restore();
        x.lineWidth = 0.04 * F; x.strokeStyle = W.lighten(wood, 0.25); x.stroke(new Path2D(RR(0.06 * F, 0.06 * F, cardW - 0.12 * F, cardH - 0.12 * F, 0.16 * F)));
        var board = new Path2D(RR(frame, frame, cardW - frame * 2, cardH - frame * 2, 0.07 * F));
        x.fillStyle = spec.board; x.fill(board);
        x.save(); x.clip(board);
        var dust = W.lum(spec.board) > 0.3 ? '#000000' : '#FFFFFF', d, dx, dy, dr, rg;
        for (d = 0; d < 9; d++) {
          dx = rnd() * cardW; dy = rnd() * cardH; dr = (0.9 + rnd() * 1.6) * F;
          rg = x.createRadialGradient(dx, dy, 0, dx, dy, dr);
          rg.addColorStop(0, W.alpha(dust, 0.075)); rg.addColorStop(1, W.alpha(dust, 0));
          x.fillStyle = rg; x.fillRect(dx - dr, dy - dr, dr * 2, dr * 2);
        }
        x.strokeStyle = W.alpha(dust, 0.035); x.lineWidth = 0.5 * F;
        for (d = 0; d < 4; d++) { dx = rnd() * cardW; dy = rnd() * cardH; x.beginPath(); x.moveTo(dx - 1.6 * F, dy + 0.3 * F); x.lineTo(dx + 1.6 * F, dy - 0.3 * F); x.stroke(); }
        x.restore();
        x.lineWidth = 0.035 * F; x.strokeStyle = 'rgba(0,0,0,0.3)'; x.stroke(board);
      }
      var cx = cardW / 2, y = (cardH - ih) / 2 + (look === 'sticky' ? 0.1 * F : 0);
      x.textBaseline = 'alphabetic'; x.textAlign = 'center';
      if (title) {
        x.font = S.font(tS); x.fillStyle = S.ink; x.fillText(title, cx, y + tM.cap);
        var uw = Math.min(tM.w * 0.5, 1.1 * F), uy = y + tM.cap + 0.22 * F;
        x.beginPath(); x.moveTo(cx - uw / 2, uy); x.quadraticCurveTo(cx - uw / 4, uy - 0.07 * F, cx, uy); x.quadraticCurveTo(cx + uw / 4, uy + 0.07 * F, cx + uw / 2, uy);
        x.lineWidth = 0.06 * F; x.strokeStyle = S.accent; x.stroke();
      }
      scene.draw(x, cx - scene.w / 2, y + tH);
      if (ans) {
        var ay = y + tH + scene.h + 0.5 * F + aM.cap;
        x.save(); x.font = S.font(aS); x.fillStyle = S.muted; x.textAlign = 'center';
        if (spec.answerFlip) { x.translate(cx, ay - aM.cap / 2 + aM.desc / 2); x.rotate(Math.PI); x.fillText(ans, 0, aM.cap / 2 - aM.desc / 2); }
        else x.fillText(ans, cx, ay);
        x.restore();
      }
      x.restore();
      return cv;
    });
  }

  /* ============================== The "Picture swaps" control ============================== */
  function describe(opt) {
    if (!opt) return 'plain letters';
    return opt.parts.map(function (p) { return p.k === 'pic' ? (PIC_NAME[p.id] || p.id) : upper(p.s); }).join(' + ');
  }
  function mountPicks(host, api) {
    var box = doc.createElement('div');
    box.style.cssText = 'display:grid;gap:8px';
    host.appendChild(box);
    function btn(label, onClick, off) {
      var b = doc.createElement('button');
      b.type = 'button'; b.textContent = label; b.disabled = !!off;
      b.style.cssText = 'font:inherit;font-size:13px;font-weight:600;padding:6px 10px;border-radius:8px;border:1px solid var(--line,rgba(0,0,0,.15));background:var(--surface,#fff);color:var(--ink,#17131f);cursor:pointer;white-space:nowrap' + (off ? ';opacity:.45;cursor:default' : '');
      b.addEventListener('click', onClick);
      return b;
    }
    function setPick(spec, key, sig) {
      var list = (Array.isArray(spec.picks) ? spec.picks : []).filter(function (p) { return typeof p === 'string' && p.indexOf(key + '=') !== 0; });
      if (sig != null) list.push(key + '=' + sig);
      api.set({ picks: list.slice(-200) }, true);
    }
    function thumb(opt, key) {
      var c = doc.createElement('canvas'), h = 34, dpr = Math.min(2, window.devicePixelRatio || 1), parts = opt ? opt.parts : [{ k: 'txt', s: key }], w = 0, x = c.getContext('2d'), col = '#1F2937';
      try { col = getComputedStyle(host).color || col; } catch (e) { /* keep the default */ }
      x.font = '700 17px system-ui, sans-serif';
      parts.forEach(function (p) { p._w = p.k === 'pic' ? 30 : x.measureText(upper(p.s)).width; w += p._w + 5; });
      c.width = Math.ceil((w + 3) * dpr); c.height = h * dpr; c.style.cssText = 'width:' + Math.ceil(w + 3) + 'px;height:' + h + 'px;flex:none';
      c.setAttribute('role', 'img'); c.setAttribute('aria-label', describe(opt));
      x.scale(dpr, dpr); x.font = '700 17px system-ui, sans-serif'; x.textBaseline = 'middle';
      var cx = 2;
      parts.forEach(function (p) {
        if (p.k === 'pic') drawPic(x, p.id, cx, 2, 30, { ink: col });
        else { x.fillStyle = col; x.globalAlpha = p.k === 'sym' ? 1 : 0.75; x.fillText(upper(p.s), cx, h / 2 + 1); x.globalAlpha = 1; }
        cx += p._w + 5;
      });
      return c;
    }
    function update(spec) {
      box.textContent = '';
      var picks = pickMap(spec.picks), seen = {}, rows = 0;
      String(spec.text || '').split(/\s+/).forEach(function (raw) {
        var key = keyOf(raw);
        if (!key || seen[key] || rows >= 16) return;
        seen[key] = 1;
        var opts = optionsFor(key);
        if (!opts.length) return;
        rows++;
        var cur = chosen(key, picks), row = doc.createElement('div'), info = doc.createElement('div'), name = doc.createElement('div'), sub = doc.createElement('div'), acts = doc.createElement('div');
        row.style.cssText = 'display:flex;align-items:center;gap:10px;flex-wrap:wrap;padding:8px 10px;border:1px solid var(--line,rgba(0,0,0,.12));border-radius:12px';
        info.style.cssText = 'flex:1 1 90px;min-width:0';
        name.style.cssText = 'font-weight:700;font-size:14px;overflow:hidden;text-overflow:ellipsis';
        sub.style.cssText = 'font-size:12px;color:var(--muted,#6b6675)';
        acts.style.cssText = 'display:flex;gap:6px;flex-wrap:wrap';
        name.textContent = key; sub.textContent = describe(cur);
        info.appendChild(name); info.appendChild(sub);
        acts.appendChild(btn('Next idea', function () {
          var at = cur ? opts.indexOf(cur) : opts.length, next = (at + 1) % (opts.length + 1);
          setPick(api.spec(), key, next === opts.length ? '-' : opts[next].sig);
        }));
        acts.appendChild(btn('Plain letters', function () { setPick(api.spec(), key, '-'); }, !cur));
        row.appendChild(thumb(cur, key)); row.appendChild(info); row.appendChild(acts);
        box.appendChild(row);
      });
      if (!rows) {
        var note = doc.createElement('div');
        note.style.cssText = 'font-size:13px;color:var(--muted,#6b6675)';
        note.textContent = 'No pictures for these words yet. Try words like love, you, bee, star, tea, for or to.';
        box.appendChild(note);
      }
    }
    update(api.spec());
    return { update: update, destroy: function () { if (box.parentNode) box.parentNode.removeChild(box); } };
  }

  /* ============================== Looks ============================== */
  function theme(ink, accent, paper, note, board, bg) { return { ink: ink, accent: accent, paper: paper, note: note, board: board, bg: bg }; }
  var THEMES = [
    theme('#1F2937', '#EF4444', '#FFFFFF', '#FDE68A', '#254D3C', '#FDE7C8'),
    theme('#0F2A4A', '#0EA5E9', '#F7FBFF', '#BAE6FD', '#1E3A5F', '#DBEAFE'),
    theme('#3B0A45', '#DB2777', '#FFF7FB', '#FBCFE8', '#3B1D4A', '#FCE7F3'),
    theme('#1B3A2B', '#16A34A', '#FBFFF7', '#BBF7D0', '#1F4D3A', '#DCFCE7'),
    theme('#3A2A05', '#F59E0B', '#FFFDF5', '#FEF08A', '#2B2B2B', '#FEF3C7'),
    theme('#2E1065', '#7C3AED', '#FBF9FF', '#DDD6FE', '#2E2A4F', '#EDE9FE'),
    theme('#111827', '#F97316', '#FFFFFF', '#FED7AA', '#1F2937', '#FFEDD5'),
    theme('#134E4A', '#0D9488', '#F5FFFD', '#99F6E4', '#134E4A', '#CCFBF1')
  ];
  function look(i, card, more) { return Object.assign({}, THEMES[i], { card: card }, more || {}); }
  function pos(layout, text, text2, answer, more) { return Object.assign({ mode: 'position', layout: layout, text: text, text2: text2 || '', answer: answer, answerOn: true }, more || {}); }

  /* Editorial posters share the puzzle's pictograms, font library and photo controls. */
  var POSTER_FONTS = ['Archivo Black', 'Instrument Serif', 'Space Grotesk', 'Press Start 2P', 'Dancing Script', 'Pinyon Script'];
  var POSTER_PHOTOS = ['still-01', 'still-02', 'garden-02', 'garden-05', 'travel-08', 'sky-03', 'books-01', 'street-03'];
  var POSTER_RATIOS = { square: 1, portrait: 4 / 5, wide: 16 / 9 };
  var MARKS = {
    spark: 'M50 3 Q55 44 97 50 Q55 55 50 97 Q44 55 3 50 Q44 44 50 3Z',
    disc: CI(50, 50, 39),
    pill: RR(4, 24, 92, 52, 26),
    arrow: 'M12 46H71L46 21L52 15L88 50L52 85L46 79L71 54H12Z',
    wave: 'M2 56Q14 32 26 56T50 56T74 56T98 56',
    bloom: CI(50, 26, 21) + CI(74, 50, 21) + CI(50, 74, 21) + CI(26, 50, 21)
  };
  function isMark(id) { return Object.prototype.hasOwnProperty.call(MARKS, id); }
  function posterTokens(line, icons) {
    var re = /\*([^*\n]+)\*|~([^~\n]+)~|\[([\w-]+)\]|\[icon:([a-z-]+\/[a-z0-9-]+)\]|[^\s*~\[\]]+|[^\s]/gi;
    var tokens = [], hit, end = 0;
    while ((hit = re.exec(line))) {
      var id = hit[3] ? hit[3].toLowerCase() : '';
      var word = hit[1] || hit[2] || hit[0];
      var face = hit[2] ? 2 : hit[1] ? 1 : 0;
      var spaced = hit.index > end;
      if (face && word.indexOf('[icon:') >= 0) {
        var from = 0;
        word.replace(ICON_TOKEN, function (token, style, name, at) {
          var left = word.slice(from, at), display = icons[(style + '/' + name).toLowerCase()];
          if (left.trim()) tokens.push({ text: left.trim(), face: face, spaced: spaced || /^\s/.test(left) });
          tokens.push({ text: token, image: display, face: face, spaced: /\s$/.test(left) || (!left && spaced) });
          from = at + token.length;
          spaced = false;
          return token;
        });
        var tail = word.slice(from);
        if (tail.trim()) tokens.push({ text: tail.trim(), face: face, spaced: spaced || /^\s/.test(tail) });
      } else tokens.push({ id: /^[1-3]$/.test(id) || isMark(id) || PIC_IDS.indexOf(id) !== -1 ? id : '', text: word,
        image: hit[4] && icons[hit[4].toLowerCase()], face: face, spaced: spaced });
      end = re.lastIndex;
    }
    return tokens;
  }
  function poster(spec, env) {
    var faces = [W.face(spec.font, {}, 'Archivo Black', 'heavy'), W.face(spec.posterAlt, {}, 'Instrument Serif', 'regular'),
      W.face(spec.posterScript, {}, 'Dancing Script', 'regular')];
    return Promise.all([loadRebusIcons(spec.text, spec.ink)].concat(faces.map(function (f) { return W.font(f.family, f.w, false, spec.text + ' ' + spec.title + ' ' + spec.posterCaption); }))).then(function (ready) {
      var ratio = W.num(POSTER_RATIOS[spec.posterFormat], 1), size = env.size;
      var cv = W.canvas(size * Math.min(ratio, 1), size / Math.max(ratio, 1)), x = cv.getContext('2d');
      var w = cv.width, h = cv.height, m = Math.min(w, h) * .085, inner = w - 2 * m;
      var kind = spec.posterLayout, isType = kind === 'type', isGallery = kind === 'gallery', isObjects = kind === 'objects';
      var ink = spec.ink, paper = spec.paper, acc = spec.accent;
      var rows = spec.text.slice(0, 320).split('\n').map(function (line) { return posterTokens(line, ready[0]); }).filter(function (row) { return row.length; }).slice(0, 9);
      if (!rows.length) rows = [posterTokens('YOUR WORDS', ready[0])];
      function setFont(i, px) { var f = faces[i]; x.font = W.css(px, f.family, f.w, false, f.kind); }
      function isPhoto(t) { return /^[1-3]$/.test(t.id); }
      function widthAt(t, i) {
        if (isPhoto(t)) return isObjects && !t.spaced && i > 0 ? .78 : isGallery ? 1.55 : 1.38;
        if (t.id || t.image) return .82;
        setFont(t.face, 100 * (t.face === 2 ? 1.11 : 1));
        return x.measureText(t.text).width / 100;
      }
      var title = spec.titleOn ? spec.title.trim().slice(0, 60) : '';
      var caption = spec.posterCaption.trim().slice(0, 90);
      var noteSize = Math.max(10, m * .215);
      var top = m + (title ? noteSize * 2.3 : 0), bottom = h - m - (caption ? noteSize * 2.5 : 0);
      var pitch = spec.posterSpacing / 100;
      rows.forEach(function (row) {
        row.units = row.reduce(function (total, t, i) { t.w = widthAt(t, i); return total + t.w + (i && t.spaced ? .23 : 0); }, 0);
      });
      var available = Math.max(1, bottom - top);
      var maxRow = available / (1.15 + (rows.length - 1) * pitch);
      var common = Math.min(maxRow, inner / Math.max.apply(null, rows.map(function (row) { return row.units; })));
      rows.forEach(function (row) { row.px = Math.min(inner / Math.max(.1, row.units), maxRow, common * (isGallery ? 1.22 : 1.4)); });
      var block = rows.reduce(function (sum, row, i) { return sum + row.px * (i ? pitch : 1.15); }, 0);
      var y = top + (available - block) / 2;
      x.fillStyle = paper;
      x.fillRect(0, 0, w, h);
      x.textAlign = 'left';
      x.textBaseline = 'middle';
      function label(text, at, center) {
        if (!text) return;
        x.font = W.css(noteSize, 'Space Grotesk', 600);
        x.fillStyle = ink;
        x.textAlign = center ? 'center' : 'left';
        x.fillText(text, center ? w / 2 : m, at, inner);
        x.textAlign = 'left';
      }
      label(title, m + noteSize / 2, !isType);
      label(caption, h - m - noteSize / 2, !isType);
      rows.forEach(function (row, idx) {
        var px = row.px, full = row.units * px;
        var cx = (isType || isGallery) ? m + (isGallery && idx % 3 === 1 ? Math.min(px * .35, inner - full) : 0) : (w - full) / 2;
        var cy = y + px * .52;
        if (isObjects && idx === rows.length - 1) {
          x.fillStyle = W.mix(paper, acc, .54);
          x.fillRect(cx - px * .09, cy - px * .43, full + px * .18, px * .88);
        }
        row.forEach(function (t, i) {
          if (i && t.spaced) cx += px * .23;
          var tw = t.w * px;
          if (isPhoto(t)) {
            var im = env.image(spec['posterPhoto' + t.id]), ph = px * ((isGallery && idx % 2 === 0) ? 1.03 : .79);
            var circular = isObjects && !t.spaced && i > 0;
            var fw = circular ? tw * .96 : tw * .94, fx = cx + (tw - fw) / 2;
            x.save();
            if (circular) { x.beginPath(); x.arc(cx + tw / 2, cy, Math.min(fw, ph) / 2, 0, TAU); x.clip(); }
            x.fillStyle = W.mix(paper, acc, .7);
            x.fillRect(fx, cy - ph / 2, fw, ph);
            if (im) W.cover(x, im, fx, cy - ph / 2, fw, ph);
            else drawPic(x, 'star', cx + (tw - ph * .65) / 2, cy - ph * .325, ph * .65, { ink: ink, look: 'mono', accent: acc });
            x.restore();
            if (isGallery) { x.strokeStyle = ink; x.lineWidth = Math.max(1, px * .034); x.strokeRect(fx, cy - ph / 2, fw, ph); }
          } else if (isMark(t.id)) {
            x.save();
            x.translate(cx + (tw - px * .68) / 2, cy - px * .34);
            x.scale(px * .0068, px * .0068);
            var mark = new Path2D(MARKS[t.id]);
            x.fillStyle = acc; x.strokeStyle = acc; x.lineWidth = 8; x.lineCap = 'round';
            if (t.id === 'wave') x.stroke(mark); else x.fill(mark);
            x.restore();
          } else if (t.image) {
            x.drawImage(t.image, cx + (tw - px * .73) / 2, cy - px * .365, px * .73, px * .73);
          } else if (t.id) {
            drawPic(x, t.id, cx + (tw - px * .75) / 2, cy - px * .375, px * .75, { ink: ink });
          } else {
            if (isType && t.face === 1) {
              x.fillStyle = acc;
              x.fillRect(cx - px * .045, cy - px * .30, tw + px * .09, px * .64);
            }
            setFont(t.face, px * (t.face === 2 ? 1.11 : 1));
            x.fillStyle = ink;
            x.fillText(t.text, cx, cy);
          }
          cx += tw;
        });
        y += px * pitch;
      });
      return cv;
    });
  }
  function posterPreset(id, name, posterLayout, text, options) {
    return { id: id, name: name, spec: Object.assign({ mode: 'poster', posterLayout: posterLayout, text: text,
      titleOn: false, ink: '#1A1917', paper: '#FFFDF4', accent: '#E4F35D', font: 'Archivo Black',
      posterAlt: 'Instrument Serif', posterScript: 'Dancing Script' }, options) };
  }
  var POSTERS = [
    posterPreset('type-notes', 'Type With Attitude', 'type', 'GOOD *TYPE*\nMAKES [disc]\n~a little~ NOISE [arrow]\n[wave] [spark]', { titleOn: true, title: 'NOTES ON LETTERING', posterCaption: 'FORM  /  RHYTHM  /  CONTRAST' }),
    posterPreset('slow-mornings', 'Slow Mornings', 'objects', '*Take it slow*\nC[cup]ZY\n[1] ~mornings~ [leaf]', { font: 'Press Start 2P', paper: '#F0EAF4', accent: '#F7CE76', posterFormat: 'portrait', posterPhoto1: 'sample:still-02' }),
    posterPreset('gallery-wall', 'The Gallery Wall', 'gallery', 'MAKE [1]\nROOM [2] FOR\n[3] GOOD\n*THINGS* [spark]', { posterFormat: 'portrait', paper: '#F8EFE0', accent: '#D34D3A', posterPhoto1: 'sample:garden-02', posterPhoto2: 'sample:travel-08', posterPhoto3: 'sample:street-03', posterCaption: 'A LITTLE ART GOES A LONG WAY' }),
    posterPreset('listening-room', 'Listening Room', 'rhythm', '[bloom] SOFT [1] SOUNDS\n~late-night~ PIANO [2]\n[3] JAZZ & *STILLNESS*\nSLOW [wave] FREQUENCIES', { posterFormat: 'wide', font: 'Syne', paper: '#F8F6E9', accent: '#DE723F', posterPhoto1: 'sample:sky-03', posterPhoto2: 'sample:street-03', posterPhoto3: 'sample:garden-05', titleOn: true, title: 'THE LISTENING ROOM' }),
    posterPreset('open-studio', 'Open Studio', 'type', 'OPEN [spark]\n*STUDIO* HOURS\n~come by~ [arrow]', { font: 'Space Grotesk', paper: '#161F29', ink: '#FFF9ED', accent: '#945A59', posterAlt: 'Bodoni Moda', posterCaption: 'SATURDAY  /  FROM TEN' }),
    posterPreset('grow-here', 'Room to Grow', 'objects', '*Make room*\nGR[leaf]W\n[1] ~from here~', { font: 'Pixelify Sans', paper: '#EAEFE5', accent: '#A6C88C', posterPhoto1: 'sample:garden-05' }),
    posterPreset('field-notes', 'Field Notes', 'gallery', 'FIELD [1]\n[2] NOTES\n*OUTSIDE* [3]\n[wave] ~look closer~', { posterPhoto1: 'sample:travel-08', posterPhoto2: 'sample:garden-02', posterPhoto3: 'sample:sky-03', paper: '#EAF0EB', accent: '#195C49' }),
    posterPreset('weekend-edit', 'The Weekend Edit', 'rhythm', 'THE [1] WEEKEND\n[2] ~out & about~ [sun]\n*GOOD DAYS* [3]', { posterFormat: 'wide', font: 'Bricolage Grotesque', paper: '#F7DDD2', accent: '#BC3F48', posterPhoto1: 'sample:street-03', posterPhoto2: 'sample:garden-02', posterPhoto3: 'sample:travel-08' }),
    posterPreset('fresh-press', 'Fresh Press', 'type', '[disc] FRESH\n*OUT OF*\n~the~ PRESS [wave]', { font: 'Bebas Neue', paper: '#FCECE2', accent: '#F69A46', posterAlt: 'Fraunces', posterScript: 'Pinyon Script' }),
    posterPreset('read-a-little', 'Read a Little', 'objects', '*Read a little*\nB[1]OKS [spark]\n~after dark~', { font: 'Pixelify Sans', paper: '#F1E8DB', accent: '#EDAC86', posterPhoto1: 'sample:books-01', posterFormat: 'portrait' }),
    posterPreset('colour-index', 'Colour Index', 'gallery', '[1] COLOUR\n*IN* [2] MOTION\n[3] ~everywhere~', { paper: '#F5EAF6', accent: '#71446F', posterPhoto1: 'sample:sky-03', posterPhoto2: 'sample:garden-05', posterPhoto3: 'sample:still-01' }),
    posterPreset('small-joys', 'Small Joys', 'rhythm', '[sun] SMALL [1] JOYS\n~big feelings~ [bloom]\n[2] *KEEP LOOKING* [3]', { posterFormat: 'wide', font: 'Outfit', paper: '#F7F1DF', accent: '#D85859', posterPhoto1: 'sample:garden-02', posterPhoto2: 'sample:travel-08', posterPhoto3: 'sample:still-02' })
  ];

  var ICON_SETS = { line: 'Withicons · Line', solid: 'Withicons · Solid', lucide: 'Lucide', emoji: 'Emoji' };
  var ICON_TOKEN = /\[icon:(line|solid|lucide|emoji)\/([a-z0-9-]+)\]/gi;
  var COMMON_WORDS = new Set('the a an and or of for in on at by from to is are was with as it its my your you our this that be will have can get make do all so us we i me'.split(' '));
  function iconSet(style) { return style === 'line' || style === 'solid' ? 'withicons' : style; }
  function assetId(style, name) { return iconSet(style) + ':' + (iconSet(style) === 'withicons' ? style + '/' : '') + name; }
  function iconAssets(style) {
    var L = window.LE;
    return Promise.resolve().then(function () {
      return L.assets ? null : L.modules.need('assets');
    }).then(function () {
      var A = L.assets, set = iconSet(style);
      return Promise.all([A.load(set), set === 'withicons' && A.loadStyle(style)]).then(function () { return A; });
    });
  }
  function loadRebusIcons(text, color) {
    var tokens = {}, loaded = {}, images = {};
    String(text).replace(ICON_TOKEN, function (_, style, name) {
      style = style.toLowerCase(); name = name.toLowerCase();
      tokens[style + '/' + name] = [style, name];
      return _;
    });
    return Promise.all(Object.keys(tokens).map(function (key) {
      var style = tokens[key][0], name = tokens[key][1];
      if (!loaded[style]) loaded[style] = iconAssets(style);
      return loaded[style].then(function (A) {
        return A.image(assetId(style, name), 128, { color: color });
      }).then(function (im) { images[key] = im; }).catch(function () { /* The original token stays visible if artwork is unavailable. */ });
    })).then(function () { return images; });
  }
  function suggestIcons(A, text, style) {
    var words = [], matches = [], used = new Set();
    var clean = text.replace(/\[[^\]\n]*\]/g, function (s) { return ' '.repeat(s.length); });
    clean.replace(/[a-z]+(?:['’][a-z]+)?/gi, function (word, start) {
      words.push({ word: word.toLowerCase(), start: start, end: start + word.length });
      return word;
    });
    words.forEach(function (word, i) {
      var next = words[i + 1], phrases = [];
      if (next && clean.slice(word.end, next.start).match(/^[ -]$/) && !COMMON_WORDS.has(next.word)) phrases.push({ q: word.word + ' ' + next.word, end: next.end });
      if (!COMMON_WORDS.has(word.word) && word.word.length > 2) phrases.push({ q: word.word, end: word.end });
      phrases.forEach(function (p) {
        var hit = A.search(p.q, { set: iconSet(style), style: style, limit: 1, includeScore: true })[0];
        if (hit && hit.score >= 36) matches.push({ hit: hit, q: p.q, start: word.start, end: p.end, score: hit.score + (p.q.indexOf(' ') >= 0 ? 15 : 0) });
      });
    });
    return matches.sort(function (a, b) { return b.score - a.score || a.start - b.start; }).filter(function (m) {
      if (used.has(m.hit.name)) return false;
      used.add(m.hit.name);
      return true;
    }).slice(0, 6);
  }
  function mountIconSuggestions(host, api) {
    var select = doc.createElement('select'), list = doc.createElement('div'), hint = doc.createElement('small');
    select.className = 'sx-lab-input';
    select.setAttribute('aria-label', 'Icon library and style');
    list.className = 'sxwa-icon-suggestions';
    hint.className = 'sx-note';
    Object.keys(ICON_SETS).forEach(function (key) { select.add(new Option(ICON_SETS[key], key)); });
    host.append(select, hint, list);
    var latest = '', version = 0;
    function update(spec) {
      var text = spec.text, style = select.value, key = style + '|' + text;
      if (key === latest) return;
      latest = key;
      var turn = ++version;
      list.replaceChildren();
      hint.textContent = 'Finding icons for your words…';
      iconAssets(style).then(function (A) {
        if (!host.isConnected || turn !== version) return;
        var matches = suggestIcons(A, text, style);
        hint.textContent = matches.length ? 'Choose an icon to replace the matching word or phrase.' : 'Try words that describe something you can picture.';
        matches.forEach(function (match) {
          var b = doc.createElement('button'), pic = doc.createElement('img'), label = doc.createElement('span');
          var name = match.hit.name, id = assetId(style, name);
          b.className = 'btn btn-ghost btn-sm'; b.type = 'button';
          b.title = name.replace(/-/g, ' '); b.setAttribute('aria-label', 'Replace ' + match.q + ' with ' + b.title + ' icon');
          pic.alt = ''; pic.width = 20; pic.height = 20;
          label.textContent = match.q;
          try { pic.src = 'data:image/svg+xml,' + encodeURIComponent(A.svg(id, { color: '#7867AE' })); } catch (e) { return; }
          b.append(pic, label); list.appendChild(b);
          b.onclick = function () {
            var current = api.spec();
            if (current.text !== text) return;
            var start = match.start, end = match.end;
            if (current.mode === 'poster' && /[*~]/.test(text.charAt(start - 1)) && text.charAt(start - 1) === text.charAt(end)) { start--; end++; }
            var next = text.slice(0, start) + '[icon:' + style + '/' + name + ']' + text.slice(end);
            if (next.length <= (current.mode === 'poster' ? 320 : 160)) api.set({ text: next });
            else api.say('Shorten the phrase to make room for this icon.', true);
          };
        });
      }).catch(function () { if (turn === version) { hint.textContent = 'That icon library could not load.'; latest = ''; } });
    }
    select.onchange = function () { update(api.spec()); };
    update(api.spec());
    return { update: update };
  }

  function insertMark(host, api) {
    var select = doc.createElement('select'), button = doc.createElement('button');
    select.className = 'sx-lab-input';
    select.setAttribute('aria-label', 'Shape or photo slot');
    Object.keys(MARKS).concat(['heart', 'cup', 'sun', 'leaf', 'eye', 'star', '1', '2', '3']).forEach(function (id) {
      var option = doc.createElement('option');
      option.value = id;
      option.textContent = /^[1-3]$/.test(id) ? 'Photo ' + id : id.charAt(0).toUpperCase() + id.slice(1);
      select.appendChild(option);
    });
    button.type = 'button';
    button.className = 'btn btn-ghost btn-sm';
    button.textContent = 'Insert';
    button.onclick = function () {
      var text = api.spec().text, token = '[' + select.value + ']';
      var next = text + (text && !/\s$/.test(text) ? ' ' : '') + token;
      if (next.length <= 320) api.set({ text: next });
      else api.say('Shorten the words before inserting another shape.', true);
    };
    host.appendChild(select);
    host.appendChild(button);
  }

  W.define({
    id: 'rebus',
    startPreset: 'type-notes',
    pictograms: PIC_IDS,
    drawPictogram: drawPic,
    ideasFor: function (word) { return optionsFor(keyOf(String(word)) || '').map(function (o) { return { id: o.sig, label: describe(o), auto: o.ok }; }); },
    defaults: {
      text: 'I love you', seed: 7, mode: 'pictures', join: 'all', picks: [], layout: 'over', text2: 'I', count: 4, size: 'big', dir: 'up', back: 'letters', pos: 0, amount: 50,
      titleOn: true, title: 'Can you solve it?', answerOn: false, answer: '', answerFlip: true,
      font: 'Fredoka', card: 'card', picLook: 'colour', ink: '#1F2937', accent: '#EF4444', paper: '#FFFFFF', note: '#FDE68A', board: '#254D3C', bgOn: false, bg: '#FDE7C8',
      posterLayout: 'type', posterFormat: 'square', posterAlt: 'Instrument Serif', posterScript: 'Dancing Script', posterSpacing: 105,
      posterCaption: '', posterPhoto1: '', posterPhoto2: '', posterPhoto3: ''
    },
    controls: function (spec) {
      var pictures = spec.mode !== 'position', L = SLOTS[spec.layout] ? spec.layout : 'over', slot = SLOTS[L], out = [];
      out.push({ id: 'mode', type: 'select', label: 'Design type', group: 'Words', options: [['poster', 'Poster'], ['pictures', 'Pictures'], ['position', 'Position']] });
      if (spec.mode === 'poster') {
        return out.concat([
          { id: 'text', type: 'text', label: 'Poster text', group: 'Words', rows: 5, max: 320, help: 'One line per row. Use *accent font*, ~script~, [1] for a photo, or [spark], [wave], [arrow] and [heart].' },
          { id: 'iconSuggestions', type: 'custom', label: 'Suggested icons', group: 'Words', mount: mountIconSuggestions },
          { id: 'posterInsert', type: 'custom', label: 'Insert a shape or photo slot', group: 'Words', mount: insertMark },
          { id: 'font', type: 'font', label: 'Main font', options: POSTER_FONTS },
          { id: 'posterAlt', type: 'font', label: 'Accent font', options: POSTER_FONTS },
          { id: 'posterScript', type: 'font', label: 'Script font', options: POSTER_FONTS },
          { id: 'posterLayout', type: 'select', label: 'Layout', group: 'Look', options: [['type', 'Type'], ['objects', 'Objects'], ['gallery', 'Gallery'], ['rhythm', 'Rhythm']] },
          { id: 'posterFormat', type: 'select', label: 'Format', group: 'Look', options: [['square', 'Square'], ['portrait', 'Portrait'], ['wide', 'Wide']] },
          { id: 'posterSpacing', type: 'range', label: 'Line spacing', group: 'Look', min: 92, max: 145, step: 1, unit: '%' },
          { id: 'titleOn', type: 'toggle', label: 'Show a heading', group: 'Words' },
          spec.titleOn && { id: 'title', type: 'text', label: 'Heading', group: 'Words', max: 60 },
          { id: 'posterCaption', type: 'text', label: 'Caption', group: 'Words', max: 90 },
          { id: 'ink', type: 'color', label: 'Text', group: 'Colours' },
          { id: 'accent', type: 'color', label: 'Accent', group: 'Colours' },
          { id: 'paper', type: 'color', label: 'Paper', group: 'Colours' }
        ], [1, 2, 3].map(function (n) { return { id: 'posterPhoto' + n, type: 'image', label: 'Photo [' + n + ']', group: 'Photos', samples: POSTER_PHOTOS }; }));
      }
      if (pictures) {
        out.push({ id: 'text', type: 'text', label: 'Your phrase', group: 'Words', rows: 2, max: 160, placeholder: 'I love you' });
        out.push({ id: 'iconSuggestions', type: 'custom', label: 'Suggested icons', group: 'Words', mount: mountIconSuggestions });
        out.push({ id: 'picks', type: 'custom', label: 'Picture swaps', group: 'Words', help: 'Change the picture for a word, or keep its letters.', mount: mountPicks });
        out.push({ id: 'join', type: 'select', label: 'Plus signs', group: 'Words', options: [['all', 'Everywhere'], ['words', 'Inside words'], ['tight', 'None']] });
      } else {
        out.push({ id: 'layout', type: 'select', label: 'Puzzle type', group: 'Words', options: LAYOUTS });
        out.push({ id: 'text', type: 'text', label: slot[0], group: 'Words', rows: 1, max: 60, placeholder: 'STAND' });
        if (slot[1]) out.push({ id: 'text2', type: 'text', label: slot[1], group: 'Words', rows: 1, max: 40, placeholder: L === 'over' || L === 'inside' ? 'I' : 'Leave empty if not needed' });
        if (L === 'repeated') out.push({ id: 'count', type: 'range', label: 'How many times', group: 'Words', min: 2, max: 12, step: 1 });
        if (L === 'bigsmall') out.push({ id: 'size', type: 'select', label: 'Size', group: 'Words', options: [['big', 'Big'], ['small', 'Small'], ['grow', 'Growing'], ['shrink', 'Shrinking']] });
        if (L === 'updown') out.push({ id: 'dir', type: 'select', label: 'Reads', group: 'Words', options: [['up', 'Upwards'], ['down', 'Downwards']] });
        if (L === 'backwards') out.push({ id: 'back', type: 'select', label: 'How it turns', group: 'Words', options: [['letters', 'Letters in reverse'], ['mirror', 'Mirror image']] });
        if (L === 'missing' || L === 'split') out.push({ id: 'pos', type: 'range', label: L === 'missing' ? 'Which letter is missing' : 'Split after letter', group: 'Words', min: 0, max: 20, step: 1, help: '0 picks the middle.' });
        if (L === 'split' || L === 'stretched' || L === 'bigsmall') out.push({ id: 'amount', type: 'range', label: L === 'split' ? 'Gap size' : L === 'stretched' ? 'How stretched' : 'How strong', group: 'Words', min: 0, max: 100, step: 1, unit: '%' });
      }
      out.push({ id: 'titleOn', type: 'toggle', label: 'Show a title', group: 'Words' });
      if (spec.titleOn) out.push({ id: 'title', type: 'text', label: 'Title', group: 'Words', rows: 1, max: 60, placeholder: 'Can you solve it?' });
      out.push({ id: 'answerOn', type: 'toggle', label: 'Show the answer', group: 'Words' });
      if (spec.answerOn) {
        out.push({ id: 'answer', type: 'text', label: 'Answer', group: 'Words', rows: 1, max: 100, placeholder: pictures ? 'Leave empty to use your phrase' : 'I understand' });
        out.push({ id: 'answerFlip', type: 'toggle', label: 'Answer upside down', group: 'Words' });
      }
      out.push({ id: 'font', type: 'font', label: 'Font', group: 'Letters', options: FONT_NAMES, help: 'Any font works. Round, friendly letters read best in a puzzle.' });
      out.push({ id: 'card', type: 'select', label: 'Card', group: 'Look', options: [['plain', 'Plain'], ['card', 'Card'], ['sticky', 'Sticky note'], ['chalk', 'Chalkboard']] });
      if (pictures) out.push({ id: 'picLook', type: 'select', label: 'Picture colours', group: 'Look', options: [['colour', 'Full colour'], ['mono', 'One colour'], ['line', 'Outline']] });
      out.push({ id: 'ink', type: 'color', label: 'Letter colour', group: 'Colours' });
      out.push({ id: 'accent', type: 'color', label: 'Highlight colour', group: 'Colours' });
      if (spec.card === 'card') out.push({ id: 'paper', type: 'color', label: 'Card colour', group: 'Colours' });
      if (spec.card === 'sticky') out.push({ id: 'note', type: 'color', label: 'Note colour', group: 'Colours' });
      if (spec.card === 'chalk') out.push({ id: 'board', type: 'color', label: 'Board colour', group: 'Colours' });
      out.push({ id: 'bgOn', type: 'toggle', label: 'Backdrop', group: 'Backdrop' });
      if (spec.bgOn) out.push({ id: 'bg', type: 'color', label: 'Backdrop colour', group: 'Backdrop' });
      return out;
    },
    presets: POSTERS.concat([
      { id: 'love', name: 'I love you', spec: look(0, 'card', { mode: 'pictures', text: 'I love you', join: 'all' }) },
      { id: 'star', name: 'You are a star', spec: look(5, 'sticky', { mode: 'pictures', text: 'You are a star', join: 'all', note: '#FDE68A', bgOn: true }) },
      { id: 'see-you', name: 'Great to see you', spec: look(1, 'chalk', { mode: 'pictures', text: 'Great to see you', join: 'tight', font: 'Patrick Hand', accent: '#FACC15' }) },
      { id: 'welcome', name: 'Welcome home', spec: look(3, 'card', { mode: 'pictures', text: 'Welcome to our home', join: 'words', font: 'Baloo 2', bgOn: true }) },
      { id: 'birthday', name: 'Happy birthday', spec: look(2, 'card', { mode: 'pictures', text: 'Happy birthday\nto you', join: 'tight', font: 'Lilita One', bgOn: true }) },
      { id: 'cant-wait', name: 'Can not wait', spec: look(6, 'plain', { mode: 'pictures', text: 'I can not wait\nto see you', join: 'tight', bgOn: true, answerOn: true, answerFlip: false, font: 'Titan One' }) },
      { id: 'tea-for-two', name: 'Tea for two', spec: look(7, 'sticky', { mode: 'pictures', text: 'Tea for two', join: 'all', font: 'Chewy' }) },
      { id: 'understand', name: 'I understand', spec: look(0, 'card', pos('over', 'STAND', 'I', 'I understand')) },
      { id: 'overboard', name: 'Man overboard', spec: look(1, 'card', pos('over', 'MAN', 'BOARD', 'Man overboard', { bgOn: true, font: 'Archivo Black' })) },
      { id: 'just-in-case', name: 'Just in case', spec: look(4, 'sticky', pos('inside', 'CASE', 'JUST', 'Just in case', { font: 'Baloo 2' })) },
      { id: 'forgotten', name: 'Forgotten', spec: look(3, 'chalk', pos('repeated', 'GOT', 'TEN', 'Forgotten (four GOT, TEN)', { count: 4, font: 'Patrick Hand', answerFlip: false })) },
      { id: 'big-deal', name: 'Big deal', spec: look(6, 'card', pos('bigsmall', 'DEAL', '', 'Big deal', { size: 'big', font: 'Titan One', bgOn: true })) },
      { id: 'small-talk', name: 'Small talk', spec: look(2, 'card', pos('bigsmall', 'TALK', '', 'Small talk', { size: 'small' })) },
      { id: 'banana-split', name: 'Banana split', spec: look(4, 'card', pos('split', 'BANANA', '', 'Banana split', { font: 'Lilita One', bgOn: true })) },
      { id: 'flashback', name: 'Flashback', spec: look(5, 'card', pos('backwards', 'FLASH', '', 'Flashback', { back: 'letters' })) },
      { id: 'grow-up', name: 'Grow up', spec: look(3, 'sticky', pos('updown', 'GROW', '', 'Grow up', { dir: 'up', font: 'Chewy' })) },
      { id: 'crossroads', name: 'Crossroads', spec: look(7, 'card', pos('crossed', 'ROADS', 'ROADS', 'Crossroads', { font: 'Archivo Black' })) },
      { id: 'between-lines', name: 'Between the lines', spec: look(1, 'sticky', pos('between', 'READ', '', 'Read between the lines', { note: '#FFFFFF', bgOn: true, font: 'Patrick Hand' })) },
      { id: 'merry-go-round', name: 'Merry-go-round', spec: look(2, 'chalk', pos('around', 'MERRY GO', '', 'Merry-go-round', { board: '#1F2937' })) },
      { id: 'no-u-turn', name: 'No U-turn', spec: look(0, 'card', pos('missing', 'TURN', '', 'No U-turn', { pos: 2, font: 'Archivo Black', bgOn: true, bg: '#FEE2E2' })) },
      { id: 'long-time', name: 'Long time', spec: look(6, 'plain', pos('stretched', 'TIME', '', 'Long time', { bgOn: true, font: 'Lilita One' })) }
    ]),
    randomise: function (spec, rnd) {
      function pick(list) { return list[Math.floor(rnd() * list.length)]; }
      if (spec.mode === 'poster') {
        var looks = POSTERS.map(function (p) { return p.spec; }).filter(function (p) { return p.posterLayout === spec.posterLayout; });
        var chosen = pick(looks.length ? looks : POSTERS.map(function (p) { return p.spec; }));
        return { font: chosen.font, posterAlt: chosen.posterAlt, posterScript: chosen.posterScript,
          ink: chosen.ink, accent: chosen.accent, paper: chosen.paper };
      }
      var t = pick(THEMES), card = pick(['card', 'card', 'card', 'sticky', 'sticky', 'chalk', 'plain']);
      var out = { ink: t.ink, accent: t.accent, paper: t.paper, note: t.note, board: t.board, bg: t.bg, card: card, font: pick(FONT_NAMES), titleOn: rnd() < 0.7, seed: 1 + Math.floor(rnd() * 999998) };
      out.bgOn = card === 'plain' ? true : rnd() < 0.5;
      if (card === 'chalk') { out.board = pick(['#254D3C', '#1F2937', '#1E3A5F', t.board]); out.accent = pick(['#FACC15', '#F9A8D4', '#7DD3FC', '#FDBA74']); }
      if (spec.mode !== 'position') { out.join = pick(['all', 'all', 'words', 'tight']); out.picLook = rnd() < 0.72 ? 'colour' : rnd() < 0.6 ? 'mono' : 'line'; }
      return out;
    },
    render: function (spec, env) { return spec.mode === 'poster' ? poster(spec, env) : render(spec, env); }
  });
})();
