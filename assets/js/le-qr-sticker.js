/* JustEdit: QR stickers (LE.qr.stickers). Docs: docs/QR.md "Stickers".
   A sticker is a designed treatment around a code: a "Scan me" speech bubble, a die-cut sticker with a white border
   and a soft shadow, a phone frame, an arrow call-out, a ribbon, a seal, a ticket stub, a table tent, "Pay here",
   "Follow us", "Wi-Fi", "Review us", "Menu", "Order here" and more. Plain data in, SVG or open-format layers out:

   - DESIGNS                         [{ id, name, group, label, sub, icon, color, font }]
   - svg(sk, spec, { square })       one SVG string (no script, no links): the art, the code and the words
   - layers(sk, spec, { x, y, w })   editable design layers (art, the code with its spec for "Edit QR", text) for one group
   - check(sk, spec)                 Promise<report>: the code's own check plus a test scan of the whole sticker
   - aspect(sk), clean(sk), ICONS, icon(id), iconPng(id, color, bg)

   sk = { design, text, sub, color, paper, icon }. Every design keeps the code on its own light tile with its quiet
   zone, so decoration never touches the modules. The code inside is any LE.qr style spec. Loads in a page and in Node. */
(function (global) {
  'use strict';
  var LE = global.LE = global.LE || {};
  var Q = LE.qr || (typeof require === 'function' ? (function () { try { return require('./le-qr.js'); } catch (e) { return null; } })() : null);

  function f(x) { var s = String(Math.round(x * 100) / 100); return s.replace(/^(-?)0\./, '$1.'); }
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function hex(c) { return Q.color.hex(c); }
  function ratio(a, b) { return Q.color.ratio(a, b); }
  function mix(a, b, t) { return Q.color.mix(a, b, t); }
  var INK = '#16141c', WHITE = '#ffffff';
  function on(bg) { return ratio(WHITE, bg) >= 4.5 ? WHITE : ratio(INK, bg) >= 4.5 ? INK : ratio(WHITE, bg) > ratio(INK, bg) ? WHITE : INK; }
  /* The same hue pushed darker (or lighter on a dark ground) until it reads at 4.5:1. */
  function readable(c, bg) {
    if (ratio(c, bg) >= 4.5) return c;
    var target = Q.color.lum(bg) > 0.4 ? '#000000' : WHITE;
    for (var t = 0.05; t <= 1.001; t += 0.05) { var m = mix(c, target, t); if (ratio(m, bg) >= 4.5) return m; }
    return target;
  }

  /* ---------- icons: drawn here (24-unit grid, round strokes), no third-party artwork ---------- */
  var ICONS = {
    scan: { name: 'Scan', d: 'M3 8V5a2 2 0 0 1 2-2h3M16 3h3a2 2 0 0 1 2 2v3M21 16v3a2 2 0 0 1-2 2h-3M8 21H5a2 2 0 0 1-2-2v-3M7 12h10' },
    phone: { name: 'Phone', d: 'M8 2h8a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2zM11 18.5h2' },
    wifi: { name: 'Wi-Fi', d: 'M2.5 8.8a14 14 0 0 1 19 0M5.6 12.3a9.5 9.5 0 0 1 12.8 0M8.8 15.7a5 5 0 0 1 6.4 0M12 19.4v.1' },
    rupee: { name: 'Rupee', d: 'M7 4h10M7 8.5h10M7 4h3.5a4.5 4.5 0 0 1 0 9H7l8 7' },
    card: { name: 'Payment', d: 'M3 6h18v12H3zM3 10h18M7 15h4' },
    heart: { name: 'Heart', d: 'M12 20s-7.2-4.3-9.2-9a5 5 0 0 1 9.2-4 5 5 0 0 1 9.2 4c-2 4.7-9.2 9-9.2 9z' },
    star: { name: 'Star', d: 'M12 3.2l2.7 5.5 6 .9-4.3 4.2 1 6-5.4-2.8-5.4 2.8 1-6-4.3-4.2 6-.9z' },
    utensils: { name: 'Menu', d: 'M6 3v6.5a2 2 0 0 0 4 0V3M8 3v18M17 21V3c-2.2 1.2-3.2 3.8-3.2 7.4V14H17' },
    bag: { name: 'Shopping bag', d: 'M5 8h14l-1.2 13H6.2L5 8zM9 8V6.5a3 3 0 0 1 6 0V8' },
    chat: { name: 'Chat', d: 'M4 5h16v11H10l-5 4v-4H4z' },
    pin: { name: 'Place', d: 'M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21zM12 12a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z' },
    calendar: { name: 'Date', d: 'M4 6h16v14H4zM4 10h16M8 3v5M16 3v5' },
    cup: { name: 'Coffee', d: 'M4 9h12v4.5a5.5 5.5 0 0 1-5.5 5.5h-1A5.5 5.5 0 0 1 4 13.5V9zM16 10.5h1.5a2.5 2.5 0 0 1 0 5H16M7.5 3.5v2.5M11.5 3.5v2.5' },
    gift: { name: 'Gift', d: 'M4 11h16v10H4zM3 7h18v4H3zM12 7v14M12 7c-1-2.5-4.5-4-5.3-2s2.3 2 5.3 2zm0 0c1-2.5 4.5-4 5.3-2S15 7 12 7z' },
    user: { name: 'Contact', d: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.5 21a7.5 7.5 0 0 1 15 0' },
    camera: { name: 'Camera', d: 'M4 7.5h3.2L9 5h6l1.8 2.5H20V19H4zM12 16.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z' },
    mail: { name: 'Email', d: 'M3 5.5h18v13H3zM3.5 6.5l8.5 6.5 8.5-6.5' },
    link: { name: 'Link', d: 'M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1' },
    ticket: { name: 'Ticket', d: 'M3 7.5V5h18v2.5a2.5 2.5 0 0 0 0 5V19H3v-6.5a2.5 2.5 0 0 0 0-5zM15 5v14' },
    music: { name: 'Music', d: 'M9 18V5l11-2v13M9 18a3 3 0 1 1-3-3 3 3 0 0 1 3 3zM20 16a3 3 0 1 1-3-3 3 3 0 0 1 3 3z' },
    play: { name: 'Video', d: 'M4 5h16v14H4zM10 9l5 3-5 3z' },
    download: { name: 'Download', d: 'M12 3v12M7 10l5 5 5-5M4 20h16' }
  };
  function iconPath(id, x, y, s, color, sw) {
    var ic = ICONS[id];
    if (!ic) return '';
    var k = s / 24;
    return '<g transform="translate(' + f(x) + ' ' + f(y) + ') scale(' + f(k * 100) / 100 + ')"><path d="' + ic.d + '" fill="none" stroke="' + color + '" stroke-width="' + f(sw || 2) + '" stroke-linecap="round" stroke-linejoin="round"/></g>';
  }
  /* An icon as its own small SVG (for an icon layer or a centre logo). */
  function icon(id, color, bg) {
    var ic = ICONS[id];
    if (!ic) return '';
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">' + (bg ? '<rect width="24" height="24" rx="6" fill="' + bg + '"/>' : '') + '<g transform="translate(3 3) scale(.75)"><path d="' + ic.d + '" fill="none" stroke="' + (color || INK) + '" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></g></svg>';
  }
  /* iconPng(id, color, bg, px) → Promise<data:image/png> (browser): a centre logo for a code, made from an icon. */
  function iconPng(id, color, bg, px) {
    px = px || 160;
    return new Promise(function (ok, no) {
      if (typeof document === 'undefined') { no(new Error('needs a browser')); return; }
      var im = new Image();
      im.onload = function () { var c = document.createElement('canvas'); c.width = c.height = px; c.getContext('2d').drawImage(im, 0, 0, px, px); ok(c.toDataURL('image/png')); };
      im.onerror = function () { no(new Error('The icon could not be drawn.')); };
      im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(icon(id, color, bg).replace('<svg ', '<svg width="' + px + '" height="' + px + '" '));
    });
  }

  /* ---------- drawing pieces (sticker units: the code is usually 100 units wide) ---------- */
  function rect(x, y, w, h, r, fill, extra) { return '<rect x="' + f(x) + '" y="' + f(y) + '" width="' + f(w) + '" height="' + f(h) + '"' + (r ? ' rx="' + f(r) + '"' : '') + ' fill="' + fill + '"' + (extra || '') + '/>'; }
  function circ(cx, cy, r, fill, extra) { return '<circle cx="' + f(cx) + '" cy="' + f(cy) + '" r="' + f(r) + '" fill="' + fill + '"' + (extra || '') + '/>'; }
  function path(d, fill, extra) { return '<path d="' + d + '" fill="' + fill + '"' + (extra || '') + '/>'; }
  function stroke(c, w, more) { return ' stroke="' + c + '" stroke-width="' + f(w) + '"' + (more || ''); }
  /* A soft shadow from stacked translucent copies (no filters, so it survives every sanitiser and renderer). */
  function shadow(x, y, w, h, r, round) {
    var out = '';
    [[1.2, 0.09], [2.6, 0.06], [4.2, 0.04]].forEach(function (s) {
      out += round ? circ(x, y + s[0], w + s[0] * 0.6, '#000000', ' fill-opacity="' + s[1] + '"') : rect(x - s[0] * 0.4, y + s[0], w + s[0] * 0.8, h + s[0] * 0.4, r + s[0] * 0.4, '#000000', ' fill-opacity="' + s[1] + '"');
    });
    return out;
  }
  function topRounded(x, y, w, h, r) { return 'M' + f(x) + ' ' + f(y + h) + 'V' + f(y + r) + 'A' + f(r) + ' ' + f(r) + ' 0 0 1 ' + f(x + r) + ' ' + f(y) + 'H' + f(x + w - r) + 'A' + f(r) + ' ' + f(r) + ' 0 0 1 ' + f(x + w) + ' ' + f(y + r) + 'V' + f(y + h) + 'Z'; }
  function stars(cx, cy, s, n, color) {
    var out = '', gap = s * 0.28, w = n * s + (n - 1) * gap, x0 = cx - w / 2;
    for (var i = 0; i < n; i++) out += '<g transform="translate(' + f(x0 + i * (s + gap)) + ' ' + f(cy - s / 2) + ') scale(' + f(s / 24 * 100) / 100 + ')"><path d="' + ICONS.star.d + '" fill="' + color + '"/></g>';
    return out;
  }
  /* A scalloped (rosette) circle. */
  function scallop(cx, cy, r, bumps, depth) {
    var d = '', step = Math.PI * 2 / bumps;
    for (var i = 0; i <= bumps; i++) {
      var a = i * step - Math.PI / 2, x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r;
      if (!i) { d = 'M' + f(x) + ' ' + f(y); continue; }
      var am = a - step / 2, mx = cx + Math.cos(am) * (r + depth), my = cy + Math.sin(am) * (r + depth);
      d += 'Q' + f(mx) + ' ' + f(my) + ' ' + f(x) + ' ' + f(y);
    }
    return d + 'Z';
  }
  /* A postage-stamp edge: a rectangle with round bites along every side. */
  function perforated(x, y, w, h, r, gap) {
    function edge(x0, y0, x1, y1) {
      var len = Math.hypot(x1 - x0, y1 - y0), n = Math.max(2, Math.round(len / gap)), dx = (x1 - x0) / n, dy = (y1 - y0) / n, s = '';
      for (var i = 0; i < n; i++) {
        var ax = x0 + dx * (i + 0.5) - dx / 2 * 0.5, ay = y0 + dy * (i + 0.5) - dy / 2 * 0.5, bx = x0 + dx * (i + 0.5) + dx / 2 * 0.5, by = y0 + dy * (i + 0.5) + dy / 2 * 0.5;
        s += 'L' + f(ax) + ' ' + f(ay) + 'A' + f(r) + ' ' + f(r) + ' 0 0 0 ' + f(bx) + ' ' + f(by);
      }
      return s + 'L' + f(x1) + ' ' + f(y1);
    }
    return 'M' + f(x) + ' ' + f(y) + edge(x, y, x + w, y) + edge(x + w, y, x + w, y + h) + edge(x + w, y + h, x, y + h) + edge(x, y + h, x, y) + 'Z';
  }

  /* ---------- the designs ---------- */
  /* Each layout(o) returns { W, H, code: { x, y, s }, art, texts: [{ k, x, y, w, h, size, weight, font, color, align, italic, upper, track, rot }] }.
     o: { label, sub, color (main), ink (words on main), paper, dark (words on paper), accent (main, readable on paper), icon, iconInk }. */
  var SANS = 'Plus Jakarta Sans', ROUND = 'Fredoka', HEAVY = 'Archivo Black', SERIF = 'Playfair Display', HAND = 'Caveat', COND = 'Bebas Neue', GROT = 'Space Grotesk';
  function T(k, x, y, w, h, size, o) { return Object.assign({ k: k, x: x, y: y, w: w, h: h, size: size, weight: 700, font: SANS, align: 'center' }, o || {}); }
  var DESIGNS = [
    { id: 'bubble', name: 'Speech bubble', group: 'scan', label: 'Scan me!', icon: '', color: '#1D4ED8', font: ROUND,
      layout: function (o) {
        return { W: 124, H: 162, code: { x: 12, y: 54, s: 100 },
          art: rect(10, 3, 104, 36, 18, o.color) + path('M53 37L62 49L71 37Z', o.color) + rect(5.5, 51.5, 113, 107, 13, o.paper, stroke(o.color, 3)),
          texts: [T('label', 14, 5, 96, 32, 19, { color: o.ink, font: ROUND })] };
      } },
    { id: 'bubble-up', name: 'Bubble below', group: 'scan', label: 'Scan me', icon: 'scan', color: '#BE185D', font: ROUND,
      layout: function (o) {
        return { W: 124, H: 164, code: { x: 12, y: 8, s: 100 },
          art: rect(5.5, 5.5, 113, 105, 13, o.paper, stroke(o.color, 3)) + path('M53 126L62 113L71 126Z', o.color) + rect(10, 124, 104, 37, 18.5, o.color) + iconPath(o.icon, 22, 133, 19, o.ink, 2.4),
          texts: [T('label', o.icon ? 42 : 14, 126, o.icon ? 66 : 96, 33, 18, { color: o.ink, font: ROUND })] };
      } },
    { id: 'badge', name: 'Rounded badge', group: 'scan', label: 'Scan me', icon: '', color: '#0F172A', font: SANS,
      layout: function (o) {
        return { W: 124, H: 156, code: { x: 12, y: 12, s: 100 },
          art: rect(0, 0, 124, 156, 22, o.color) + rect(8, 8, 108, 108, 14, o.paper),
          texts: [T('label', 10, 118, 104, 34, 19, { color: o.ink, upper: true, track: 0.06, weight: 800 })] };
      } },
    { id: 'diecut', name: 'Die-cut sticker', group: 'scan', label: 'Scan me', icon: 'phone', color: '#C2410C', font: ROUND,
      layout: function (o) {
        return { W: 132, H: 170, code: { x: 16, y: 16, s: 100 },
          art: shadow(0, 0, 132, 166, 26) + rect(0, 0, 132, 166, 26, WHITE, stroke('#000000', 0.6, ' stroke-opacity=".08"')) + rect(8, 8, 116, 150, 19, o.color) + iconPath(o.icon, 22, 124, 22, o.ink, 2.4),
          texts: [T('label', o.icon ? 46 : 14, 120, o.icon ? 70 : 104, 32, 19, { color: o.ink, font: ROUND })] };
      } },
    { id: 'circle', name: 'Round sticker', group: 'scan', label: 'Scan me', icon: '', color: '#047857', font: ROUND,
      layout: function (o) {
        return { W: 184, H: 188, code: { x: 50, y: 32, s: 84 },
          art: shadow(92, 92, 91, 0, 0, true) + circ(92, 92, 91, WHITE) + circ(92, 92, 84, o.color),
          texts: [T('label', 52, 122, 80, 26, 17, { color: o.ink, font: ROUND })] };
      } },
    { id: 'phone', name: 'Phone frame', group: 'scan', label: 'Scan me', sub: 'Point your camera here', icon: '', color: '#7C3AED', font: SANS,
      layout: function (o) {
        var body = '#1b1a20';
        return { W: 124, H: 214, code: { x: 12, y: 34, s: 100 },
          art: shadow(0, 0, 124, 212, 24) + rect(0, 0, 124, 212, 24, body) + rect(6, 6, 112, 200, 18, o.paper) + rect(46, 12, 32, 7, 3.5, body) + path('M6 140H118V188A18 18 0 0 1 100 206H24A18 18 0 0 1 6 188Z', o.color) + rect(47, 196, 30, 3.5, 1.75, mix(o.color, WHITE, 0.55)),
          texts: [T('label', 12, 146, 100, 26, 19, { color: o.ink, weight: 800 }), T('sub', 12, 172, 100, 16, 9.5, { color: o.ink, weight: 500 })] };
      } },
    { id: 'arrow', name: 'Arrow call-out', group: 'scan', label: 'Scan me', sub: 'to see more', icon: '', color: '#DC2626', font: HAND,
      layout: function (o) {
        return { W: 236, H: 128, code: { x: 124, y: 14, s: 100 },
          art: shadow(0, 0, 236, 126, 18) + rect(0, 0, 236, 126, 18, o.paper) + rect(116, 6, 114, 114, 12, o.paper, stroke(o.color, 2.5)) +
            path('M30 92C44 112 78 112 104 80', 'none', stroke(o.accent, 3.2, ' stroke-linecap="round"')) + path('M94 80L105 78L104 90', 'none', stroke(o.accent, 3.2, ' stroke-linecap="round" stroke-linejoin="round"')),
          texts: [T('label', 8, 14, 104, 42, 30, { color: o.accent, font: HAND }), T('sub', 8, 54, 104, 22, 15, { color: o.dark, font: HAND, weight: 700 })] };
      } },
    { id: 'arrow-down', name: 'Arrow above', group: 'scan', label: 'Scan me', icon: '', color: '#0E7490', font: HAND,
      layout: function (o) {
        return { W: 128, H: 186, code: { x: 14, y: 72, s: 100 },
          art: shadow(0, 0, 128, 184, 18) + rect(0, 0, 128, 184, 18, o.paper) + path('M82 40C96 50 88 62 68 66', 'none', stroke(o.accent, 3, ' stroke-linecap="round"')) + path('M74 58L66 66L76 71', 'none', stroke(o.accent, 3, ' stroke-linecap="round" stroke-linejoin="round"')),
          texts: [T('label', 8, 6, 112, 36, 30, { color: o.accent, font: HAND })] };
      } },
    { id: 'brackets', name: 'Scan corners', group: 'scan', label: 'Scan to open', icon: '', color: '#2563EB', font: SANS,
      layout: function (o) {
        var c = o.accent, sw = 4, L = 22, x0 = 6, y0 = 6, x1 = 122, y1 = 122;
        var d = 'M' + x0 + ' ' + (y0 + L) + 'V' + (y0 + 6) + 'Q' + x0 + ' ' + y0 + ' ' + (x0 + 6) + ' ' + y0 + 'H' + (x0 + L) + 'M' + (x1 - L) + ' ' + y0 + 'H' + (x1 - 6) + 'Q' + x1 + ' ' + y0 + ' ' + x1 + ' ' + (y0 + 6) + 'V' + (y0 + L) +
          'M' + x1 + ' ' + (y1 - L) + 'V' + (y1 - 6) + 'Q' + x1 + ' ' + y1 + ' ' + (x1 - 6) + ' ' + y1 + 'H' + (x1 - L) + 'M' + (x0 + L) + ' ' + y1 + 'H' + (x0 + 6) + 'Q' + x0 + ' ' + y1 + ' ' + x0 + ' ' + (y1 - 6) + 'V' + (y1 - L);
        return { W: 128, H: 158, code: { x: 14, y: 14, s: 100 },
          art: shadow(0, 0, 128, 156, 16) + rect(0, 0, 128, 156, 16, o.paper) + path(d, 'none', stroke(c, sw, ' stroke-linecap="round"')),
          texts: [T('label', 8, 126, 112, 26, 16, { color: c, weight: 800 })] };
      } },
    { id: 'pill', name: 'Top tab', group: 'scan', label: 'Scan me', icon: '', color: '#9333EA', font: SANS,
      layout: function (o) {
        return { W: 124, H: 144, code: { x: 12, y: 30, s: 100 },
          art: rect(1.5, 17.5, 121, 125, 16, o.paper, stroke(o.color, 3)) + rect(20, 0, 84, 32, 16, o.color),
          texts: [T('label', 24, 1, 76, 30, 16, { color: o.ink, upper: true, track: 0.08, weight: 800 })] };
      } },
    { id: 'ribbon', name: 'Ribbon banner', group: 'scan', label: 'Scan me', icon: '', color: '#B91C1C', font: SERIF,
      layout: function (o) {
        var dk = mix(o.color, '#000000', 0.3);
        return { W: 136, H: 146, code: { x: 18, y: 8, s: 100 },
          art: rect(11.5, 1.5, 113, 123, 10, o.paper, stroke(mix(o.color, WHITE, 0.6), 2)) + path('M0 112H18V142H0L7 127Z', dk) + path('M136 112H118V142H136L129 127Z', dk) + path('M12 136L18 142V136Z', '#000000', ' fill-opacity=".35"') + path('M124 136L118 142V136Z', '#000000', ' fill-opacity=".35"') + rect(12, 104, 112, 32, 0, o.color),
          texts: [T('label', 16, 106, 104, 28, 18, { color: o.ink, font: SERIF, italic: true })] };
      } },
    { id: 'seal', name: 'Rosette seal', group: 'scan', label: 'Scan me', icon: '', color: '#B45309', font: SERIF,
      layout: function (o) {
        return { W: 200, H: 200, code: { x: 56, y: 44, s: 88 },
          art: path(scallop(100, 100, 92, 28, 7), o.color) + circ(100, 100, 84, o.paper) + circ(100, 100, 78, 'none', stroke(o.color, 1.6, ' stroke-dasharray="3 3"')),
          texts: [T('label', 58, 136, 84, 24, 16, { color: o.accent, font: SERIF, italic: true })] };
      } },
    { id: 'ticket', name: 'Ticket stub', group: 'event', label: 'Scan to enter', icon: '', color: '#0F766E', font: COND,
      layout: function (o) {
        var left = 'M10 0H118A8 8 0 0 0 126 8V116A8 8 0 0 0 118 124H10A10 10 0 0 1 0 114V10A10 10 0 0 1 10 0Z', right = 'M126 8A8 8 0 0 0 134 0H202A10 10 0 0 1 212 10V114A10 10 0 0 1 202 124H134A8 8 0 0 0 126 116Z';
        return { W: 212, H: 124, code: { x: 13, y: 12, s: 100 },
          art: path(left, o.paper, stroke(mix(o.color, WHITE, 0.55), 1.4)) + path(right, o.color) + path('M126 14V110', 'none', stroke(o.paper, 2, ' stroke-dasharray="4 4"')),
          texts: [T('label', 114, 47, 110, 30, 26, { color: o.ink, font: COND, weight: 400, track: 0.06, rot: -90 })] };
      } },
    { id: 'tent', name: 'Table tent', group: 'place', label: 'Menu', sub: 'Scan to order', icon: '', color: '#14532D', font: SERIF,
      layout: function (o) {
        return { W: 148, H: 184, code: { x: 24, y: 48, s: 100 },
          art: path('M18 0H130L148 184H0Z', o.color) + path('M24 6H124', 'none', stroke(mix(o.color, WHITE, 0.4), 1)),
          texts: [T('label', 22, 9, 104, 36, 26, { color: o.ink, font: SERIF, italic: true, weight: 700 }), T('sub', 14, 154, 120, 22, 11, { color: o.ink, weight: 700, upper: true, track: 0.1 })] };
      } },
    { id: 'pay', name: 'Pay here', group: 'shop', label: 'Pay here', sub: 'Scan with any UPI app', icon: 'rupee', color: '#1E3A8A', font: SANS,
      layout: function (o) {
        return { W: 124, H: 176, code: { x: 12, y: 48, s: 100 },
          art: shadow(0, 0, 124, 174, 16) + rect(1.5, 1.5, 121, 171, 15, o.paper, stroke(o.color, 3)) + path(topRounded(0, 0, 124, 42, 16), o.color) + iconPath(o.icon, 14, 10, 22, o.ink, 2.4),
          texts: [T('label', 38, 6, 78, 30, 19, { color: o.ink, weight: 800, align: 'left' }), T('sub', 8, 150, 108, 18, 9.5, { color: o.dark, weight: 600 })] };
      } },
    { id: 'follow', name: 'Follow us', group: 'shop', label: 'Follow us', sub: '', icon: 'camera', color: '#C026D3', font: SANS,
      layout: function (o) {
        return { W: 124, H: 172, code: { x: 12, y: 60, s: 100 },
          art: shadow(0, 0, 124, 170, 20) + rect(0, 0, 124, 170, 20, o.color) + iconPath(o.icon, 51, 8, 22, o.ink, 2.2),
          texts: [T('label', 8, 31, 108, 26, 20, { color: o.ink, weight: 800 })] };
      } },
    { id: 'wifi', name: 'Wi-Fi', group: 'place', label: 'Free Wi-Fi', sub: 'Scan to join', icon: 'wifi', color: '#0369A1', font: SANS,
      layout: function (o) {
        return { W: 128, H: 200, code: { x: 14, y: 76, s: 100 },
          art: shadow(0, 0, 128, 198, 18) + rect(0, 0, 128, 198, 18, o.paper) + iconPath(o.icon, 44, 8, 40, o.accent, 2.4),
          texts: [T('label', 8, 48, 112, 26, 20, { color: o.dark, weight: 800 }), T('sub', 8, 178, 112, 16, 11, { color: o.accent, weight: 700, upper: true, track: 0.08 })] };
      } },
    { id: 'review', name: 'Review us', group: 'shop', label: 'Review us', sub: 'Tell us how we did', icon: '', color: '#CA8A04', font: SANS,
      layout: function (o) {
        var band = readable(o.color, WHITE);
        return { W: 124, H: 184, code: { x: 12, y: 62, s: 100 },
          art: shadow(0, 0, 124, 182, 16) + rect(0, 0, 124, 182, 16, o.paper) + path(topRounded(0, 0, 124, 54, 16), band) + stars(62, 14, 14, 5, '#FFD54A'),
          texts: [T('label', 8, 28, 108, 24, 18, { color: on(band), weight: 800 }), T('sub', 8, 164, 108, 14, 9.5, { color: o.dark, weight: 600 })] };
      } },
    { id: 'menu', name: 'Menu', group: 'place', label: 'Menu', sub: 'Scan to see the menu', icon: 'utensils', color: '#7F1D1D', font: SERIF,
      layout: function (o) {
        return { W: 132, H: 204, code: { x: 16, y: 74, s: 100 },
          art: rect(0, 0, 132, 204, 4, o.paper) + rect(5, 5, 122, 194, 2, 'none', stroke(o.accent, 1.6)) + rect(9, 9, 114, 186, 1, 'none', stroke(o.accent, 0.7)) + iconPath(o.icon, 55, 15, 22, o.accent, 1.8) + path('M46 70H86', 'none', stroke(o.accent, 0.9)),
          texts: [T('label', 14, 38, 104, 30, 26, { color: o.accent, font: SERIF, italic: true }), T('sub', 14, 178, 104, 14, 9.5, { color: o.dark, weight: 500, font: SANS, upper: true, track: 0.12 })] };
      } },
    { id: 'order', name: 'Order here', group: 'shop', label: 'Order here', sub: '', icon: 'bag', color: '#E11D48', font: HEAVY,
      layout: function (o) {
        return { W: 124, H: 174, code: { x: 12, y: 62, s: 100 },
          art: shadow(0, 0, 124, 172, 16) + rect(0, 0, 124, 172, 16, o.color) + circ(62, 20, 15, o.ink) + iconPath(o.icon, 52, 10, 20, o.color, 2.2),
          texts: [T('label', 8, 37, 108, 22, 17, { color: o.ink, font: HEAVY, weight: 400, upper: true })] };
      } },
    { id: 'tag', name: 'Hang tag', group: 'shop', label: 'Scan me', icon: '', color: '#065F46', font: GROT,
      layout: function (o) {
        return { W: 124, H: 184, code: { x: 12, y: 40, s: 100 },
          art: path('M30 0H94L124 30V174A10 10 0 0 1 114 184H10A10 10 0 0 1 0 174V30Z', o.color) + circ(62, 18, 6.5, o.paper) + circ(62, 18, 6.5, 'none', stroke(mix(o.color, '#000000', 0.3), 1.2)),
          texts: [T('label', 8, 144, 108, 32, 20, { color: o.ink, font: GROT, weight: 700 })] };
      } },
    { id: 'polaroid', name: 'Instant photo', group: 'fun', label: 'scan me :)', icon: '', color: '#F59E0B', font: HAND,
      layout: function (o) {
        return { W: 128, H: 160, code: { x: 14, y: 14, s: 100 },
          art: shadow(0, 0, 128, 158, 3) + rect(0, 0, 128, 158, 3, o.paper) + rect(44, -1, 40, 12, 1, o.color, ' fill-opacity=".72"'),
          texts: [T('label', 8, 118, 112, 36, 28, { color: o.dark, font: HAND })] };
      } },
    { id: 'neon', name: 'Neon glow', group: 'fun', label: 'SCAN ME', icon: '', color: '#22D3EE', font: COND,
      layout: function (o) {
        var dark = '#0b0d12', glow = readable(o.color, dark);
        return { W: 128, H: 164, code: { x: 14, y: 14, s: 100 },
          art: rect(0, 0, 128, 164, 18, dark) + rect(5, 5, 118, 154, 14, 'none', stroke(glow, 10, ' stroke-opacity=".12"')) + rect(5, 5, 118, 154, 14, 'none', stroke(glow, 5, ' stroke-opacity=".25"')) + rect(5, 5, 118, 154, 14, 'none', stroke(glow, 2)),
          texts: [T('label', 10, 120, 108, 34, 28, { color: glow, font: COND, weight: 400, track: 0.08 })] };
      } },
    { id: 'stamp', name: 'Postage stamp', group: 'fun', label: 'Scan me', icon: '', color: '#1E40AF', font: SERIF,
      layout: function (o) {
        return { W: 128, H: 158, code: { x: 14, y: 14, s: 100 },
          art: path(perforated(0, 0, 128, 158, 3.2, 9), o.color) + rect(7, 7, 114, 144, 2, o.paper) + rect(10, 10, 108, 138, 1, 'none', stroke(o.color, 0.8)),
          texts: [T('label', 12, 118, 104, 28, 20, { color: o.accent, font: SERIF, italic: true })] };
      } }
  ];
  var BY = {};
  DESIGNS.forEach(function (d) { BY[d.id] = d; });
  var GROUPS = { scan: 'Scan me', shop: 'Shop and pay', place: 'Café, menu and Wi-Fi', event: 'Events', fun: 'Playful' };
  var COLORS = ['#1D4ED8', '#0F172A', '#DC2626', '#047857', '#7C3AED', '#C2410C', '#BE185D', '#0E7490', '#B45309', '#14532D', '#9F1239', '#A16207'];

  /* ---------- the spec ---------- */
  function clean(sk) {
    sk = sk && typeof sk === 'object' ? sk : {};
    var d = BY[sk.design] || DESIGNS[0];
    var o = { design: d.id, text: String(sk.text == null ? d.label : sk.text).replace(/[\u0000-\u001f\u007f]/g, ' ').slice(0, 28) };
    if (sk.sub != null || d.sub != null) o.sub = String(sk.sub == null ? d.sub || '' : sk.sub).replace(/[\u0000-\u001f\u007f]/g, ' ').slice(0, 40);
    o.color = hex(sk.color) || d.color;
    o.paper = hex(sk.paper) || WHITE;
    o.icon = sk.icon === '' || sk.icon === 'none' ? '' : ICONS[sk.icon] ? sk.icon : d.icon || '';
    return o;
  }
  function opts(sk) {
    var paper = sk.paper, c = sk.color;
    return { label: sk.text, sub: sk.sub || '', color: c, ink: on(c), paper: paper, dark: readable(INK, paper), accent: readable(c, paper), icon: sk.icon };
  }
  function geo(sk) { sk = clean(sk); return { sk: sk, d: BY[sk.design], g: BY[sk.design].layout(opts(sk)) }; }
  function aspect(sk) { var g = geo(sk).g; return g.W / g.H; }
  /* The code inside a sticker: the person's style without its own frame, always on a light tile. */
  function codeSpec(spec) {
    var s = Q.clean(spec || {});
    delete s.frame;
    if (!s.bg) s.bg = WHITE;
    if (s.quiet == null || s.quiet < 3) s.quiet = Math.max(3, s.quiet == null ? 4 : s.quiet);
    return s;
  }
  function fit(t, text) {
    var s = String(text || '');
    if (t.upper) s = s.toUpperCase();
    var w = t.rot ? t.w : t.w, k = t.font === HEAVY ? 0.74 : t.font === COND ? 0.56 : t.font === HAND ? 0.62 : t.font === SERIF ? 0.55 : t.upper ? 0.68 : 0.58;
    var size = Math.min(t.size, w / Math.max(3, s.length * (k + (t.track || 0))));
    return { text: s, size: Math.max(4, size) };
  }
  var STACK = { 'Plus Jakarta Sans': 'system-ui,-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif', Fredoka: 'ui-rounded,system-ui,-apple-system,Segoe UI,Roboto,Arial,sans-serif', 'Archivo Black': 'Arial Black,Impact,system-ui,sans-serif', 'Playfair Display': 'Georgia,Times New Roman,serif', Caveat: 'Segoe Print,Bradley Hand,Comic Sans MS,cursive', 'Bebas Neue': 'Impact,Haettenschweiler,Arial Narrow,sans-serif', 'Space Grotesk': 'system-ui,-apple-system,Segoe UI,Roboto,Arial,sans-serif' };
  function textSvg(t, text) {
    if (t.hidden || !String(text || '').trim()) return '';
    var ft = fit(t, text), x = t.align === 'left' ? t.x : t.align === 'right' ? t.x + t.w : t.x + t.w / 2, y = t.y + t.h / 2 + ft.size * 0.35;
    var anchor = t.align === 'left' ? 'start' : t.align === 'right' ? 'end' : 'middle';
    var tr = t.rot ? ' transform="rotate(' + t.rot + ' ' + f(t.x + t.w / 2) + ' ' + f(t.y + t.h / 2) + ')"' : '';
    return '<text x="' + f(x) + '" y="' + f(y) + '"' + tr + ' font-family="' + esc("'" + t.font + "'," + (STACK[t.font] || 'sans-serif')) + '" font-size="' + f(ft.size) + '" font-weight="' + (t.weight || 700) + '"' + (t.italic ? ' font-style="italic"' : '') + (t.track ? ' letter-spacing="' + f(t.track * ft.size) + '"' : '') + ' text-anchor="' + anchor + '" fill="' + t.color + '">' + esc(ft.text) + '</text>';
  }
  function words(sk, t) { return t.k === 'sub' ? sk.sub : sk.text; }
  /* The code's SVG body, placed in sticker units. */
  function codeBody(spec, c) {
    var m = Q.svg(spec, { plain: false }), vb = /viewBox="0 0 ([\d.]+) ([\d.]+)"/.exec(m), w = vb ? Number(vb[1]) : 1;
    var inner = m.replace(/^<svg[^>]*>/, '').replace(/<\/svg>$/, ''), k = c.s / w;
    /* ids inside the code (gradients, clips) get a prefix so two stickers on one page never share them */
    var pre = 'sk' + Math.round(c.x * 7 + c.y * 13 + c.s) + '-';
    inner = inner.replace(/id="(q[a-z][\w]*)"/g, 'id="' + pre + '$1"').replace(/url\(#(q[a-z][\w]*)\)/g, 'url(#' + pre + '$1)');
    return '<g transform="translate(' + f(c.x) + ' ' + f(c.y) + ') scale(' + (Math.round(k * 10000) / 10000) + ')">' + inner + '</g>';
  }
  /* svg(sk, spec, { square, code: false }) → markup. square: centred in a square viewBox (for a square slot in a maker). */
  function svg(sk, spec, o) {
    o = o || {};
    var G = geo(sk), g = G.g, s = G.sk, body = g.art;
    if (o.code !== false) body += codeBody(codeSpec(spec), g.code);
    g.texts.forEach(function (t) { body += textSvg(t, words(s, t)); });
    var W = g.W, H = g.H, pad = o.pad || 2, vx = -pad, vy = -pad, vw = W + 2 * pad, vh = H + 2 * pad;
    if (o.square) { var side = Math.max(vw, vh); vx -= (side - vw) / 2; vy -= (side - vh) / 2; vw = vh = side; }
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="' + f(vx) + ' ' + f(vy) + ' ' + f(vw) + ' ' + f(vh) + '">' + body + '</svg>';
  }
  function svgAspect(sk, o) { var g = geo(sk).g, pad = (o && o.pad) || 2; return o && o.square ? 1 : (g.W + 2 * pad) / (g.H + 2 * pad); }

  /* layers(sk, spec, { x, y, w, id }) → open-format layers, back to front: the art (one svg layer), the code (an svg
     layer with assetId "qr:code" and its spec, so Edit QR works) and each line of words as a text layer. The studio
     groups them (one undo step). */
  function layers(sk, spec, box) {
    box = box || {};
    var G = geo(sk), g = G.g, s = G.sk, u = (Number(box.w) || 480) / g.W, x0 = Number(box.x) || 0, y0 = Number(box.y) || 0, id = String(box.id || 'qr-sticker');
    var cs = codeSpec(spec), out = [];
    function R(n) { return Math.round(n * 100) / 100; }
    out.push({ id: id + '-art', type: 'svg', assetId: 'qr:sticker', name: 'Sticker · ' + G.d.name, svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + f(g.W) + ' ' + f(g.H) + '">' + g.art + '</svg>', x: R(x0), y: R(y0), w: R(g.W * u), h: R(g.H * u) });
    out.push({ id: id + '-code', type: 'svg', assetId: 'qr:code', name: 'QR · ' + String(cs.text).slice(0, 30), svg: Q.svg(cs, { plain: false }), qr: cs, x: R(x0 + g.code.x * u), y: R(y0 + g.code.y * u), w: R(g.code.s * u), h: R(g.code.s * u) });
    g.texts.forEach(function (t, i) {
      var text = words(s, t);
      if (t.hidden || !String(text || '').trim()) return;
      var ft = fit(t, text), size = ft.size * u, lh = 1.15, th = Math.max(size * lh * 1.06, 1);
      var l = { id: id + '-' + t.k + (i ? '-' + i : ''), type: 'text', name: t.k === 'sub' ? 'Sticker line' : 'Sticker words', text: ft.text, font: t.font, weight: t.weight || 700, italic: !!t.italic, size: R(size), color: t.color, align: t.align || 'center', lineHeight: lh,
        x: R(x0 + t.x * u), y: R(y0 + (t.y + t.h / 2) * u - th / 2), w: R(t.w * u), h: R(th) };
      if (t.track) l.letterSpacing = R(t.track * size);
      if (t.rot) l.rotation = t.rot;
      out.push(l);
    });
    return out;
  }

  /* check(sk, spec) → Promise<report>: LE.qr.check on the code, then the whole sticker drawn at a small and a large
     size and read back. A sticker fails when the code alone would, or when the drawn sticker does not scan. */
  function check(sk, spec, o) {
    o = o || {};
    var cs = codeSpec(spec), g = geo(sk).g;
    return Q.check(cs, { quick: o.quick }).then(function (r) {
      if (!r.ok || typeof document === 'undefined') return r;
      var n = (Q.inspect(cs).version * 4 + 17) + 2 * cs.quiet, a = svgAspect(sk), frac = g.code.s / (g.W + 4);
      var small = Math.round(Math.max(160, Math.min(900, 4.2 * n / frac))), large = Math.round(Math.max(320, Math.min(1600, 9 * n / frac)));
      return Q.readBack(svg(sk, cs), cs.text, { aspect: a, widths: o.quick ? [large] : [small, large] }).then(function (b) {
        r.sticker = { decoded: b.decoded, widths: b.widths };
        if (b.decoded === false) {
          r.ok = false;
          r.notes.unshift({ level: 'fail', code: 'sticker', text: 'The code does not scan inside this sticker. Pick another sticker, or a plainer code look.', fix: { label: 'Use square dots', patch: { shape: 'square', eye: { outer: 'square', inner: 'square' } } } });
        }
        return r;
      });
    });
  }

  /* ---------- a visual picker (studio maker forms and the QR maker): real renders of the person's own code ---------- */
  function thumbSrc(markup) { return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(markup); }
  /* looks(): the QR looks a maker offers, [{ id, name, kind: 'standard' | 'code' | 'sticker' }] (ids from LE.makers.QR_LOOKS when present). */
  function looks() {
    var list = LE.makers && LE.makers.QR_LOOKS ? LE.makers.QR_LOOKS : [['standard', 'Standard']].concat(DESIGNS.map(function (d) { return [d.id, d.name]; }));
    return list.map(function (x) { return { id: x[0], name: x[1], kind: x[0] === 'standard' ? 'standard' : BY[x[0]] ? 'sticker' : 'code' }; });
  }
  /* markupFor(lookId, text) → SVG for a maker's square slot: the standard code, a code look, or a sticker. */
  var MAKER_CODE = { fg: '#111111', bg: '#ffffff', quiet: 3, ec: 'M', shape: 'square', eye: { outer: 'square', inner: 'square' } };
  function markupFor(lookId, text) {
    text = String(text || ' ');
    if (BY[lookId]) return svg({ design: lookId }, Object.assign({}, MAKER_CODE, { text: text }), { square: true });
    var st = lookId && lookId !== 'standard' ? Q.preset(lookId) : null;
    return Q.svg(st ? Q.withStyle(text, Object.assign({ quiet: 3 }, st)) : Object.assign({}, MAKER_CODE, { text: text }), { plain: false });
  }
  /* picker(host, { text, value, onPick }) draws one button per look with a real render; returns { set(value), redraw(text) }. */
  function picker(host, o) {
    o = o || {};
    var box = document.createElement('div'), value = o.value || 'standard', text = o.text || 'https://justedit.io/';
    box.className = 'qrs-picker';
    box.setAttribute('role', 'group');
    box.setAttribute('aria-label', o.label || 'QR style');
    function draw() {
      box.innerHTML = '';
      looks().forEach(function (lk) {
        var b = document.createElement('button');
        b.type = 'button'; b.className = 'qrs-card'; b.setAttribute('data-look', lk.id); b.setAttribute('data-le-help', 'qr-look-' + (lk.kind === 'sticker' ? 'sticker-' + lk.id : lk.id));
        b.setAttribute('aria-pressed', lk.id === value ? 'true' : 'false'); b.title = lk.name;
        var im = new Image(); im.alt = ''; im.width = im.height = 72; im.decoding = 'async';
        try { im.src = thumbSrc(markupFor(lk.id, text.length > 120 ? 'https://justedit.io/' : text)); } catch (e) { /* too long for a thumbnail */ }
        var sp = document.createElement('span'); sp.textContent = lk.name;
        b.appendChild(im); b.appendChild(sp);
        b.onclick = function () { value = lk.id; [].forEach.call(box.children, function (c) { c.setAttribute('aria-pressed', c === b ? 'true' : 'false'); }); if (o.onPick) o.onPick(lk.id); };
        box.appendChild(b);
      });
    }
    draw();
    host.appendChild(box);
    return { el: box, set: function (v) { value = v || 'standard'; draw(); }, redraw: function (t) { if (t && t !== text) { text = t; draw(); } } };
  }

  Q.stickers = {
    DESIGNS: DESIGNS.map(function (d) { return { id: d.id, name: d.name, group: d.group, label: d.label, sub: d.sub || '', icon: d.icon || '', color: d.color, font: d.font }; }),
    GROUPS: GROUPS, COLORS: COLORS, ICONS: ICONS,
    clean: clean, svg: svg, aspect: svgAspect, layers: layers, check: check, codeSpec: codeSpec, geometry: function (sk) { return geo(sk).g; },
    icon: icon, iconPng: iconPng, looks: looks, markupFor: markupFor, picker: picker, has: function (id) { return !!BY[id]; }
  };
  if (typeof module === 'object' && module.exports) module.exports = Q.stickers;
})(typeof window !== 'undefined' ? window : typeof globalThis !== 'undefined' ? globalThis : this);
