/* JustEdit Expert: precision.
 *   X.calc('100+20', cur) -> 120. Maths in number fields: + - * / ( ) and %, and a leading operator works on the current
 *     value ('*2' doubles it, '+10' adds 10, '50%' is half of it). No eval: a small parser.
 *   X.precision.box(ids) -> { x, y, w, h } of the selection; .setBox(ids, { x, y, w, h }) moves or scales them together;
 *     .distribute(ids, 'h' | 'v', gap) spaces them by a fixed gap, left to right or top to bottom.
 *   Hold Alt over a layer: the distances from the selection to it are drawn on the canvas (as in Figma and Illustrator). */
(function (global) {
  'use strict';
  var X = global.LE && global.LE.expert;
  if (!X) return;
  var P = X.precision = X.precision || {};

  /* ---------- Maths ---------- */
  function parse(src) {
    var s = String(src).replace(/\s+/g, ''), i = 0;
    function peek() { return s[i]; }
    function num() {
      var m = /^\d*\.?\d+(?:e[+-]?\d+)?/i.exec(s.slice(i));
      if (!m) throw new Error('number');
      i += m[0].length; return parseFloat(m[0]);
    }
    function atom() {
      var c = peek();
      if (c === '-') { i++; return -atom(); }
      if (c === '+') { i++; return atom(); }
      if (c === '(') { i++; var v = expr(); if (peek() !== ')') throw new Error(')'); i++; return v; }
      return num();
    }
    function term() {
      var v = atom();
      for (;;) {
        var c = peek();
        if (c === '*') { i++; v *= atom(); } else if (c === '/') { i++; var d = atom(); if (!d) throw new Error('divide'); v /= d; } else return v;
      }
    }
    function expr() {
      var v = term();
      for (;;) { var c = peek(); if (c === '+') { i++; v += term(); } else if (c === '-') { i++; v -= term(); } else return v; }
    }
    var v = expr();
    if (i !== s.length) throw new Error('trailing');
    return v;
  }
  X.calc = function (text, cur) {
    var t = String(text == null ? '' : text).trim().replace(/,/g, '.').replace(/px$/i, '');
    if (!t) return null;
    try {
      if (/%$/.test(t)) return (cur || 0) * parse(t.slice(0, -1)) / 100;
      if (/^[*/+]/.test(t) && cur != null) return parse(String(cur) + t);
      var v = parse(t);
      return isFinite(v) ? v : null;
    } catch (e) { return null; }
  };

  /* ---------- Selection box ---------- */
  function scene() { return global.LEStudio && global.LEStudio.scene; }
  P.box = function (ids) {
    var s = scene(), x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    ids.forEach(function (id) { var l = s.layer(id); if (!l) return; x0 = Math.min(x0, l.x); y0 = Math.min(y0, l.y); x1 = Math.max(x1, l.x + l.w); y1 = Math.max(y1, l.y + l.h); });
    return x0 === Infinity ? null : { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  };
  P.setBox = function (ids, nb, key) {
    var c = global.LEStudio, s = c.scene, b = P.box(ids); if (!b) return;
    var t = Object.assign({}, b, nb), sx = t.w / (b.w || 1), sy = t.h / (b.h || 1);
    c.batch(function () {
      ids.forEach(function (id) {
        var l = s.layer(id); if (!l) return;
        var p = { x: t.x + (l.x - b.x) * sx, y: t.y + (l.y - b.y) * sy, w: Math.max(1, l.w * sx), h: Math.max(1, l.h * sy) };
        if (l.type === 'text' && sy !== 1) p.size = Math.max(1, l.size * sy);
        c.patch(id, p, key);
      });
    });
  };
  P.distribute = function (ids, axis, gap) {
    var c = global.LEStudio, s = c.scene, v = axis === 'v';
    var ls = ids.map(function (id) { return s.layer(id); }).filter(Boolean).sort(function (a, b) { return v ? a.y - b.y : a.x - b.x; });
    if (ls.length < 2) return;
    var at = v ? ls[0].y : ls[0].x;
    c.batch(function () {
      ls.forEach(function (l) { c.patch(l.id, v ? { y: at } : { x: at }); at += (v ? l.h : l.w) + gap; });
    });
  };
  /* The gap between neighbours when all gaps are equal, else null. */
  P.gapOf = function (ids, axis) {
    var s = scene(), v = axis === 'v';
    var ls = ids.map(function (id) { return s.layer(id); }).filter(Boolean).sort(function (a, b) { return v ? a.y - b.y : a.x - b.x; });
    if (ls.length < 2) return null;
    var g = null, ok = true;
    for (var i = 1; i < ls.length; i++) { var d = v ? ls[i].y - (ls[i - 1].y + ls[i - 1].h) : ls[i].x - (ls[i - 1].x + ls[i - 1].w); if (g == null) g = d; else if (Math.abs(d - g) > 0.5) ok = false; }
    return ok ? Math.round(g * 10) / 10 : null;
  };

  /* ---------- Alt-hover distances ---------- */
  var svg = null, hover = null, alt = false, wired = null;
  function clear() { if (svg) svg.innerHTML = ''; }
  function draw() {
    var s = scene();
    if (!s || !alt || !hover || !X.active || !X.active()) { clear(); return; }
    var sel = s.selection().filter(function (id) { return id !== hover; });
    var a = P.box(sel), b = P.box([hover]);
    if (!a || !b || !s._rectToScreen) { clear(); return; }
    if (!svg) {
      svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg.setAttribute('class', 'xp-measure'); svg.setAttribute('aria-hidden', 'true');
      svg.style.cssText = 'position:fixed;left:0;top:0;width:100vw;height:100vh;pointer-events:none;z-index:40;overflow:visible';
      document.body.appendChild(svg);
    }
    var A0 = s._rectToScreen(a), B0 = s._rectToScreen(b), out = [];
    var A = { x: A0.left, y: A0.top, w: A0.width, h: A0.height }, B = { x: B0.left, y: B0.top, w: B0.width, h: B0.height };
    function line(x1, y1, x2, y2, val) {
      if (Math.abs(val) < 0.05) return;
      var mx = (x1 + x2) / 2, my = (y1 + y2) / 2, t = String(Math.round(val * 10) / 10);
      out.push('<line x1="' + x1 + '" y1="' + y1 + '" x2="' + x2 + '" y2="' + y2 + '" stroke="#ff3d71" stroke-width="1"/><rect x="' + (mx - 4 - t.length * 3.5) + '" y="' + (my - 9) + '" width="' + (8 + t.length * 7) + '" height="18" rx="4" fill="#ff3d71"/><text x="' + mx + '" y="' + (my + 4) + '" fill="#fff" font-size="11" font-family="system-ui,sans-serif" text-anchor="middle" data-d="' + t + '">' + t + '</text>');
    }
    var cy = A.y + A.h / 2, cx = A.x + A.w / 2;
    var inside = a.x >= b.x && a.y >= b.y && a.x + a.w <= b.x + b.w && a.y + a.h <= b.y + b.h;
    if (inside) {
      line(B.x, cy, A.x, cy, a.x - b.x); line(A.x + A.w, cy, B.x + B.w, cy, (b.x + b.w) - (a.x + a.w));
      line(cx, B.y, cx, A.y, a.y - b.y); line(cx, A.y + A.h, cx, B.y + B.h, (b.y + b.h) - (a.y + a.h));
    } else {
      if (b.x >= a.x + a.w) line(A.x + A.w, cy, B.x, cy, b.x - (a.x + a.w));
      else if (b.x + b.w <= a.x) line(B.x + B.w, cy, A.x, cy, a.x - (b.x + b.w));
      if (b.y >= a.y + a.h) line(cx, A.y + A.h, cx, B.y, b.y - (a.y + a.h));
      else if (b.y + b.h <= a.y) line(cx, B.y + B.h, cx, A.y, a.y - (b.y + b.h));
    }
    svg.innerHTML = out.join('');
  }
  P.measure = function () { return svg ? [].map.call(svg.querySelectorAll('text'), function (t) { return +t.getAttribute('data-d'); }) : []; };
  P.wire = function () {
    var s = scene(); if (!s || wired === s) return;
    wired = s;
    s.on('hover', function (e) { hover = e && e.id; draw(); });
    function key(e) { var on = !!e.altKey; if (on !== alt) { alt = on; draw(); } }
    window.addEventListener('keydown', key, true); window.addEventListener('keyup', key, true);
    window.addEventListener('pointermove', key, true);
    window.addEventListener('blur', function () { alt = false; clear(); });
  };
  P.setHover = function (id) { hover = id; draw(); };   /* tests */
  P.setAlt = function (on) { alt = !!on; draw(); };
  if (X.on) X.on('tool', function () { P.wire(); });
  setTimeout(function () { P.wire(); }, 0);
})(window);
