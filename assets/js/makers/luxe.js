/* Shared ornament and look library for the print and identity makers (certificate, business card, ID badge,
   letterhead, loyalty card, voucher, ticket). Not a maker: it registers nothing. It publishes LE.makers.luxe and then
   runs whatever waits in LE.makers.luxeWait, the same pattern as the print kit (docs/MAKERS.md, "Luxury looks").

   Everything here is pure: it returns SVG markup strings and plain look objects. A page's ornaments are drawn as one
   SVG layer in page pixels ("0 0 W H"), so a foil gradient is one sheet of foil across the whole page, as when a
   printer foil-stamps a sheet. */
(function () {
  'use strict';
  var LE = window.LE;
  if (!LE || !LE.makers) return;
  var M = LE.makers;

  function f(n) { return String(Math.round(n * 10) / 10); }
  function esc(c) { return String(c || '').replace(/[^#\w(),.% -]/g, ''); }

  /* Foil: metallic stops with bright bands, like light catching a stamped sheet. */
  var FOIL = {
    gold: ['#8A6A2B', '#C9A55B', '#F4E4B0', '#B48C3E', '#E9D08F', '#8F6E2E', '#D8BC77'],
    rose: ['#8C5A4C', '#CF9C8C', '#F6DCD1', '#B07767', '#E7BEAF', '#8F5E50', '#D9AA9B'],
    silver: ['#6E737A', '#BFC4CA', '#F4F6F8', '#979CA3', '#DADEE2', '#737880', '#C9CDD2'],
    champagne: ['#8A7450', '#C9B68C', '#F3E9D1', '#A99569', '#E1D3B0', '#8C7752', '#D5C49E'],
    bronze: ['#6A4322', '#A67845', '#E0BA85', '#875D31', '#CB9E63', '#6B4524', '#B98D55'],
    copper: ['#7A3B22', '#B8673F', '#F0B48C', '#94502F', '#D88C63', '#7C3E25', '#C77A50'],
    platinum: ['#7C8189', '#C9CDD3', '#FAFBFC', '#A4A9B0', '#E3E6EA', '#80858D', '#D2D5DA']
  };
  /* A foil as a fill for text: every stop pushed until it reads on bg (the check cannot measure gradients). */
  function foilFill(C, name, bg, angle, ratio) {
    var st = FOIL[name];
    if (!st) return null;
    return { type: 'linear', angle: angle == null ? 18 : angle, colors: st.slice(0, 6).map(function (c) { return C.ensure(c, bg, ratio || 4.6); }) };
  }
  /* The middle tone of a foil, for solid lines and small marks. */
  function foilTone(name) { var st = FOIL[name]; return st ? st[1] : null; }

  /* ---------- The drawing: one SVG for a page ---------- */
  function Art(W, H, rnd) { this.W = W; this.H = H; this.defs = []; this.out = []; this.n = 0; this.rnd = rnd || Math.random; }
  Art.prototype.add = function (s) { if (s) this.out.push(s); return this; };
  /* A paint: a colour, or a foil name → url(#…) of a gradient laid across the whole page. */
  Art.prototype.paint = function (p, angle) {
    if (!p) return 'none';
    if (!FOIL[p]) return esc(p);
    var id = 'foil' + (++this.n), st = FOIL[p], a = (angle == null ? 28 : angle) * Math.PI / 180;
    var cx = this.W / 2, cy = this.H / 2, L = Math.abs(this.W * Math.cos(a)) + Math.abs(this.H * Math.sin(a));
    var stops = st.map(function (c, i) { return '<stop offset="' + (i / (st.length - 1)).toFixed(3) + '" stop-color="' + c + '"/>'; }).join('');
    this.defs.push('<linearGradient id="' + id + '" gradientUnits="userSpaceOnUse" x1="' + f(cx - Math.cos(a) * L / 2) + '" y1="' + f(cy - Math.sin(a) * L / 2) + '" x2="' + f(cx + Math.cos(a) * L / 2) + '" y2="' + f(cy + Math.sin(a) * L / 2) + '">' + stops + '</linearGradient>');
    return 'url(#' + id + ')';
  };
  Art.prototype.markup = function () {
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + f(this.W) + ' ' + f(this.H) + '">' + (this.defs.length ? '<defs>' + this.defs.join('') + '</defs>' : '') + this.out.join('') + '</svg>';
  };
  Art.prototype.empty = function () { return !this.out.length; };
  function sw(w) { return ' fill="none" stroke-width="' + f(w) + '"'; }

  /* Lines and frames. */
  Art.prototype.rule = function (x1, y1, x2, y2, p, w, dash) {
    return this.add('<path d="M' + f(x1) + ' ' + f(y1) + 'L' + f(x2) + ' ' + f(y2) + '" stroke="' + this.paint(p) + '"' + sw(w) + (dash ? ' stroke-dasharray="' + dash + '"' : '') + ' stroke-linecap="round"/>');
  };
  Art.prototype.frame = function (x, y, w, h, p, lw, o) {
    o = o || {};
    return this.add('<rect x="' + f(x) + '" y="' + f(y) + '" width="' + f(w) + '" height="' + f(h) + '"' + (o.rx ? ' rx="' + f(o.rx) + '"' : '') + ' stroke="' + this.paint(p) + '"' + sw(lw) + (o.dash ? ' stroke-dasharray="' + o.dash + '" stroke-linecap="round"' : '') + '/>');
  };
  Art.prototype.box = function (x, y, w, h, p, o) {
    o = o || {};
    return this.add('<rect x="' + f(x) + '" y="' + f(y) + '" width="' + f(w) + '" height="' + f(h) + '"' + (o.rx ? ' rx="' + f(o.rx) + '"' : '') + ' fill="' + this.paint(p, o.angle) + '"' + (o.opacity != null ? ' opacity="' + o.opacity + '"' : '') + '/>');
  };
  Art.prototype.circle = function (cx, cy, r, p, lw, o) {
    o = o || {};
    return this.add('<circle cx="' + f(cx) + '" cy="' + f(cy) + '" r="' + f(r) + '"' + (lw ? ' stroke="' + this.paint(p) + '"' + sw(lw) : ' fill="' + this.paint(p) + '"') + (o.dash ? ' stroke-dasharray="' + o.dash + '"' : '') + (o.opacity != null ? ' opacity="' + o.opacity + '"' : '') + '/>');
  };
  Art.prototype.path = function (d, p, lw, o) {
    o = o || {};
    return this.add('<path d="' + d + '"' + (lw ? ' stroke="' + this.paint(p) + '"' + sw(lw) + ' stroke-linecap="round" stroke-linejoin="round"' : ' fill="' + this.paint(p) + '"') + (o.opacity != null ? ' opacity="' + o.opacity + '"' : '') + (o.transform ? ' transform="' + o.transform + '"' : '') + '/>');
  };
  /* A dotted rule of round beads. */
  Art.prototype.beads = function (x1, y1, x2, y2, p, r, gap) {
    return this.add('<path d="M' + f(x1) + ' ' + f(y1) + 'L' + f(x2) + ' ' + f(y2) + '" stroke="' + this.paint(p) + '"' + sw(r * 2) + ' stroke-linecap="round" stroke-dasharray="0.01 ' + f(gap) + '"/>');
  };
  /* A small lozenge, the jeweller's full stop. */
  Art.prototype.lozenge = function (cx, cy, s, p) {
    return this.path('M' + f(cx) + ' ' + f(cy - s) + 'L' + f(cx + s * 0.62) + ' ' + f(cy) + 'L' + f(cx) + ' ' + f(cy + s) + 'L' + f(cx - s * 0.62) + ' ' + f(cy) + 'Z', p);
  };
  /* A rule broken by a lozenge in the middle: ——◆—— */
  Art.prototype.divider = function (cx, y, w, p, lw, s) {
    s = s || lw * 6;
    this.rule(cx - w / 2, y, cx - s * 1.8, y, p, lw);
    this.rule(cx + s * 1.8, y, cx + w / 2, y, p, lw);
    return this.lozenge(cx, y, s, p);
  };

  /* Corner flourishes: an engraver's scroll in each corner, mirrored. s = the size of one corner piece. */
  var SCROLL = 'M2 13C2 6.5 6.5 2 13 2M2 13C2 21 8.5 25.5 14.5 21C18.5 18 16.5 12.5 12.5 13.5C9.5 14.3 10.3 18.3 13.3 17.3M13 2C21 2 25.5 8.5 21 14.5C18 18.5 12.5 16.5 13.5 12.5C14.3 9.5 18.3 10.3 17.3 13.3M14.5 21C23 23.5 31 22 40 18.5M21 14.5C23.5 23 22 31 18.5 40M7 7L10.5 10.5';
  Art.prototype.filigree = function (x, y, w, h, s, p, lw) {
    var k = s / 40, self = this;
    [[x, y, 1, 1], [x + w, y, -1, 1], [x, y + h, 1, -1], [x + w, y + h, -1, -1]].forEach(function (c) {
      self.add('<path d="' + SCROLL + '" transform="translate(' + f(c[0]) + ' ' + f(c[1]) + ') scale(' + f(c[2] * k * 100) / 100 + ' ' + f(c[3] * k * 100) / 100 + ')" stroke="' + self.paint(p) + '" fill="none" stroke-width="' + f(lw / k) + '" stroke-linecap="round"/>');
    });
    return this;
  };
  /* Art Deco corners: stepped brackets and a quarter fan of rays. */
  Art.prototype.deco = function (x, y, w, h, s, p, lw) {
    var self = this;
    [[x, y, 1, 1], [x + w, y, -1, 1], [x, y + h, 1, -1], [x + w, y + h, -1, -1]].forEach(function (c) {
      var X = function (v) { return f(c[0] + c[2] * v); }, Y = function (v) { return f(c[1] + c[3] * v); };
      var d = 'M' + X(0) + ' ' + Y(s) + 'L' + X(0) + ' ' + Y(0) + 'L' + X(s) + ' ' + Y(0) +
        'M' + X(s * 0.18) + ' ' + Y(s * 0.72) + 'L' + X(s * 0.18) + ' ' + Y(s * 0.18) + 'L' + X(s * 0.72) + ' ' + Y(s * 0.18) +
        'M' + X(s * 0.34) + ' ' + Y(s * 0.5) + 'L' + X(s * 0.34) + ' ' + Y(s * 0.34) + 'L' + X(s * 0.5) + ' ' + Y(s * 0.34);
      for (var i = 0; i <= 6; i++) {
        var a = Math.PI / 2 * i / 6, r0 = s * 0.12, r1 = s * (i % 2 ? 0.3 : 0.42);
        d += 'M' + X(s * 0.34 + Math.cos(a) * r0) + ' ' + Y(s * 0.34 + Math.sin(a) * r0) + 'L' + X(s * 0.34 + Math.cos(a) * r1) + ' ' + Y(s * 0.34 + Math.sin(a) * r1);
      }
      self.path(d, p, lw);
    });
    return this;
  };
  /* A fan of rays and arcs (Art Deco), opening upwards (dir -1) or downwards (dir 1). */
  Art.prototype.fan = function (cx, cy, r, p, lw, dir, n) {
    n = n || 9; dir = dir || -1;
    var d = '';
    for (var i = 0; i <= n; i++) {
      var a = Math.PI * i / n;
      d += 'M' + f(cx + Math.cos(a) * r * 0.22) + ' ' + f(cy + dir * Math.sin(a) * r * 0.22) + 'L' + f(cx + Math.cos(a) * r) + ' ' + f(cy + dir * Math.sin(a) * r);
    }
    [0.22, 0.62, 1].forEach(function (k) { d += 'M' + f(cx - r * k) + ' ' + f(cy) + 'A' + f(r * k) + ' ' + f(r * k) + ' 0 0 ' + (dir < 0 ? 1 : 0) + ' ' + f(cx + r * k) + ' ' + f(cy); });
    return this.path(d, p, lw);
  };
  /* Rays from a centre (a sunburst), between radii r0 and r1. */
  Art.prototype.sunburst = function (cx, cy, r0, r1, n, p, lw, from, to) {
    from = from == null ? 0 : from; to = to == null ? Math.PI * 2 : to;
    var d = '', full = Math.abs(to - from - Math.PI * 2) < 1e-6;
    for (var i = 0; i < n + (full ? 0 : 1); i++) {
      var a = from + (to - from) * i / n, rr = i % 2 ? r1 * 0.82 : r1;
      d += 'M' + f(cx + Math.cos(a) * r0) + ' ' + f(cy + Math.sin(a) * r0) + 'L' + f(cx + Math.cos(a) * rr) + ' ' + f(cy + Math.sin(a) * rr);
    }
    return this.path(d, p, lw);
  };
  /* Guilloché: a band of interlaced waves, the engine-turned pattern of bank notes and watch dials. */
  Art.prototype.waves = function (x, y, w, h, p, lw, o) {
    o = o || {};
    var n = o.lines || 7, per = o.periods || Math.max(4, Math.round(w / (h * 1.6))), steps = Math.min(900, per * 18), d = '';
    for (var k = 0; k < n; k++) {
      var ph = Math.PI * 2 * k / n;
      for (var fam = 0; fam < 2; fam++) {
        d += 'M';
        for (var i = 0; i <= steps; i++) {
          var t = i / steps, xx = x + w * t;
          var yy = y + h / 2 + Math.sin(t * per * Math.PI * 2 + ph + fam * Math.PI) * h * 0.42 * (0.72 + 0.28 * Math.cos(t * per * Math.PI * 4 + ph));
          d += (i ? 'L' : '') + f(xx) + ' ' + f(yy);
        }
      }
    }
    return this.path(d, p, lw, { opacity: o.opacity });
  };
  /* Guilloché along all four sides of a frame. */
  Art.prototype.waveFrame = function (x, y, w, h, band, p, lw, o) {
    this.waves(x, y, w, band, p, lw, o);
    this.waves(x, y + h - band, w, band, p, lw, o);
    var self = this, per = Math.max(4, Math.round((h - 2 * band) / (band * 1.6)));
    /* The sides: the same band turned upright. */
    [x, x + w - band].forEach(function (sx) {
      var a = new Art(1, 1); a.waves(0, 0, h - 2 * band, band, p, lw, Object.assign({}, o, { periods: per }));
      var dd = /d="([^"]+)"/.exec(a.out[0])[1];
      self.path(dd, p, lw, { transform: 'translate(' + f(sx + band) + ' ' + f(y + band) + ') rotate(90)', opacity: o && o.opacity });
    });
    return this;
  };
  /* A rosette: rotated copies of a lobed polar curve, the centre of an engraved certificate or a dial. */
  Art.prototype.rosette = function (cx, cy, R, p, lw, o) {
    o = o || {};
    var lobes = o.lobes || 18, copies = o.copies || 10, steps = o.steps || 260, amp = o.amp || 0.16, inner = o.inner == null ? 0.42 : o.inner, d = '';
    for (var k = 0; k < copies; k++) {
      var ph = Math.PI * 2 * k / (copies * lobes);
      d += 'M';
      for (var i = 0; i <= steps; i++) {
        var t = Math.PI * 2 * i / steps;
        var r = R * (1 - amp) + R * amp * Math.sin(lobes * t + ph * lobes);
        r = r * (inner + (1 - inner) * (0.5 + 0.5 * Math.cos((lobes / 2) * t + k)));
        d += (i ? 'L' : '') + f(cx + Math.cos(t + ph) * r) + ' ' + f(cy + Math.sin(t + ph) * r);
      }
      d += 'Z';
    }
    this.path(d, p, lw, { opacity: o.opacity });
    if (o.rings !== false) { this.circle(cx, cy, R * 1.04, p, lw * 1.4, { opacity: o.opacity }); this.circle(cx, cy, R * 1.09, p, lw * 0.7, { opacity: o.opacity }); }
    return this;
  };
  /* A laurel: two branches of leaves on an arc under (or around) a point. */
  Art.prototype.laurel = function (cx, cy, R, p, o) {
    o = o || {};
    var n = o.leaves || 9, span = o.span || 2.3, start = Math.PI / 2, d = '', stem = '', leaf = o.leaf || R * 0.2;
    [-1, 1].forEach(function (side) {
      stem += 'M' + f(cx + Math.cos(start + side * 0.12) * R) + ' ' + f(cy + Math.sin(start + side * 0.12) * R);
      for (var i = 0; i <= 30; i++) { var a = start + side * (0.12 + span * i / 30); stem += 'L' + f(cx + Math.cos(a) * R) + ' ' + f(cy + Math.sin(a) * R); }
      for (var j = 0; j < n; j++) {
        var aa = start + side * (0.3 + span * j / n), px = cx + Math.cos(aa) * R, py = cy + Math.sin(aa) * R;
        [-1, 1].forEach(function (out) {
          var dir = aa + side * Math.PI / 2 + out * 0.62 * side, L = leaf * (1 - j * 0.035);
          var tx = px + Math.cos(dir) * L, ty = py + Math.sin(dir) * L, nx = -Math.sin(dir) * L * 0.28, ny = Math.cos(dir) * L * 0.28;
          var mx = (px + tx) / 2, my = (py + ty) / 2;
          d += 'M' + f(px) + ' ' + f(py) + 'Q' + f(mx + nx) + ' ' + f(my + ny) + ' ' + f(tx) + ' ' + f(ty) + 'Q' + f(mx - nx) + ' ' + f(my - ny) + ' ' + f(px) + ' ' + f(py) + 'Z';
        });
      }
    });
    this.add('<path d="' + stem + '" fill="none" stroke="' + this.paint(p) + '" stroke-width="' + f(R * 0.025) + '" stroke-linecap="round"/>');
    return this.add('<path d="' + d + '" fill="' + this.paint(p) + '"/>');
  };
  /* The Greek key (meander) along a line, s = the height of the band. */
  Art.prototype.meander = function (x, y, w, s, p, lw) {
    var u = s / 4, n = Math.floor(w / (s * 1.25)), off = (w - n * s * 1.25) / 2, d = '';
    for (var i = 0; i < n; i++) {
      var x0 = x + off + i * s * 1.25;
      d += 'M' + f(x0) + ' ' + f(y + s) + 'L' + f(x0) + ' ' + f(y) + 'L' + f(x0 + 4 * u) + ' ' + f(y) + 'L' + f(x0 + 4 * u) + ' ' + f(y + 3 * u) + 'L' + f(x0 + u) + ' ' + f(y + 3 * u) +
        'L' + f(x0 + u) + ' ' + f(y + u) + 'L' + f(x0 + 3 * u) + ' ' + f(y + u) + 'L' + f(x0 + 3 * u) + ' ' + f(y + 2 * u) + 'L' + f(x0 + 2 * u) + ' ' + f(y + 2 * u) + 'M' + f(x0) + ' ' + f(y + s) + 'L' + f(x0 + 5 * u) + ' ' + f(y + s);
    }
    return this.path(d, p, lw);
  };
  /* Fine vertical pinstripes over a box. */
  Art.prototype.pinstripes = function (x, y, w, h, gap, p, lw, opacity) {
    var d = '';
    for (var xx = x + gap / 2; xx < x + w; xx += gap) d += 'M' + f(xx) + ' ' + f(y) + 'V' + f(y + h);
    return this.path(d, p, lw, { opacity: opacity });
  };
  /* Diagonal hatching (a soft security tint). */
  Art.prototype.hatch = function (x, y, w, h, gap, p, lw, opacity) {
    var d = '';
    for (var k = -h; k < w; k += gap) {
      var x1 = x + Math.max(0, k), y1 = y + Math.max(0, -k), x2 = x + Math.min(w, k + h), y2 = y + Math.min(h, h - (k + h - Math.min(w, k + h)));
      d += 'M' + f(x1) + ' ' + f(y1) + 'L' + f(x2) + ' ' + f(y2);
    }
    return this.add('<path d="' + d + '" stroke="' + this.paint(p) + '"' + sw(lw) + (opacity != null ? ' opacity="' + opacity + '"' : '') + '/>');
  };
  /* Marble: soft veins drawn three times (wide and faint, then fine), never the same twice for one seed. */
  Art.prototype.marble = function (x, y, w, h, p, k, n) {
    var rnd = this.rnd, self = this;
    n = n || 7;
    for (var i = 0; i < n; i++) {
      var x0 = x + rnd() * w * 0.3 - w * 0.1, y0 = y + rnd() * h, d = 'M' + f(x0) + ' ' + f(y0), cxp = x0, cyp = y0;
      for (var j = 0; j < 4; j++) {
        var nx = cxp + w * (0.22 + rnd() * 0.16), ny = cyp + (rnd() - 0.42) * h * 0.5;
        d += 'C' + f(cxp + (nx - cxp) * 0.3) + ' ' + f(cyp + (rnd() - 0.5) * h * 0.3) + ' ' + f(cxp + (nx - cxp) * 0.7) + ' ' + f(ny + (rnd() - 0.5) * h * 0.3) + ' ' + f(nx) + ' ' + f(ny);
        cxp = nx; cyp = ny;
      }
      var wv = k * (0.6 + rnd() * 1.6);
      self.add('<path d="' + d + '" stroke="' + this.paint(p) + '" fill="none" stroke-width="' + f(wv * 9) + '" opacity="0.035" stroke-linecap="round"/>');
      self.add('<path d="' + d + '" stroke="' + this.paint(p) + '" fill="none" stroke-width="' + f(wv * 3) + '" opacity="0.06" stroke-linecap="round"/>');
      self.add('<path d="' + d + '" stroke="' + this.paint(p) + '" fill="none" stroke-width="' + f(wv * 0.7) + '" opacity="0.22" stroke-linecap="round"/>');
    }
    return this;
  };
  /* Paper: a fine fractal grain at very low opacity (felt-marked, uncoated stock). */
  Art.prototype.grain = function (x, y, w, h, opacity, dark) {
    var id = 'grain' + (++this.n);
    this.defs.push('<filter id="' + id + '" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="2" seed="7" result="t"/><feColorMatrix in="t" type="matrix" values="0 0 0 0 ' + (dark ? 1 : 0) + ' 0 0 0 0 ' + (dark ? 1 : 0) + ' 0 0 0 0 ' + (dark ? 1 : 0) + ' 0 0 0 -1.6 1.25"/></filter>');
    return this.add('<rect x="' + f(x) + '" y="' + f(y) + '" width="' + f(w) + '" height="' + f(h) + '" filter="url(#' + id + ')" opacity="' + (opacity || 0.06) + '"/>');
  };
  /* A sprig of leaves: a curved stem from (x, y) at an angle, leaves alternating. */
  Art.prototype.sprig = function (x, y, len, angle, p, lw, o) {
    o = o || {};
    var n = o.leaves || 6, bend = o.bend == null ? 0.25 : o.bend, d = 'M' + f(x) + ' ' + f(y), pts = [];
    for (var i = 0; i <= 20; i++) {
      var t = i / 20, a = angle + bend * t, px = x + Math.cos(angle) * len * t + Math.cos(a + Math.PI / 2) * len * bend * t * t * 0.4, py = y + Math.sin(angle) * len * t + Math.sin(a + Math.PI / 2) * len * bend * t * t * 0.4;
      pts.push([px, py, a]); d += 'L' + f(px) + ' ' + f(py);
    }
    this.path(d, p, lw);
    var leaves = '';
    for (var j = 1; j <= n; j++) {
      var q = pts[Math.round(j / (n + 1) * 20)], side = j % 2 ? 1 : -1, dir = q[2] + side * 0.75, L = len * 0.2 * (1 - j / (n + 3));
      var tx = q[0] + Math.cos(dir) * L, ty = q[1] + Math.sin(dir) * L, nx = -Math.sin(dir) * L * 0.34, ny = Math.cos(dir) * L * 0.34, mx = (q[0] + tx) / 2, my = (q[1] + ty) / 2;
      leaves += 'M' + f(q[0]) + ' ' + f(q[1]) + 'Q' + f(mx + nx) + ' ' + f(my + ny) + ' ' + f(tx) + ' ' + f(ty) + 'Q' + f(mx - nx) + ' ' + f(my - ny) + ' ' + f(q[0]) + ' ' + f(q[1]) + 'Z';
    }
    return o.outline ? this.path(leaves, p, lw) : this.path(leaves, p, 0, { opacity: o.opacity });
  };
  /* A shield (a club or house crest) with an inner line; the monogram goes on top as text. */
  Art.prototype.shield = function (cx, cy, w, h, p, lw, fill) {
    function d(k) {
      var W2 = w / 2 * k, top = cy - h / 2 * k, b = cy + h / 2 * k;
      return 'M' + f(cx - W2) + ' ' + f(top) + 'L' + f(cx + W2) + ' ' + f(top) + 'L' + f(cx + W2) + ' ' + f(cy + h * 0.05 * k) + 'C' + f(cx + W2) + ' ' + f(cy + h * 0.32 * k) + ' ' + f(cx + W2 * 0.4) + ' ' + f(b - h * 0.1 * k) + ' ' + f(cx) + ' ' + f(b) +
        'C' + f(cx - W2 * 0.4) + ' ' + f(b - h * 0.1 * k) + ' ' + f(cx - W2) + ' ' + f(cy + h * 0.32 * k) + ' ' + f(cx - W2) + ' ' + f(cy + h * 0.05 * k) + 'Z';
    }
    if (fill) this.path(d(1), fill);
    this.path(d(1), p, lw);
    return this.path(d(0.88), p, lw * 0.5);
  };
  /* Rings for a monogram: a strong ring, a hairline ring and a ring of beads between them. */
  Art.prototype.ring = function (cx, cy, r, p, lw, beads) {
    this.circle(cx, cy, r, p, lw);
    this.circle(cx, cy, r * 0.9, p, lw * 0.45);
    if (beads) this.add('<circle cx="' + f(cx) + '" cy="' + f(cy) + '" r="' + f(r * 0.95) + '" fill="none" stroke="' + this.paint(p) + '" stroke-width="' + f(lw * 0.9) + '" stroke-dasharray="0.01 ' + f(r * 0.06) + '" stroke-linecap="round"/>');
    return this;
  };
  /* A guilloché seal: a lobed rosette in a scalloped edge, with optional ribbon tails. */
  Art.prototype.seal = function (cx, cy, r, p, mark, o) {
    o = o || {};
    var bumps = '', n = 36;
    if (o.ribbon) {
      var t = this.paint(o.tail || p);
      this.add('<path d="M' + f(cx - r * 0.55) + ' ' + f(cy + r * 0.5) + 'L' + f(cx - r * 0.85) + ' ' + f(cy + r * 1.95) + 'L' + f(cx - r * 0.5) + ' ' + f(cy + r * 1.7) + 'L' + f(cx - r * 0.22) + ' ' + f(cy + r * 2) + 'L' + f(cx - r * 0.05) + ' ' + f(cy + r * 0.7) + 'Z' +
        'M' + f(cx + r * 0.55) + ' ' + f(cy + r * 0.5) + 'L' + f(cx + r * 0.85) + ' ' + f(cy + r * 1.95) + 'L' + f(cx + r * 0.5) + ' ' + f(cy + r * 1.7) + 'L' + f(cx + r * 0.22) + ' ' + f(cy + r * 2) + 'L' + f(cx + r * 0.05) + ' ' + f(cy + r * 0.7) + 'Z" fill="' + t + '"/>');
    }
    for (var i = 0; i < n; i++) { var a = 2 * Math.PI * i / n; bumps += 'M' + f(cx + Math.cos(a) * r * 0.93 + r * 0.075) + ' ' + f(cy + Math.sin(a) * r * 0.93) + 'a' + f(r * 0.075) + ' ' + f(r * 0.075) + ' 0 1 0 ' + f(-r * 0.15) + ' 0a' + f(r * 0.075) + ' ' + f(r * 0.075) + ' 0 1 0 ' + f(r * 0.15) + ' 0'; }
    this.add('<path d="' + bumps + '" fill="' + this.paint(p) + '"/>');
    this.circle(cx, cy, r * 0.93, p);
    this.rosette(cx, cy, r * 0.62, mark, Math.max(0.6, r * 0.008), { lobes: 14, copies: 7, steps: 200, rings: false, inner: 0.55 });
    this.circle(cx, cy, r * 0.8, mark, Math.max(0.8, r * 0.018));
    this.circle(cx, cy, r * 0.74, mark, Math.max(0.5, r * 0.008), { dash: '0.01 ' + f(r * 0.05) });
    return this;
  };
  /* Bauhaus and geometric marks: a circle, a half disc and a bar, placed from a seed. */
  Art.prototype.geo = function (x, y, w, h, colors, k) {
    var rnd = this.rnd, s = Math.min(w, h);
    this.circle(x + w * 0.72, y + h * 0.3, s * 0.22, colors[0]);
    this.path('M' + f(x + w * 0.1) + ' ' + f(y + h * 0.95) + 'A' + f(s * 0.26) + ' ' + f(s * 0.26) + ' 0 0 1 ' + f(x + w * 0.1 + s * 0.52) + ' ' + f(y + h * 0.95) + 'Z', colors[1]);
    this.box(x + w * (0.55 + rnd() * 0.05), y + h * 0.62, s * 0.36, s * 0.07 * k, colors[2]);
    return this;
  };
  /* Organic blobs (eco and pastel looks). */
  Art.prototype.blob = function (cx, cy, r, p, opacity) {
    var rnd = this.rnd, n = 7, pts = [];
    for (var i = 0; i < n; i++) { var a = Math.PI * 2 * i / n, rr = r * (0.78 + rnd() * 0.36); pts.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr]); }
    var d = 'M' + f((pts[0][0] + pts[n - 1][0]) / 2) + ' ' + f((pts[0][1] + pts[n - 1][1]) / 2);
    for (var j = 0; j < n; j++) { var A = pts[j], B = pts[(j + 1) % n]; d += 'Q' + f(A[0]) + ' ' + f(A[1]) + ' ' + f((A[0] + B[0]) / 2) + ' ' + f((A[1] + B[1]) / 2); }
    return this.path(d + 'Z', p, 0, { opacity: opacity });
  };
  /* A Swiss grid: hairline column guides, printed on purpose. */
  Art.prototype.grid = function (x, y, w, h, cols, p, lw, opacity) {
    var d = '';
    for (var i = 0; i <= cols; i++) d += 'M' + f(x + w * i / cols) + ' ' + f(y) + 'V' + f(y + h);
    return this.path(d, p, lw, { opacity: opacity });
  };
  /* Halftone dots fading across a box (retro and pop looks). */
  Art.prototype.halftone = function (x, y, w, h, gap, p, maxR) {
    var d = '';
    for (var yy = y + gap / 2; yy < y + h; yy += gap) for (var xx = x + gap / 2; xx < x + w; xx += gap) {
      var r = maxR * (1 - (xx - x) / w) * (0.4 + 0.6 * (1 - Math.abs((yy - y) / h - 0.5) * 1.4));
      if (r > maxR * 0.08) d += 'M' + f(xx + r) + ' ' + f(yy) + 'a' + f(r) + ' ' + f(r) + ' 0 1 0 ' + f(-2 * r) + ' 0a' + f(r) + ' ' + f(r) + ' 0 1 0 ' + f(2 * r) + ' 0';
    }
    return this.path(d, p);
  };
  /* An ensō-like brush ring (Japanese looks): an open, uneven ring. */
  Art.prototype.enso = function (cx, cy, r, p, lw) {
    var d = 'M', n = 60;
    for (var i = 0; i <= n; i++) { var a = -Math.PI / 2 + 0.35 + (Math.PI * 2 - 0.7) * i / n; d += (i ? 'L' : '') + f(cx + Math.cos(a) * r) + ' ' + f(cy + Math.sin(a) * r); }
    this.add('<path d="' + d + '" stroke="' + this.paint(p) + '" fill="none" stroke-width="' + f(lw) + '" stroke-linecap="round" opacity="0.9"/>');
    return this.add('<path d="' + d + '" stroke="' + this.paint(p) + '" fill="none" stroke-width="' + f(lw * 0.45) + '" stroke-linecap="round" transform="translate(' + f(lw * 0.3) + ' ' + f(lw * 0.2) + ')" opacity="0.5"/>');
  };

  /* The SVG layer for an Art: the whole page, under the words. */
  function layer(env, art, id, name) {
    if (art.empty()) return null;
    return env.svg({ id: id || 'ornament', name: name || 'Ornament', x: 0, y: 0, w: art.W, h: art.H, markup: art.markup() });
  }
  function art(env, W, H) { return new Art(W || env.W, H || env.H, env.random); }

  /* A look's border and ornament for the box T (the trim; bl = the bleed around it, which edge-to-edge parts run into).
     u: the unit (a hundredth of the short side). col: { P (foil name or colour), acc, ink, bg }. One SVG layer. */
  function ornament(env, lk, T, bl, u, col) {
    var W = T.w, H = T.h, P = col.P, acc = col.acc, ink = col.ink, bg = col.bg;
    var A = art(env, col.pw, col.ph), C = env.color, o = lk.orn, thin = Math.max(1.2, 0.09 * u), mid = Math.max(1.6, 0.18 * u);
    var fr = { x: 0, y: 0, w: W, h: H }, inset = 4.2 * u;
    function frame(i, w, p, opt) { A.frame(i, i, W - 2 * i, H - 2 * i, p || P, w, opt); }
    if (o === 'double') {
      frame(inset, mid * 1.6); frame(inset + 1.3 * u, thin);
      [[W / 2, inset], [W / 2, H - inset]].forEach(function (c) { A.box(c[0] - 2.4 * u, c[1] - 0.8 * u, 4.8 * u, 1.6 * u, bg); A.lozenge(c[0], c[1], 0.9 * u, P); A.lozenge(c[0] - 1.7 * u, c[1], 0.45 * u, P); A.lozenge(c[0] + 1.7 * u, c[1], 0.45 * u, P); });
      [[inset, inset], [W - inset, inset], [inset, H - inset], [W - inset, H - inset]].forEach(function (c) { A.box(c[0] - 0.9 * u, c[1] - 0.9 * u, 1.8 * u, 1.8 * u, P); });
    } else if (o === 'guilloche') {
      A.waveFrame(3.2 * u, 3.2 * u, W - 6.4 * u, H - 6.4 * u, 3.4 * u, P, Math.max(0.8, 0.05 * u), { lines: 6, opacity: 0.85 });
      frame(3 * u, mid); frame(6.9 * u, thin); frame(7.6 * u, thin * 0.7);
      A.rosette(W / 2, H / 2, Math.min(W, H) * 0.3, P, Math.max(0.7, 0.045 * u), { lobes: 24, copies: 12, opacity: 0.13, steps: 320 });
    } else if (o === 'engraved') {
      frame(3.6 * u, mid * 1.8); frame(4.9 * u, thin); frame(8.6 * u, thin);
      A.beads(9.8 * u, 9.8 * u, W - 9.8 * u, 9.8 * u, P, 0.12 * u, 0.9 * u); A.beads(9.8 * u, H - 9.8 * u, W - 9.8 * u, H - 9.8 * u, P, 0.12 * u, 0.9 * u);
      A.filigree(5.8 * u, 5.8 * u, W - 11.6 * u, H - 11.6 * u, 12 * u, P, Math.max(1, 0.13 * u));
    } else if (o === 'deco') {
      frame(3.4 * u, mid * 1.5); frame(4.6 * u, thin);
      A.deco(6.4 * u, 6.4 * u, W - 12.8 * u, H - 12.8 * u, 15 * u, P, Math.max(1, 0.16 * u));
      A.fan(W / 2, 4.6 * u, 7 * u, P, Math.max(1, 0.13 * u), 1, 11);
      A.fan(W / 2, H - 4.6 * u, 7 * u, P, Math.max(1, 0.13 * u), -1, 11);
    } else if (o === 'laurel') {
      frame(3.6 * u, mid * 1.4); frame(5 * u, thin); frame(5.7 * u, thin * 0.6);
      A.filigree(6.6 * u, 6.6 * u, W - 13.2 * u, H - 13.2 * u, 7.5 * u, P, Math.max(1, 0.12 * u));
    } else if (o === 'hairline-double') {
      frame(5 * u, thin * 1.3); frame(6.2 * u, thin * 0.8);
      A.fan(W / 2, 6.2 * u, 3.4 * u, P, thin, 1, 9);
    } else if (o === 'marble') {
      if (col.sparse) { A.marble(-bl, -bl, W + 2 * bl, H * 0.16, '#9A9792', u * 0.4, 4); A.marble(-bl, H * 0.88, W + 2 * bl, H * 0.12 + bl, '#9A9792', u * 0.4, 3); }
      else A.marble(-bl, -bl, W + 2 * bl, H + 2 * bl, '#9A9792', u * 0.45, 6);
      if (!col.sparse) A.marble(-bl, -bl, W + 2 * bl, H + 2 * bl, '#C2AE84', u * 0.3, 2);
      frame(4.6 * u, mid); frame(5.6 * u, thin * 0.8);
    } else if (o === 'dial') {
      /* The dial stays inside its box (a ticket's stub and its code sit beside it). */
      var dx = W * (W > H ? 0.84 : 0.8), dy = H * (W > H ? 0.24 : 0.16), dr = col.compact ? Math.min(Math.min(W, H) * 0.5, (W - dx) * 0.96) : Math.min(W, H) * 0.5;
      A.rosette(dx, dy, (col.compact ? Math.min(Math.min(W, H) * 0.34, dr * 0.68) : Math.min(W, H) * 0.34), P, Math.max(0.7, 0.05 * u), { lobes: 30, copies: 14, opacity: 0.22, steps: 360 });
      A.sunburst(dx, dy, dr * 0.76, dr, 120, P, Math.max(0.6, 0.04 * u));
      frame(4.4 * u, thin * 1.2); frame(5.4 * u, thin * 0.7);
    } else if (o === 'hairline') {
      frame(6.5 * u, Math.max(1, 0.07 * u), ink);
    } else if (o === 'crest') {
      frame(3.8 * u, mid * 1.3, ink); frame(5.1 * u, thin, P); frame(5.8 * u, thin * 0.7, P);
    } else if (o === 'band-left') {
      A.box(-bl, -bl, 3.6 * u + bl, H + 2 * bl, acc); A.box(3.6 * u, -bl, 1 * u, H + 2 * bl, C.mix(acc, '#FFFFFF', 0.55));
      A.rule(10 * u, H - 7 * u, W - 7 * u, H - 7 * u, C.mix(acc, bg, 0.55), thin);
    } else if (o === 'dot') {
      A.circle(W - 11 * u, 11 * u, 2.2 * u, acc); A.rule(9 * u, 9 * u, 21 * u, 9 * u, ink, thin * 1.4);
    } else if (o === 'swiss') {
      A.grid(6 * u, 0, W - 12 * u, H, 12, '#E2261C', Math.max(1, 0.05 * u), 0.18);
      if (col.compact) A.box(W - 12 * u, -bl, 8 * u, 8 * u + bl, acc); else A.box(W - 22 * u, -bl, 16 * u, 16 * u + bl, acc);
    } else if (o === 'rules') {
      A.rule(7 * u, 7 * u, W - 7 * u, 7 * u, ink, 0.6 * u); A.rule(7 * u, 8.4 * u, W - 7 * u, 8.4 * u, ink, thin);
      A.rule(7 * u, H - 8.4 * u, W - 7 * u, H - 8.4 * u, ink, thin); A.rule(7 * u, H - 7 * u, W - 7 * u, H - 7 * u, ink, 0.6 * u);
    } else if (o === 'leaves') {
      if (!col.compact) A.sprig(W - 4 * u, H - 3 * u, 28 * u, -2.5, acc, Math.max(1.2, 0.16 * u), { leaves: 7, opacity: 0.85 });
      else A.sprig(W - 3 * u, 3 * u, 22 * u, 2.3, acc, Math.max(1.2, 0.16 * u), { leaves: 6, opacity: 0.85 });
      A.sprig(4 * u, 3 * u, 22 * u, 0.62, C.mix(acc, bg, 0.35), Math.max(1.2, 0.16 * u), { leaves: 6, opacity: 0.8 });
      frame(5 * u, thin, C.mix(acc, bg, 0.4), { rx: 2 * u });
    } else if (o === 'stripes') {
      [lk.accent, lk.accent2 || acc, C.mix(lk.accent, ink, 0.4)].forEach(function (c, i) { A.box(-bl, H - (9 - i * 2.6) * u, W + 2 * bl, 2 * u, c); });
      if (col.compact) A.circle(W - 8 * u, 8 * u, 4 * u, lk.accent2 || acc); else A.circle(W - 15 * u, 15 * u, 7 * u, lk.accent2 || acc);
    } else if (o === 'glow') {
      A.circle(W * 0.86, H * 0.12, Math.min(W, H) * 0.34, lk.accent, 0, { opacity: 0.16 });
      A.circle(W * 0.92, H * 0.06, Math.min(W, H) * 0.18, '#C86BFA', 0, { opacity: 0.18 });
      A.rule(8 * u, H - 8 * u, W - 8 * u, H - 8 * u, lk.accent, thin);
    } else if (o === 'blobs') {
      A.blob(W * 0.08, H * 0.1, 14 * u, lk.accent3, 0.8); if (!col.compact) A.blob(W * 0.94, H * 0.9, 18 * u, lk.accent2, 0.8); A.blob(W * 0.95, H * 0.12, 7 * u, C.mix(lk.accent, bg, 0.6), 0.8);
    } else if (o === 'heavy') {
      frame(3 * u, 1.6 * u, ink); A.box(3 * u, 3 * u, W - 6 * u, 7 * u, ink);
    } else if (o === 'botanical') {
      [[5 * u, 5 * u, 0.85], [W - 5 * u, 5 * u, 2.3], [5 * u, H - 5 * u, -0.85], [W - 5 * u, H - 5 * u, -2.3]].forEach(function (c) { A.sprig(c[0], c[1], 17 * u, c[2], acc, Math.max(1, 0.12 * u), { leaves: 7, outline: true, bend: 0.4 }); });
      frame(7 * u, thin, C.mix(acc, bg, 0.3));
    } else if (o === 'enso') {
      var ek = col.compact ? 0.55 : 1; A.enso(W - 17 * u * ek, 17 * u * ek, 9 * u * ek, ink, 0.9 * u * ek); A.box(W - 19.3 * u * ek, 14.7 * u * ek, 4.6 * u * ek, 4.6 * u * ek, acc, { rx: 0.4 * u });
    } else if (o === 'geo') {
      if (col.compact) A.geo(W - 22 * u, 2 * u, 19 * u, 15 * u, [lk.accent, lk.accent2, lk.accent3], 1); else A.geo(W - (W > H ? 44 : 36) * u, 4 * u, (W > H ? 38 : 30) * u, 30 * u, [lk.accent, lk.accent2, lk.accent3], 1);
    } else if (o === 'double-thin') {
      frame(4.5 * u, mid, ink); frame(5.6 * u, thin, acc);
    } else if (o === 'frame-thick') {
      frame(4 * u, 1.1 * u, ink); frame(6.2 * u, thin, ink);
    } else if (o === 'wave') {
      A.waves(-bl, H - 8.5 * u, W + 2 * bl, 5 * u, acc, Math.max(1.2, 0.14 * u), { lines: 3, periods: 5, opacity: 0.6 });
    } else if (o === 'arch') {
      [[4.5, mid * 1.3, 26], [6, thin, 24.5]].forEach(function (a) {
        var i = a[0] * u, r = a[2] * u, x0 = i, x1 = W - i, y0 = i, y1 = H - i;
        A.path('M' + x0 + ' ' + y1 + 'V' + (y0 + r) + 'A' + r + ' ' + r + ' 0 0 1 ' + (x0 + r) + ' ' + y0 + 'H' + (x1 - r) + 'A' + r + ' ' + r + ' 0 0 1 ' + x1 + ' ' + (y0 + r) + 'V' + y1 + 'Z', acc, a[1]);
      });
    } else if (o === 'stripe-double') {
      A.box(-bl, 5 * u, W + 2 * bl, 1.4 * u, acc); A.box(-bl, 7.4 * u, W + 2 * bl, 0.6 * u, lk.accent2);
      A.box(-bl, H - 8 * u, W + 2 * bl, 0.6 * u, lk.accent2); A.box(-bl, H - 6.4 * u, W + 2 * bl, 1.4 * u, acc);
    } else if (o === 'stamp') {
      frame(4 * u, 0.45 * u, ink, { dash: (1.4 * u) + ' ' + (0.8 * u) });
    } else if (o === 'neon') {
      frame(4 * u, 0.3 * u, lk.accent, { rx: 2 * u }); frame(5.4 * u, 0.18 * u, lk.accent2, { rx: 1.6 * u });
    }
    A.out = ['<g transform="translate(' + f(T.x) + ' ' + f(T.y) + ')">'].concat(A.out, ['</g>']);
    if (lk.grain) A.grain(0, 0, A.W, A.H, lk.grain, C.isDark(bg));
    return layer(env, A, 'frame', 'Border');
  }
  /* Where a look's border leaves room for words, in u from the trim. */
  var INNER = { arch: 11, wave: 10, stripes: 10, 'stripe-double': 9, rules: 9, 'double': 10, guilloche: 12, engraved: 13, deco: 13, laurel: 12, 'hairline-double': 11, marble: 11, dial: 10, hairline: 13, crest: 11, 'double-thin': 11, 'frame-thick': 11, botanical: 13, stamp: 10, neon: 10, heavy: 11 };

  /* ---------- Looks ---------- */
  /* Ten luxury looks (group 'luxury'): the stationery of a private bank, a couture house, a grand hotel, a starred
     restaurant, a watchmaker. Then the established styles everyone knows. A maker takes a look and lays it out its own
     way; fields a maker does not use are ignored. All names here are invented, none is a brand. */
  var LOOKS = {
    /* Luxury */
    'noir-gilt': { title: 'Noir and gilt', group: 'luxury', hint: 'Black stock, gold foil, a fine double frame and wide-spaced capitals.', bg: '#0D0D0F', ink: '#F4EFE4', muted: '#C9C1AE', accent: '#D4B26A', foil: 'gold',
      head: 'Bodoni Moda', headW: 500, caps: true, track: 0.22, name: 'Bodoni Moda', nameW: 400, nameI: true, body: 'Marcellus', bodyW: 400, small: 'Marcellus', orn: 'double', grain: 0.05 },
    'private-bank': { title: 'Private bank', group: 'luxury', hint: 'Deep navy with an engraved guilloché border and a silver rosette, like a share certificate.', bg: '#0E1B2E', ink: '#F1F3F6', muted: '#B9C2CF', accent: '#C9CED6', foil: 'silver',
      head: 'Cormorant Garamond', headW: 600, caps: true, track: 0.18, name: 'Cormorant Garamond', nameW: 500, nameI: true, body: 'Cormorant Garamond', bodyW: 500, bodyK: 1.12, small: 'Marcellus', orn: 'guilloche' },
    'engraved-ivory': { title: 'Engraved ivory', group: 'luxury', hint: 'Ivory laid paper, an engraver’s border with corner scrolls, a script name.', bg: '#F7F1E3', ink: '#2B2218', muted: '#5E5040', accent: '#8C6A2C', foil: 'gold',
      head: 'Cinzel', headW: 600, caps: true, track: 0.16, name: 'Pinyon Script', nameW: 400, nameK: 1.25, body: 'EB Garamond', bodyW: 400, bodyK: 1.1, small: 'Cinzel', orn: 'engraved', grain: 0.07 },
    'emerald-salon': { title: 'Emerald salon', group: 'luxury', hint: 'Deep emerald and gold in the manner of a 1920s grand salon: fans, steps and rays.', bg: '#0F3A2E', ink: '#F3EEDF', muted: '#C8D3C5', accent: '#D9BC7A', foil: 'gold',
      head: 'Italiana', headW: 400, caps: true, track: 0.2, name: 'Italiana', nameW: 400, body: 'Josefin Sans', bodyW: 400, small: 'Josefin Sans', orn: 'deco' },
    'bordeaux-reserve': { title: 'Bordeaux reserve', group: 'luxury', hint: 'Claret and old gold with a laurel and a crest, for a cellar, a club or a starred table.', bg: '#4A1220', ink: '#F7EEE4', muted: '#E2CBBF', accent: '#D8B46F', foil: 'gold',
      head: 'Playfair Display', headW: 600, caps: true, track: 0.14, name: 'Playfair Display', nameW: 400, nameI: true, body: 'Cormorant Garamond', bodyW: 500, bodyK: 1.1, small: 'Marcellus', orn: 'laurel' },
    'champagne': { title: 'Champagne', group: 'luxury', hint: 'Warm champagne paper, rose-gold foil hairlines and a flowing script: a grand hotel’s welcome card.', bg: '#F4ECDF', bg2: '#EADBC6', ink: '#3A2A22', muted: '#6B564A', accent: '#A06A5A', foil: 'rose',
      head: 'Italiana', headW: 400, caps: true, track: 0.24, name: 'Allura', nameW: 400, nameK: 1.3, body: 'Cormorant Garamond', bodyW: 500, bodyK: 1.12, small: 'Josefin Sans', orn: 'hairline-double', grain: 0.06 },
    'marble-atelier': { title: 'Marble atelier', group: 'luxury', hint: 'White marble with soft grey veins, black type and a gold hairline.', bg: '#F6F5F2', ink: '#151515', muted: '#4D4C49', accent: '#9C7A35', foil: 'gold',
      head: 'Bodoni Moda', headW: 600, caps: true, track: 0.2, name: 'Bodoni Moda', nameW: 400, nameI: true, body: 'Jost', bodyW: 400, small: 'Jost', orn: 'marble' },
    'midnight-sapphire': { title: 'Midnight sapphire', group: 'luxury', hint: 'Sapphire fading to black with platinum foil and an engine-turned dial, like a watchmaker’s warranty.', bg: '#0A1430', bg2: '#04070F', ink: '#EEF1F7', muted: '#AEB8CC', accent: '#D2D6DE', foil: 'platinum',
      head: 'Gloock', headW: 400, caps: false, track: 0.02, name: 'Gloock', nameW: 400, body: 'Inter Tight', bodyW: 400, small: 'Inter Tight', orn: 'dial' },
    'atelier-blanc': { title: 'Atelier blanc', group: 'luxury', hint: 'Pure white, a single hairline and a great deal of air: the restraint of a couture house.', bg: '#FFFFFF', ink: '#111111', muted: '#55524D', accent: '#111111', foil: null,
      head: 'Italiana', headW: 400, caps: true, track: 0.34, name: 'Italiana', nameW: 400, body: 'Jost', bodyW: 300, small: 'Jost', orn: 'hairline', airy: true },
    'heritage-crest': { title: 'Heritage crest', group: 'luxury', hint: 'Cream, racing green and gold: a crest with a monogram and laurels, like an old members’ club.', bg: '#F5EFE1', ink: '#173A2B', muted: '#4A5A4F', accent: '#8F6E2E', foil: 'gold',
      head: 'Libre Caslon Text', headW: 700, caps: true, track: 0.12, name: 'Libre Caslon Text', nameW: 400, nameI: true, body: 'Libre Caslon Text', bodyW: 400, bodyK: 0.92, small: 'Cinzel', orn: 'crest', grain: 0.06 },

    /* Established styles */
    corporate: { title: 'Corporate', hint: 'Navy and clear blue, a firm sans and a strong left edge.', bg: '#FFFFFF', ink: '#0F1F38', muted: '#4B5A70', accent: '#1F5FBF', head: 'Plus Jakarta Sans', headW: 800, name: 'Plus Jakarta Sans', nameW: 700, body: 'Inter', bodyW: 400, orn: 'band-left' },
    scandi: { title: 'Scandinavian', hint: 'Soft oat paper, muted sage, round sans and quiet space.', bg: '#F3EFE8', ink: '#2E2F2A', muted: '#62645C', accent: '#7C8C72', head: 'Outfit', headW: 500, name: 'Outfit', nameW: 300, body: 'Outfit', bodyW: 400, orn: 'dot' },
    deco: { title: 'Art Deco', hint: 'Black and gold geometry: stepped corners, fans and tall capitals.', bg: '#141414', ink: '#F2E8D2', muted: '#CDBF9F', accent: '#D1AE5E', foil: 'gold', head: 'Poiret One', headW: 400, caps: true, track: 0.2, name: 'Poiret One', nameW: 400, body: 'Josefin Sans', bodyW: 400, orn: 'deco' },
    swiss: { title: 'Swiss grid', hint: 'Red, black and white on a printed grid, flush left, big grotesque type.', bg: '#FFFFFF', ink: '#111111', muted: '#4A4A4A', accent: '#E2261C', head: 'Inter Tight', headW: 800, name: 'Inter Tight', nameW: 700, body: 'Inter', bodyW: 400, orn: 'swiss', left: true },
    editorial: { title: 'Editorial', hint: 'Magazine contrast: a Didone headline, rules, and a narrow column of text.', bg: '#FBFAF7', ink: '#121212', muted: '#545250', accent: '#121212', head: 'Bodoni Moda', headW: 700, name: 'Bodoni Moda', nameW: 400, nameI: true, body: 'Source Serif 4', bodyW: 400, orn: 'rules', left: true },
    eco: { title: 'Eco natural', hint: 'Recycled-paper tones, leaves and a friendly serif.', bg: '#F1EDE2', ink: '#24372A', muted: '#55645A', accent: '#4E7A50', head: 'Fraunces', headW: 600, name: 'Fraunces', nameW: 500, body: 'Nunito', bodyW: 400, orn: 'leaves', grain: 0.07 },
    retro: { title: 'Retro', hint: 'Seventies warmth: mustard, rust and a round heavy face.', bg: '#F6E7C8', ink: '#3B2516', muted: '#6A4A35', accent: '#C4552B', accent2: '#E2A23B', head: 'Shrikhand', headW: 400, name: 'Shrikhand', nameW: 400, body: 'DM Sans', bodyW: 500, orn: 'stripes' },
    tech: { title: 'Tech gradient', hint: 'Midnight blue to violet with a clean geometric sans.', bg: '#0B1030', bg2: '#3A1C71', ink: '#F4F5FF', muted: '#C3C7EA', accent: '#7CE0FF', head: 'Sora', headW: 700, name: 'Sora', nameW: 600, body: 'Inter', bodyW: 400, orn: 'glow', left: true },
    pastel: { title: 'Pastel', hint: 'Soft blush, lilac and mint shapes with a gentle rounded face.', bg: '#FFF6F4', ink: '#3B2F45', muted: '#6C5F78', accent: '#B66A9A', accent2: '#B9E3D3', accent3: '#D9CCF2', head: 'Quicksand', headW: 700, name: 'Fraunces', nameW: 600, body: 'Quicksand', bodyW: 500, orn: 'blobs' },
    mono: { title: 'Monochrome', hint: 'Black on white, heavy rules and a condensed grotesque: brutally plain.', bg: '#FFFFFF', ink: '#000000', muted: '#333333', accent: '#000000', head: 'Archivo', headW: 900, caps: true, name: 'Archivo', nameW: 800, body: 'Archivo', bodyW: 400, orn: 'heavy', left: true },
    botanical: { title: 'Botanical', hint: 'Cream with hand-drawn sprigs in olive, a soft italic serif.', bg: '#FBF7EE', ink: '#2F3A26', muted: '#5E6852', accent: '#6E7F45', head: 'Cormorant Garamond', headW: 600, caps: true, track: 0.14, name: 'Cormorant Garamond', nameW: 500, nameI: true, body: 'Lora', bodyW: 400, orn: 'botanical' },
    zen: { title: 'Zen', hint: 'Rice paper, an ink ring and one red seal mark; nothing more.', bg: '#F5F1E8', ink: '#1E1E1E', muted: '#5A5650', accent: '#B23A2E', head: 'Cormorant Garamond', headW: 400, name: 'Cormorant Garamond', nameW: 500, body: 'Jost', bodyW: 300, orn: 'enso', grain: 0.06 },
    geometric: { title: 'Bauhaus', hint: 'Primary circle, half disc and bar, with a geometric sans.', bg: '#F4F0E6', ink: '#1A1A1A', muted: '#4A4740', accent: '#D2442E', accent2: '#2F5DA8', accent3: '#E9B53F', head: 'Josefin Sans', headW: 700, caps: true, name: 'Josefin Sans', nameW: 700, body: 'Josefin Sans', bodyW: 400, orn: 'geo', left: true },
    navy: { title: 'Navy classic', hint: 'White, navy and a red rule: dependable and formal.', bg: '#FFFFFF', ink: '#14233F', muted: '#4E5B72', accent: '#A3262A', head: 'Libre Baskerville', headW: 700, name: 'Libre Baskerville', nameW: 400, nameI: true, body: 'Libre Baskerville', bodyW: 400, bodyK: 0.92, orn: 'double-thin' },
    letterpress: { title: 'Letterpress', hint: 'Cotton paper, a single deep ink, wood-type capitals and a slab.', bg: '#F2EDE3', ink: '#1F2A44', muted: '#4D5568', accent: '#1F2A44', head: 'Alfa Slab One', headW: 400, caps: true, track: 0.04, name: 'Zilla Slab', nameW: 700, body: 'Zilla Slab', bodyW: 400, orn: 'frame-thick', grain: 0.08 },
    coastal: { title: 'Coastal', hint: 'Sea blue, sand and a gentle wave line.', bg: '#F7F5EF', ink: '#123A4F', muted: '#4B6573', accent: '#2A7F9E', head: 'Raleway', headW: 700, caps: true, track: 0.12, name: 'Raleway', nameW: 300, body: 'Raleway', bodyW: 400, orn: 'wave' },
    terracotta: { title: 'Terracotta', hint: 'Baked clay and cream, an arch and a warm serif.', bg: '#F4E9DF', ink: '#4A2418', muted: '#7A4E3E', accent: '#B5532F', head: 'Young Serif', headW: 400, name: 'Young Serif', nameW: 400, body: 'DM Sans', bodyW: 400, orn: 'arch' },
    varsity: { title: 'Varsity', hint: 'College green and cream, slab capitals and a double stripe.', bg: '#FFFDF7', ink: '#123D2A', muted: '#3F5C4E', accent: '#123D2A', accent2: '#C99A2E', head: 'Roboto Slab', headW: 800, caps: true, name: 'Roboto Slab', nameW: 700, body: 'Roboto Slab', bodyW: 400, orn: 'stripe-double' },
    kraft: { title: 'Kraft', hint: 'Brown kraft board, black and white ink, a hand-stamped feel.', bg: '#C9A57B', ink: '#1C1712', muted: '#3A2F25', accent: '#1C1712', head: 'Bebas Neue', headW: 400, caps: true, track: 0.06, name: 'Bebas Neue', nameW: 400, body: 'Space Mono', bodyW: 400, orn: 'stamp', grain: 0.12 },
    neon: { title: 'Neon night', hint: 'Near-black, electric pink and cyan, a bold wide face.', bg: '#0C0A14', ink: '#FFFFFF', muted: '#C9C3DC', accent: '#FF4FA3', accent2: '#3EE6FF', head: 'Unbounded', headW: 700, name: 'Unbounded', nameW: 600, body: 'Inter', bodyW: 400, orn: 'neon', left: true }
  };

  var LUXURY = ['noir-gilt', 'private-bank', 'engraved-ivory', 'emerald-salon', 'bordeaux-reserve', 'champagne', 'marble-atelier', 'midnight-sapphire', 'atelier-blanc', 'heritage-crest'];
  var CLASSICS = ['corporate', 'scandi', 'deco', 'swiss', 'editorial', 'eco', 'retro', 'tech', 'pastel', 'mono', 'botanical', 'zen', 'geometric', 'navy', 'letterpress', 'coastal', 'terracotta', 'varsity', 'kraft', 'neon'];
  /* With "Your brand" on (M.activeBrand, set by LE.makers.build while the maker builds), the look's palette and type
     roles become the brand's (M.brandTheme); the maker's own contrast checks then run on the brand colours. */
  function look(id) {
    if (!LOOKS[id]) return null;
    var lk = Object.assign({ id: id }, LOOKS[id]);
    if (M.activeBrand && M.brandTheme) { lk = M.brandTheme(lk, M.activeBrand); M.activeBrand.used = 1; }
    return lk;
  }
  /* The style list for a maker: its own styles (kept, ids unchanged, group 'essentials'; the first stays the default),
     the luxury looks (group 'luxury'), then the established looks it does not already have. skip: look ids to leave out. */
  function styles(own, skip) {
    skip = skip || [];
    var ids = own.map(function (s) { return s.id; });
    var lux = LUXURY.filter(function (id) { return skip.indexOf(id) < 0; }).map(function (id) { return { id: id, name: LOOKS[id].title, group: 'luxury', hint: LOOKS[id].hint }; });
    var rest = CLASSICS.filter(function (id) { return skip.indexOf(id) < 0 && ids.indexOf(id) < 0; }).map(function (id) { return { id: id, name: LOOKS[id].title, hint: LOOKS[id].hint }; });
    /* The maker's own first style stays the default (styles[0]); the picker shows the Luxury group first anyway. */
    own = own.map(function (s) { return Object.assign({ group: 'essentials' }, s); });
    return own.slice(0, 1).concat(lux, own.slice(1), rest);
  }
  /* The page background for a look: a gradient when it has bg2, else its colour. */
  function background(lk) {
    return lk.bg2 ? { type: 'gradient', kind: 'linear', angle: 160, colors: [lk.bg, lk.bg2] } : lk.bg;
  }
  /* The colour text must read against for a look (the darker end of a gradient on dark looks, the lighter on light). */
  function under(C, lk) {
    if (!lk.bg2) return lk.bg;
    return C.isDark(lk.bg) ? (C.luminance(lk.bg) > C.luminance(lk.bg2) ? lk.bg : lk.bg2) : (C.luminance(lk.bg) < C.luminance(lk.bg2) ? lk.bg : lk.bg2);
  }

  M.luxe = { FOIL: FOIL, LOOKS: LOOKS, LUXURY: LUXURY, CLASSICS: CLASSICS, look: look, styles: styles, background: background, under: under,
    foilFill: foilFill, foilTone: foilTone, Art: Art, art: art, layer: layer, ornament: ornament, INNER: INNER };
  (M.luxeWait || []).splice(0).forEach(function (fn) { fn(M.luxe); });
})();
