/* Quick maker: "Scan to pay" poster (V19a). A UPI QR built from the person's own UPI ID and name, or any payment
   link they paste. Nothing is invented: without an ID (or link) the poster shows an empty code box. */
(function () {
  'use strict';
  var LE = window.LE;
  if (!LE || !LE.makers) return;

  var UPI_RE = '^[a-zA-Z0-9][a-zA-Z0-9._-]{1,255}@[a-zA-Z][a-zA-Z0-9.]{1,63}$';
  var LINK_RE = '^([hH][tT][tT][pP][sS]?|[uU][pP][iI]):\\/\\/\\S{3,}$';

  function amountText(a) { return a ? Number(a).toFixed(2) : ''; }
  /* The standard UPI deep link (NPCI "upi://pay"): pa, pn, am, cu, tn. The ID is kept as typed (validated to a safe
     character set, so @ stays literal); the name and note are percent-encoded. Returns '' when the ID or name is missing. */
  function upiLink(v) {
    var id = String(v.upiId || '').trim(), name = String(v.payee || '').trim();
    if (!id || !name || !new RegExp(UPI_RE).test(id)) return '';
    var s = 'upi://pay?pa=' + id + '&pn=' + encodeURIComponent(name);
    if (v.amount) s += '&am=' + amountText(v.amount);
    s += '&cu=INR';
    if (v.note) s += '&tn=' + encodeURIComponent(v.note);
    return s;
  }
  function payload(v) {
    if ((v.mode || 'upi') === 'link') return v.link && new RegExp(LINK_RE).test(v.link) ? v.link : '';
    return upiLink(v);
  }
  function shortLink(u) { return String(u || '').replace(/^https?:\/\//i, '').replace(/\/$/, ''); }

  var STYLES = {
    counter: { bg: '#0F5F5A', card: '#FFFFFF', ink: '#13201F', muted: '#4A5A58', head: 'Plus Jakarta Sans', body: 'Inter', mono: 'JetBrains Mono', radius: 4, upper: false },
    bold: { bg: '#FFCF3F', card: null, ink: '#16131C', muted: '#3F3A46', head: 'Archivo Black', body: 'Inter', mono: 'JetBrains Mono', radius: 0, upper: true },
    minimal: { bg: '#FFFFFF', card: null, ink: '#111111', muted: '#4D4D4D', head: 'Inter', body: 'Inter', mono: 'IBM Plex Mono', radius: 0, upper: false },
    kraft: { bg: '#E7D8BC', card: '#FFFDF7', ink: '#2F2418', muted: '#5C4C38', head: 'Pacifico', body: 'DM Sans', mono: 'Space Mono', radius: 2, upper: false },
    dark: { bg: '#121216', card: null, ink: '#F4F2EE', muted: '#B9B6C2', head: 'Space Grotesk', body: 'Space Grotesk', mono: 'JetBrains Mono', radius: 3, upper: false }
  };

  /* ---------- Styled set: ten luxury counter cards (group 'luxury') and the well-known payment-poster styles ---------- */
  function r1(n) { return Math.round(n * 10) / 10; }
  function svgDoc(w, h, body) { return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + r1(w) + ' ' + r1(h) + '">' + body + '</svg>'; }
  function cornersSvg(w, h, len, c, s) {
    var o = s / 2, d = 'M' + o + ' ' + len + 'V' + o + 'H' + len + 'M' + (w - len) + ' ' + o + 'H' + (w - o) + 'V' + len + 'M' + (w - o) + ' ' + (h - len) + 'V' + (h - o) + 'H' + (w - len) + 'M' + len + ' ' + (h - o) + 'H' + o + 'V' + (h - len);
    return svgDoc(w, h, '<path d="' + d + '" stroke="' + c + '" stroke-width="' + r1(s) + '" stroke-linecap="round" fill="none"/>');
  }
  function archFrameSvg(w, h, c, s) { var o = s / 2, r = w / 2 - o; return svgDoc(w, h, '<path d="M' + o + ' ' + (h - o) + 'V' + r1(r + o) + 'A' + r1(r) + ' ' + r1(r) + ' 0 0 1 ' + r1(w - o) + ' ' + r1(r + o) + 'V' + (h - o) + 'Z" stroke="' + c + '" stroke-width="' + r1(s) + '" fill="none"/>'); }
  function awningSvg(w, h, a, b) {
    var n = 8, sw = w / n, d = '';
    for (var i = 0; i < n; i++) d += '<path d="M' + r1(i * sw) + ' 0H' + r1((i + 1) * sw) + 'V' + r1(h * 0.72) + 'A' + r1(sw / 2) + ' ' + r1(h * 0.28) + ' 0 0 1 ' + r1(i * sw) + ' ' + r1(h * 0.72) + 'Z" fill="' + (i % 2 ? b : a) + '"/>';
    return svgDoc(w, h, d);
  }
  function diamondRule(w, h, c) { var m = h / 2, d = h * 0.3, cx = w / 2, s = Math.max(1.5, h * 0.07); return svgDoc(w, h, '<path d="M0 ' + r1(m) + 'H' + r1(cx - d * 2.4) + 'M' + r1(cx + d * 2.4) + ' ' + r1(m) + 'H' + r1(w) + '" stroke="' + c + '" stroke-width="' + r1(s) + '"/><path d="M' + r1(cx) + ' ' + r1(m - d) + 'L' + r1(cx + d) + ' ' + r1(m) + 'L' + r1(cx) + ' ' + r1(m + d) + 'L' + r1(cx - d) + ' ' + r1(m) + 'Z" fill="' + c + '"/>'); }

  var LUX = 'luxury';
  /* lay: page (on the page) | card (a card on the colour) | band (a colour band holds the heading)
     tile: the code's surround (plain | hair | corners | shadow | brutal | round), frame (double | single | corners | arch). */
  var SET2 = [
    { id: 'maison', name: 'Maison ivory', group: LUX, hint: 'Ivory, a double frame, a gold-edged code', lay: 'page', bg: '#F5F0E6', ink: '#1E1A15', muted: '#6B5F4F', acc: '#A8875A', head: 'Cormorant Garamond', hw: 500, hi: true, body: 'Jost', mono: 'Jost', tile: 'hair', frame: 'double', orn: true, lux: true },
    { id: 'noir', name: 'Noir and gold', group: LUX, hint: 'Black lacquer, Bodoni, a gold hairline', lay: 'page', bg: '#0D0C0B', ink: '#F4EEE3', muted: '#BDB3A3', acc: '#C9A66B', head: 'Bodoni Moda', hw: 400, body: 'Montserrat', mono: 'Montserrat', tile: 'hair', frame: 'single', orn: true, lux: true },
    { id: 'emerald', name: 'Emerald salon', group: LUX, hint: 'Deep green, gold corners, Cinzel', lay: 'page', bg: '#0E3A2D', ink: '#F3EEDF', muted: '#C9C1A8', acc: '#CDB27A', head: 'Cinzel', hw: 500, body: 'Montserrat', mono: 'Montserrat', tile: 'hair', frame: 'corners', orn: true, lux: true },
    { id: 'bordeaux', name: 'Bordeaux', group: LUX, hint: 'Wine red, Playfair italic, cream card', lay: 'card', bg: '#4A1420', card: '#FBF5EC', ink: '#2A1418', muted: '#6A4C4F', acc: '#9A6A3A', head: 'Playfair Display', hw: 400, hi: true, body: 'Jost', mono: 'Jost', tile: 'hair', orn: true, lux: true, radius: 0.6 },
    { id: 'private', name: 'Private bank', group: LUX, hint: 'Navy, Garamond, a fine gold rule', lay: 'page', bg: '#0F1C2E', ink: '#F1ECE2', muted: '#AEB6C4', acc: '#B89A62', head: 'EB Garamond', hw: 500, body: 'Montserrat', mono: 'Montserrat', tile: 'hair', frame: 'single', orn: true, lux: true },
    { id: 'champagne', name: 'Champagne', group: LUX, hint: 'A champagne gradient and Prata', lay: 'page', grad: ['#F6EBDA', '#E2CBA6'], bg: '#ECDBC0', ink: '#2E241A', muted: '#5E4E3C', acc: '#8F6E3E', head: 'Prata', hw: 400, body: 'Jost', mono: 'Jost', tile: 'hair', frame: 'single', orn: true, lux: true },
    { id: 'marble', name: 'Marble', group: LUX, hint: 'Pale stone, a black serif', lay: 'page', grad: ['#F7F6F3', '#E3E0DA'], bg: '#EDEBE6', ink: '#121212', muted: '#4E4B46', acc: '#121212', head: 'Libre Caslon Text', hw: 400, hi: true, body: 'Inter', mono: 'Inter', tile: 'hair', frame: 'double', lux: true },
    { id: 'concierge', name: 'Concierge', group: LUX, hint: 'An ivory card on forest green with a monogram', lay: 'card', bg: '#173328', card: '#FBF7EE', ink: '#1F1B15', muted: '#6B5F4F', acc: '#A8875A', head: 'Cormorant Garamond', hw: 600, body: 'Jost', mono: 'Jost', tile: 'hair', monogram: true, lux: true, radius: 0.4 },
    { id: 'riviera', name: 'Riviera arch', group: LUX, hint: 'Sea blue on sand inside a fine arch', lay: 'page', bg: '#EFE6D6', ink: '#16324F', muted: '#3E5770', acc: '#16324F', head: 'Libre Caslon Text', hw: 400, hi: true, body: 'Jost', mono: 'Jost', tile: 'hair', frame: 'arch', lux: true },
    { id: 'pearl', name: 'Pearl and blush', group: LUX, hint: 'Blush tones, a script heading', lay: 'page', grad: ['#F7EDEA', '#EBD5CF'], bg: '#F1E1DC', ink: '#3B2026', muted: '#6E4C52', acc: '#A9727B', head: 'Great Vibes', hw: 400, hs: 1.3, body: 'Jost', mono: 'Jost', tile: 'hair', frame: 'single', orn: true, lux: true },

    { id: 'scan', name: 'Scan corners', hint: 'White, blue scan brackets, a clean sans', lay: 'page', bg: '#FFFFFF', ink: '#0F172A', muted: '#475569', acc: '#2563EB', head: 'Inter', hw: 800, body: 'Inter', mono: 'JetBrains Mono', tile: 'corners' },
    { id: 'band', name: 'Colour band', hint: 'The heading on a colour band', lay: 'band', bg: '#FFFFFF', ink: '#111827', muted: '#4B5563', acc: '#0F766E', head: 'Plus Jakarta Sans', hw: 800, body: 'Inter', mono: 'JetBrains Mono', tile: 'shadow' },
    { id: 'saffron', name: 'Saffron', hint: 'A warm saffron card with marigold edges', lay: 'card', bg: '#F28C28', card: '#FFFBF3', ink: '#3A1D08', muted: '#6B4423', acc: '#C2410C', head: 'Poppins', hw: 700, body: 'Poppins', mono: 'IBM Plex Mono', tile: 'round', dots: true, radius: 3 },
    { id: 'market', name: 'Market stall', hint: 'A striped awning above the code', lay: 'page', bg: '#FFFDF7', ink: '#1E3A2B', muted: '#4A5E50', acc: '#2F7D4F', head: 'Bricolage Grotesque', hw: 800, body: 'DM Sans', mono: 'Space Mono', tile: 'round', awning: true },
    { id: 'neon', name: 'Neon', hint: 'Black, a glowing code tile, mono', lay: 'page', bg: '#050505', ink: '#EDEDED', muted: '#A3A3A3', acc: '#39FF88', head: 'Geist Mono', hw: 700, body: 'Geist Mono', mono: 'Geist Mono', tile: 'glow' },
    { id: 'pastel', name: 'Pastel card', hint: 'A rounded white card on lilac', lay: 'card', bg: '#E6E1FA', card: '#FFFFFF', ink: '#191530', muted: '#55506B', acc: '#6B4EFF', head: 'Plus Jakarta Sans', hw: 800, body: 'Plus Jakarta Sans', mono: 'JetBrains Mono', tile: 'round', radius: 4 },
    { id: 'gradient', name: 'Vivid gradient', hint: 'A bright gradient around a white card', lay: 'card', grad: ['#4F46E5', '#DB2777'], bg: '#9435A6', card: '#FFFFFF', ink: '#1A1033', muted: '#4D4466', acc: '#7C3AED', head: 'Outfit', hw: 800, body: 'Outfit', mono: 'JetBrains Mono', tile: 'round', radius: 4, gradAccent: true },
    { id: 'swiss', name: 'Swiss', hint: 'Rules, a red square, grotesque type', lay: 'page', bg: '#FFFFFF', ink: '#111111', muted: '#4A4A4A', acc: '#E2231A', head: 'Inter Tight', hw: 700, body: 'Inter Tight', mono: 'IBM Plex Mono', tile: 'plain', swiss: true, left: true },
    { id: 'brutal', name: 'Brutalist', hint: 'Thick borders and a hard shadow', lay: 'page', bg: '#FF90E8', ink: '#0A0A0A', muted: '#0A0A0A', acc: '#0A0A0A', head: 'Archivo Black', hw: 400, upper: true, body: 'Space Mono', mono: 'Space Mono', tile: 'brutal' },
    { id: 'chalk', name: 'Café board', hint: 'A chalkboard with a white code card', lay: 'page', bg: '#22362D', ink: '#F4F1E8', muted: '#D8D4C8', acc: '#F2D16B', head: 'Caveat', hw: 700, hs: 1.25, body: 'Caveat', bs: 1.3, mono: 'Space Mono', tile: 'round', board: true },
    { id: 'retro', name: 'Retro sunset', hint: 'Seventies stripes and a soft fat serif', lay: 'page', bg: '#F6E7CB', ink: '#3B1F12', muted: '#6B3A22', acc: '#E0612B', head: 'Shrikhand', hw: 400, body: 'DM Sans', mono: 'Space Mono', tile: 'round', stripes: true },
    { id: 'midnight', name: 'Midnight glow', hint: 'Dark with soft colour glows', lay: 'page', bg: '#0B0D17', ink: '#F2F4FA', muted: '#AAB0C4', acc: '#8B9BFF', head: 'Sora', hw: 700, body: 'Sora', mono: 'JetBrains Mono', tile: 'round', glow: true },
    { id: 'newsprint', name: 'Newsprint', hint: 'Heavy rules and an old-style serif', lay: 'page', bg: '#F0ECE2', ink: '#161512', muted: '#4D4A42', acc: '#161512', head: 'Libre Caslon Text', hw: 700, body: 'Libre Franklin', mono: 'IBM Plex Mono', tile: 'plain', news: true },
    { id: 'sticker', name: 'Sticker', hint: 'A die-cut sticker with a dashed cut line', lay: 'card', bg: '#DDE7F0', card: '#FFFFFF', ink: '#14213D', muted: '#46536E', acc: '#FF6B35', head: 'Fredoka', hw: 700, body: 'Fredoka', mono: 'JetBrains Mono', tile: 'round', radius: 7, cut: true },
    { id: 'playful', name: 'Playful', hint: 'Bright blobs and rounded type', lay: 'page', bg: '#FFE7B8', ink: '#2B1838', muted: '#5B4868', acc: '#FF5C8A', head: 'Fredoka', hw: 700, body: 'Fredoka', mono: 'JetBrains Mono', tile: 'round', blobs: true, tintBg: true }
  ];
  var BY = {};
  SET2.forEach(function (s) { BY[s.id] = s; });

  function styled(v, env, T0) {
    var W = env.W, H = env.H, C = env.color;
    var T = Object.assign({}, T0);
    var mode = v.mode || 'upi';
    if (v.accent) {
      if (T.gradAccent) { T.grad = [C.shade(v.accent, 0.2), C.tint(v.accent, 0.12)]; T.bg = v.accent; T.acc = v.accent; }
      else if (T.tintBg) { T.bg = C.tint(v.accent, 0.8); T.acc = v.accent; }
      else if (T.lay === 'card') { T.bg = C.isDark(v.accent) ? v.accent : C.shade(v.accent, 0.45); }
      else T.acc = v.accent;
    }
    var u = Math.min(W, H * 0.72) / 100;
    var code = payload(v);
    var page = env.page(T.grad ? { type: 'gradient', kind: 'linear', angle: 150, colors: T.grad.slice() } : T.bg);
    var L = [];
    var M = 6.5 * u;
    var card = T.lay === 'card' ? { x: M, y: M, w: W - 2 * M, h: H - 2 * M } : { x: 0, y: 0, w: W, h: H };
    var under = T.lay === 'card' ? T.card : T.grad ? C.mix(T.grad[0], T.grad[1], 0.5) : T.bg;
    var pad = (T.lux ? 12 : 8) * u;
    var inner = { x: card.x + pad, y: card.y + pad, w: card.w - 2 * pad, h: card.h - 2 * pad };
    var bandH = 0;
    if (T.lay === 'band') { bandH = Math.round(H * 0.24); inner = { x: pad, y: bandH + 5 * u, w: W - 2 * pad, h: H - bandH - 5 * u - pad }; }
    if (T.awning) { inner.y += 12 * u; inner.h -= 12 * u; }
    if (T.news) { inner.y += 3 * u; inner.h -= 3 * u; }
    if (T.frame === 'arch') { inner = { x: W * 0.17, y: H * 0.2, w: W * 0.66, h: H * 0.72 }; }
    var ink = C.readable(under, [T.ink, '#16131C', '#FFFFFF']);
    var muted = C.ensure(T.muted, under, 4.5);
    var acc = C.ensure(T.acc, under, 4.5);
    var al = T.left ? 'left' : 'center';

    var QR = code ? env.qr(code, { id: 'qr', name: mode === 'upi' ? 'UPI QR code' : 'Payment QR code', x: 0, y: 0, w: 1, h: 1, color: '#111111', background: '#FFFFFF', quiet: 4, level: 'M' }) : null;
    function blocks(s, q) {
      var out = [], y = 0, x = inner.x, w = inner.w;
      function push(l, gap) { l.y = y; out.push(l); y += l.h + (gap || 0); return l; }
      if (T.monogram && v.payee) {
        var md = 9 * u * s, letter = String(v.payee).replace(/[^A-Za-zÀ-ɏ]/g, '').charAt(0).toUpperCase() || 'P';
        var ring = env.ellipse({ id: 'monogram-ring', name: 'Monogram ring', x: x + (w - md) / 2, y: 0, w: md, h: md, fill: { type: 'none' }, stroke: { width: Math.max(2, 0.25 * u), color: T.acc } });
        push(ring, 0);
        var mt = env.text({ id: 'monogram', name: 'Monogram', text: letter, x: ring.x, y: ring.y, w: md, h: md, valign: 'middle', font: T.head, weight: 500, size: md * 0.5, align: 'center', color: acc });
        out.push(mt); y += 3 * u * s;
      }
      if (T.swiss) { push(env.rect({ id: 'square', name: 'Red square', x: x, y: 0, w: 5 * u, h: 5 * u, fill: T.acc }), 3 * u * s); }
      if (v.payee && T.lay !== 'band') push(env.text({ id: 'payee-top', name: 'Payee', text: v.payee, x: x, y: 0, w: w, font: T.body, weight: T.lux ? 500 : 700, size: (T.lux ? 3 : 3.6) * u * s * (T.bs || 1), min: 1.8 * u, maxLines: 2, uppercase: T.body !== 'Caveat', tracking: T.lux ? 0.3 : 0.12, align: al, color: T.lux ? acc : T.lay === 'band' ? C.readable(acc, ['#FFFFFF']) : acc, balance: true }), 1.6 * u * s);
      var hd = v.heading || 'Scan to pay';
      var hdL = env.text({ id: 'heading', name: 'Heading', text: hd, x: x, y: 0, w: w, font: T.head, weight: T.hw, italic: !!T.hi, size: 11 * u * s * (T.hs || 1), min: 4 * u, maxLines: 2, uppercase: !!T.upper, lineHeight: T.head === 'Great Vibes' ? 1.2 : 1.05, tracking: T.lux ? 0 : -0.02, align: al, color: ink, balance: al === 'center' });
      if (T.lay !== 'band') push(hdL, 3 * u * s);
      if (T.orn) push(env.svg({ id: 'ornament', name: 'Ornament', markup: diamondRule(22 * u, 2.4 * u, T.acc), x: x + (w - 22 * u) / 2, y: 0, w: 22 * u, h: 2.4 * u }), 3.2 * u * s);
      var qx = T.left ? x : x + (w - q) / 2;
      var tl = T.tile;
      if (code) {
        var qrl = Object.assign({}, QR, { x: qx, y: 0, w: q, h: q });
        var e = tl === 'plain' ? 0 : tl === 'corners' ? 3.4 * u : 2.2 * u;
        var box = { x: qx - e, y: y, w: q + 2 * e, h: q + 2 * e };
        if (tl === 'hair') {
          out.push(env.rect({ id: 'qr-tile', name: 'Code tile', x: box.x, y: box.y, w: box.w, h: box.h, fill: '#FFFFFF' }));
          out.push(env.rect({ id: 'qr-frame', name: 'Code frame', x: box.x - 1.4 * u, y: box.y - 1.4 * u, w: box.w + 2.8 * u, h: box.h + 2.8 * u, fill: { type: 'none' }, stroke: { width: Math.max(2, 0.22 * u), color: T.acc } }));
        } else if (tl === 'corners') {
          out.push(env.rect({ id: 'qr-tile', name: 'Code tile', x: box.x, y: box.y, w: box.w, h: box.h, radius: 2 * u, fill: '#FFFFFF' }));
          out.push(env.svg({ id: 'qr-corners', name: 'Scan corners', markup: cornersSvg(box.w + 3 * u, box.h + 3 * u, 8 * u, T.acc, 1.2 * u), x: box.x - 1.5 * u, y: box.y - 1.5 * u, w: box.w + 3 * u, h: box.h + 3 * u }));
        } else if (tl === 'brutal') {
          out.push(env.rect({ id: 'qr-shadow', name: 'Shadow', x: box.x + 2 * u, y: box.y + 2 * u, w: box.w, h: box.h, fill: '#0A0A0A' }));
          out.push(env.rect({ id: 'qr-tile', name: 'Code tile', x: box.x, y: box.y, w: box.w, h: box.h, fill: '#FFFFFF', stroke: { width: 1 * u, color: '#0A0A0A' } }));
        } else if (tl === 'glow') {
          out.push(env.rect({ id: 'qr-glow', name: 'Glow', x: box.x - 1.2 * u, y: box.y - 1.2 * u, w: box.w + 2.4 * u, h: box.h + 2.4 * u, radius: 3.4 * u, fill: T.acc, shadow: { color: C.rgba(T.acc, 0.7), blur: 6 * u, x: 0, y: 0 } }));
          out.push(env.rect({ id: 'qr-tile', name: 'Code tile', x: box.x, y: box.y, w: box.w, h: box.h, radius: 2.4 * u, fill: '#FFFFFF' }));
        } else if (tl !== 'plain') {
          out.push(env.rect({ id: 'qr-tile', name: 'Code tile', x: box.x, y: box.y, w: box.w, h: box.h, radius: tl === 'round' ? 3 * u : 1.5 * u, fill: '#FFFFFF', stroke: under === '#FFFFFF' || C.contrast(under, '#FFFFFF') < 1.3 ? { width: Math.max(2, 0.3 * u), color: C.mix('#FFFFFF', T.ink, 0.15) } : null, shadow: tl === 'shadow' ? { color: 'rgba(15,23,42,.16)', blur: 5 * u, x: 0, y: 1.6 * u } : null }));
        }
        qrl.y = y + e; out.push(qrl); y += box.h + 4 * u * s;
      } else {
        var phBg = '#FFFFFF';
        out.push(env.rect({ id: 'qr-placeholder', name: 'Code goes here', x: qx, y: y, w: q, h: q, fill: phBg, stroke: { width: 0.4 * u, color: C.mix(phBg, T.ink, 0.4), dash: [1.6 * u, 1.2 * u] }, radius: 2 * u }));
        var ph = env.text({ id: 'qr-hint', name: 'Code hint', text: mode === 'upi' ? 'Add your UPI ID and payee name to make the code' : 'Paste your payment link to make the code', x: qx + q * 0.12, y: 0, w: q * 0.76, font: T.body === 'Caveat' ? 'DM Sans' : T.body, weight: 700, size: 3.2 * u, min: 1.8 * u, maxLines: 4, align: 'center', color: C.readable(phBg, [T.muted, '#333333']), balance: true });
        ph.y = y + (q - ph.h) / 2; out.push(ph);
        y += q + 4 * u * s;
      }
      if (mode === 'upi' && v.amount) push(env.text({ id: 'amount', name: 'Amount', text: '₹' + Number(v.amount).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }), x: x, y: 0, w: w, font: T.lux ? T.head : 'Inter', weight: T.lux ? 500 : 700, size: 6.4 * u * s, min: 3 * u, maxLines: 1, align: al, color: ink }), 1.2 * u * s);
      if (mode === 'upi' && v.note) push(env.text({ id: 'note', name: 'Note', text: v.note, x: x, y: 0, w: w, font: T.body, weight: 400, size: 3 * u * s * (T.bs || 1), min: 2 * u, maxLines: 2, align: al, color: muted, balance: true }), 2.4 * u * s);
      if (mode === 'upi' && v.upiId) {
        push(env.text({ id: 'upi-label', name: 'UPI ID label', text: 'UPI ID', x: x, y: 0, w: w, font: T.body === 'Caveat' ? 'DM Sans' : T.body, weight: T.lux ? 500 : 700, size: 2.5 * u * s, min: 1.6 * u, maxLines: 1, uppercase: true, tracking: T.lux ? 0.3 : 0.16, align: al, color: muted }), 0.6 * u * s);
        push(env.text({ id: 'upi-id', name: 'UPI ID', text: v.upiId, x: x, y: 0, w: w, font: T.mono, weight: T.lux ? 500 : 700, size: (T.lux ? 4.2 : 5) * u * s, min: 1.5 * u, maxLines: 1, tracking: T.lux ? 0.04 : 0, align: al, color: ink }), 2.2 * u * s);
      }
      if (mode === 'link' && v.link) push(env.text({ id: 'link', name: 'Link', text: shortLink(v.link), x: x, y: 0, w: w, font: T.mono, weight: 400, size: 3.4 * u * s, min: 1.5 * u, maxLines: 3, align: al, color: ink }), 2.2 * u * s);
      if (v.accepted) push(env.text({ id: 'accepted', name: 'Accepted apps', text: v.accepted, x: x, y: 0, w: w, font: T.body, weight: T.lux ? 400 : 700, italic: false, size: 3.4 * u * s * (T.bs || 1), min: 1.8 * u, maxLines: 2, align: al, color: acc, balance: true }), 1.6 * u * s);
      var foot = mode === 'upi' && v.payee ? 'Check that your app shows “' + v.payee + '” before you pay.' : 'Check the name your app shows before you pay.';
      push(env.text({ id: 'check', name: 'Check line', text: foot, x: x, y: 0, w: w, font: T.body === 'Caveat' ? 'DM Sans' : T.body, weight: 400, size: 2.6 * u * s, min: 1.5 * u, maxLines: 3, align: al, color: muted, balance: true }));
      return { layers: out, h: y };
    }
    var qMax = Math.min(inner.w * (env.square ? 0.5 : 0.74), 60 * u), qMin = Math.max(W * 0.25, Math.min(inner.w * 0.42, 36 * u));
    var res, s = 1, q = qMax;
    for (var i = 0; i < 16; i++) {
      res = blocks(s, q);
      if (res.h <= inner.h) break;
      if (q > qMin) q = Math.max(qMin, q - (res.h - inner.h));
      else s = Math.max(0.5, s * 0.92);
    }
    var y0 = inner.y + (inner.h - res.h) / 2;
    res.layers.forEach(function (l) { l.y += y0; });

    /* Decoration under the words */
    if (T.glow) {
      L.push(env.ellipse({ id: 'glow', name: 'Glow', x: -W * 0.4, y: -H * 0.2, w: W * 1.2, h: W * 1.2, fill: { type: 'radial', colors: [C.rgba(T.acc, 0.45), C.rgba(T.acc, 0)] } }));
      L.push(env.ellipse({ id: 'glow-2', name: 'Glow', x: W * 0.3, y: H * 0.55, w: W * 1.1, h: W * 1.1, fill: { type: 'radial', colors: [C.rgba('#E25CFF', 0.3), C.rgba('#E25CFF', 0)] } }));
    }
    if (T.blobs) {
      L.push(env.ellipse({ id: 'blob', name: 'Blob', x: -W * 0.25, y: -W * 0.2, w: W * 0.7, h: W * 0.7, fill: C.mix(T.bg, T.acc, 0.5) }));
      L.push(env.ellipse({ id: 'blob-2', name: 'Blob', x: W * 0.6, y: H - W * 0.4, w: W * 0.66, h: W * 0.66, fill: C.mix(T.bg, '#7BD3C4', 0.7) }));
    }
    if (T.stripes) ['#F2B33D', '#E8873A', '#E0612B', '#B8432A'].forEach(function (c, ii) { L.push(env.rect({ id: 'stripe', name: 'Stripe', x: 0, y: H - (4 - ii) * 2.6 * u - 2 * u, w: W, h: 2.6 * u, fill: c })); });
    if (T.stripes) ['#F2B33D', '#E8873A', '#E0612B', '#B8432A'].forEach(function (c, ii) { L.push(env.rect({ id: 'stripe-top', name: 'Stripe', x: 0, y: 2 * u + ii * 2.6 * u, w: W, h: 2.6 * u, fill: c })); });
    if (T.awning) L.push(env.svg({ id: 'awning', name: 'Awning', markup: awningSvg(W, 14 * u, T.acc, '#FFFFFF'), x: 0, y: 0, w: W, h: 14 * u, shadow: { color: 'rgba(0,0,0,.12)', blur: 2 * u, x: 0, y: 0.8 * u } }));
    if (T.board) L.push(env.rect({ id: 'frame', name: 'Board edge', x: 0, y: 0, w: W, h: H, fill: { type: 'none' }, stroke: { width: 3.4 * u, color: '#7A5534' } }));
    if (T.news) {
      L.push(env.rect({ id: 'rule-thick', name: 'Thick rule', x: 6 * u, y: 5 * u, w: W - 12 * u, h: 1.2 * u, fill: T.ink }));
      L.push(env.rect({ id: 'rule-thin', name: 'Thin rule', x: 6 * u, y: 7.2 * u, w: W - 12 * u, h: Math.max(2, 0.3 * u), fill: T.ink }));
      L.push(env.rect({ id: 'rule-foot', name: 'Thin rule', x: 6 * u, y: H - 6 * u, w: W - 12 * u, h: Math.max(2, 0.3 * u), fill: T.ink }));
    }
    if (T.swiss) {
      L.push(env.rect({ id: 'rule-top', name: 'Rule', x: 6 * u, y: 5 * u, w: W - 12 * u, h: 1 * u, fill: T.ink }));
    }
    if (T.dots) {
      var dd = '';
      for (var xx = 1.6 * u; xx < W; xx += 4 * u) { dd += '<circle cx="' + r1(xx) + '" cy="' + r1(2.2 * u) + '" r="' + r1(1.1 * u) + '"/><circle cx="' + r1(xx) + '" cy="' + r1(H - 2.2 * u) + '" r="' + r1(1.1 * u) + '"/>'; }
      L.push(env.svg({ id: 'marigold', name: 'Marigold edge', markup: svgDoc(W, H, '<g fill="#FFD23F">' + dd + '</g>'), x: 0, y: 0, w: W, h: H }));
    }
    if (T.lay === 'card') {
      var cr = (T.radius == null ? 1 : T.radius) * u;
      L.push(env.rect({ id: 'card', name: 'Card', x: card.x, y: card.y, w: card.w, h: card.h, radius: cr, fill: T.card, shadow: { color: 'rgba(0,0,0,.22)', blur: 4 * u, x: 0, y: 1.4 * u } }));
      if (T.cut) L.push(env.rect({ id: 'cut-line', name: 'Cut line', x: card.x - 1.6 * u, y: card.y - 1.6 * u, w: card.w + 3.2 * u, h: card.h + 3.2 * u, radius: cr + 1.6 * u, fill: { type: 'none' }, stroke: { width: Math.max(2, 0.3 * u), color: C.mix(T.bg, T.ink, 0.45), dash: [1.4 * u, 1 * u] } }));
      if (T.lux) L.push(env.rect({ id: 'frame', name: 'Frame', x: card.x + 2.6 * u, y: card.y + 2.6 * u, w: card.w - 5.2 * u, h: card.h - 5.2 * u, fill: { type: 'none' }, stroke: { width: Math.max(2, 0.22 * u), color: T.acc } }));
    }
    if (T.lay === 'band') L.push(env.rect({ id: 'band', name: 'Colour band', x: 0, y: 0, w: W, h: bandH, fill: C.ensure(T.acc, '#FFFFFF', 4.5) }));
    if (T.frame) {
      var fi = 4 * u, fc = T.acc, sw = Math.max(2, 0.22 * u);
      if (T.frame === 'corners') {
        L.push(env.svg({ id: 'frame', name: 'Corner frame', markup: cornersSvg(W - 2 * fi, H - 2 * fi, 9 * u, fc, sw * 1.6), x: fi, y: fi, w: W - 2 * fi, h: H - 2 * fi }));
        L.push(env.rect({ id: 'frame-inner', name: 'Inner frame', x: fi + 1.8 * u, y: fi + 1.8 * u, w: W - 2 * fi - 3.6 * u, h: H - 2 * fi - 3.6 * u, fill: { type: 'none' }, stroke: { width: Math.max(1.5, 0.15 * u), color: C.rgba(fc, 0.55) } }));
      } else if (T.frame === 'arch') {
        var aw = W * 0.8, ah = H - 8 * u;
        L.push(env.svg({ id: 'frame', name: 'Arch frame', markup: archFrameSvg(aw, ah, fc, sw * 1.2), x: (W - aw) / 2, y: 4 * u, w: aw, h: ah }));
      } else {
        L.push(env.rect({ id: 'frame', name: 'Frame', x: fi, y: fi, w: W - 2 * fi, h: H - 2 * fi, fill: { type: 'none' }, stroke: { width: sw, color: fc } }));
        if (T.frame === 'double') L.push(env.rect({ id: 'frame-inner', name: 'Inner frame', x: fi + 1.4 * u, y: fi + 1.4 * u, w: W - 2 * fi - 2.8 * u, h: H - 2 * fi - 2.8 * u, fill: { type: 'none' }, stroke: { width: Math.max(1.5, 0.15 * u), color: fc } }));
      }
    }
    if (T.lay === 'band') {
      var bandC = C.ensure(T.acc, '#FFFFFF', 4.5), bInk = C.readable(bandC, ['#FFFFFF', '#111111']), bl = [];
      if (v.payee) bl.push(env.text({ id: 'payee-top', name: 'Payee', text: v.payee, x: pad, y: 0, w: W - 2 * pad, font: T.body, weight: 700, size: 3.4 * u, min: 1.8 * u, maxLines: 1, uppercase: true, tracking: 0.14, align: 'center', color: bInk }));
      bl.push(env.text({ id: 'heading', name: 'Heading', text: v.heading || 'Scan to pay', x: pad, y: 0, w: W - 2 * pad, h: bandH - 10 * u - (bl.length ? bl[0].h : 0), font: T.head, weight: T.hw, size: 11 * u, min: 4 * u, maxLines: 2, lineHeight: 1.05, tracking: -0.02, align: 'center', color: bInk, balance: true }));
      if (bl.length > 1) bl[1].y = bl[0].h + 1.4 * u;
      env.place(bl, { x: 0, y: 0, w: W, h: bandH }, 'middle');
      L = L.concat(bl);
    }
    L = L.concat(res.layers);
    page.layers = L;
    return { name: (v.heading || 'Scan to pay') + (v.payee ? ' — ' + v.payee : ''), pages: [page] };
  }

  LE.makers.register({
    id: 'payposter',
    name: 'Scan to pay',
    category: 'Business',
    summary: 'A counter poster with a UPI code from your own ID, or any payment link.',
    keywords: ['upi', 'pay', 'payment', 'qr', 'scan to pay', 'shop', 'counter', 'india', 'payment qr', 'donation', 'tip', 'cash counter'],
    /* Print sizes come from LE.makers.PAPER (300 dpi, with doc.print) so a PDF comes out at the real size. */
    sizes: [
      'a5',
      Object.assign(LE.makers.paperSize('photo-4x6'), { id: 'tent', name: 'Tent 4×6' }),
      'square'
    ],
    inputs: [
      { key: 'mode', label: 'Code for', type: 'choice', options: [{ id: 'upi', name: 'UPI (India)' }, { id: 'link', name: 'Payment link' }], default: 'upi', hint: 'Check the code with your own payment app before printing.' },
      { key: 'heading', label: 'Heading', type: 'text', max: 28, placeholder: 'Scan to pay' },
      { key: 'payee', label: 'Payee name', type: 'text', max: 50, placeholder: 'Asha’s Kitchen', hint: 'For UPI, the name on your account. People see it in their app before they pay.' },
      { key: 'upiId', label: 'UPI ID', type: 'text', max: 80, placeholder: 'yourname@bank', pattern: UPI_RE, patternHint: 'A UPI ID looks like name@bank: letters, digits, dots or dashes, then @ and your bank’s handle.', worst: 'a.very.long.upi.id.for.a.shop-name.2026@exampleokbank' },
      { key: 'amount', label: 'Fixed amount (₹)', type: 'number', min: 1, max: 100000, step: 0.01, hint: 'UPI only. Leave empty so people type the amount.' },
      { key: 'note', label: 'Payment note', type: 'text', max: 40, placeholder: 'Table 4', hint: 'UPI only. Shown in the payer’s app.' },
      { key: 'link', label: 'Payment link', type: 'text', max: 300, placeholder: 'https://…', pattern: LINK_RE, patternHint: 'Paste a full link that starts with https://', worst: 'https://pay.example.com/checkout/very-long-reference/' + 'a1b2c3d4e5f6g7h8i9j0'.repeat(4) + '?ref=counter-poster&utm=print', hint: 'Payment link only. Paste the link your payment provider gave you.' },
      { key: 'accepted', label: 'Accepted apps', type: 'text', max: 70, placeholder: 'Any UPI app', hint: 'Plain text, for example the names of the apps you accept.' },
      { key: 'accent', label: 'Colour', type: 'color' }
    ],
    styles: [
      { id: 'counter', name: 'Counter card', hint: 'A white card on teal' },
      { id: 'bold', name: 'Bold', hint: 'Yellow, black bands, heavy type' },
      { id: 'minimal', name: 'Print-friendly', hint: 'White with a thin border, saves ink' },
      { id: 'kraft', name: 'Café', hint: 'Kraft paper and a script heading' },
      { id: 'dark', name: 'Dark', hint: 'Near-black with a colour edge' }
    ].concat(SET2.map(function (s) { var o = { id: s.id, name: s.name, hint: s.hint }; if (s.group) o.group = s.group; return o; })),
    sample: { values: { mode: 'upi', payee: 'Asha’s Kitchen', upiId: 'yourname@bank', accepted: 'Any UPI app' } },
    build: function (v, env) {
      if (BY[env.style]) return styled(v, env, BY[env.style]);
      return classic(v, env);
    }
  });

  /* ---------- The five original looks (unchanged) ---------- */
  function classic(v, env) {
      var W = env.W, H = env.H, C = env.color, style = env.style;
      var S = Object.assign({}, STYLES[style] || STYLES.counter);
      var mode = v.mode || 'upi';
      if (v.accent) {
        if (style === 'counter') S.bg = C.isDark(v.accent) ? v.accent : C.shade(v.accent, 0.45);
        else if (style === 'bold') S.bg = v.accent;
        else if (style === 'dark') S.accent = v.accent;
      }
      var accent = v.accent || (style === 'dark' ? '#7CE0B8' : style === 'kraft' ? '#B5532F' : style === 'minimal' ? '#111111' : S.bg);
      var u = Math.min(W, H * 0.72) / 100;
      var code = payload(v);
      var page = env.page(S.bg);
      var L = [];
      var M = (style === 'minimal' ? 6 : 6.5) * u;
      var card = S.card ? { x: M, y: M, w: W - 2 * M, h: H - 2 * M } : { x: 0, y: 0, w: W, h: H };
      var bgUnder = S.card || S.bg;
      /* bold: the heading sits on the colour, the rest on a white panel below. */
      var pad = (style === 'minimal' ? 10 : 7) * u;
      var inner = { x: card.x + pad, y: card.y + pad, w: card.w - 2 * pad, h: card.h - 2 * pad };
      var ink = C.readable(bgUnder, [S.ink]);
      var muted = C.readable(bgUnder, [S.muted, S.ink]);
      var acc = C.ensure(accent, bgUnder, 4.5);

      /* The code is encoded once; the fitting loop only moves and sizes copies of it. */
      var QR = code ? env.qr(code, { id: 'qr', name: mode === 'upi' ? 'UPI QR code' : 'Payment QR code', x: 0, y: 0, w: 1, h: 1, color: '#111111', background: '#FFFFFF', quiet: 4, level: 'M' }) : null;
      function qrAt(x, y, q) { return Object.assign({}, QR, { x: x, y: y, w: q, h: q }); }
      function blocks(s, q) {
        var out = [], y = 0, x = inner.x, w = inner.w;
        function push(l, gap) { l.y = y; out.push(l); y += l.h + (gap || 0); return l; }
        var kicker = v.payee || (mode === 'upi' ? '' : '');
        if (kicker && style !== 'kraft') push(env.text({ id: 'payee-top', name: 'Payee', text: kicker, x: x, y: 0, w: w, font: S.body, weight: 700, size: 3.8 * u * s, min: 2 * u, maxLines: 2, uppercase: true, tracking: 0.14, align: 'center', color: style === 'dark' || style === 'bold' ? ink : acc, balance: true }), 1.6 * u * s);
        var hd = v.heading || 'Scan to pay';
        var headSize = (style === 'kraft' ? 12 : style === 'bold' ? 11 : 11) * u * s;
        push(env.text({ id: 'heading', name: 'Heading', text: hd, x: x, y: 0, w: w, font: S.head, weight: 700, size: headSize, min: 4 * u, maxLines: 2, uppercase: S.upper, lineHeight: style === 'kraft' ? 1.3 : 1.05, tracking: style === 'bold' ? -0.01 : -0.02, align: 'center', color: style === 'dark' ? ink : ink, balance: true }), 3.2 * u * s);
        if (style === 'kraft' && kicker) push(env.text({ id: 'payee-top', name: 'Payee', text: kicker, x: x, y: 0, w: w, font: S.body, weight: 700, size: 3.4 * u * s, min: 2 * u, maxLines: 2, align: 'center', color: acc, balance: true }), 2.4 * u * s);
        var qx = x + (w - q) / 2;
        if (code) {
          var qrl = qrAt(qx, 0, q);
          if (style === 'dark') {
            var tile = env.rect({ id: 'qr-tile', name: 'Code tile', x: qx - 2 * u, y: y, w: q + 4 * u, h: q + 4 * u, fill: '#FFFFFF', radius: 3 * u });
            out.push(tile); qrl.y = y + 2 * u; out.push(qrl); y += q + 4 * u + 3.4 * u * s;
          } else if (style === 'bold' || style === 'minimal') {
            var fr = env.rect({ id: 'qr-frame', name: 'Code frame', x: qx - 1.2 * u, y: 0, w: q + 2.4 * u, h: q + 2.4 * u, fill: '#FFFFFF', stroke: { width: style === 'bold' ? 1.1 * u : 0.35 * u, color: '#111111' }, radius: style === 'bold' ? 0 : 1.5 * u });
            fr.y = y; out.push(fr); qrl.y = y + 1.2 * u; out.push(qrl); y += q + 2.4 * u + 3.4 * u * s;
          } else { qrl.y = y; out.push(qrl); y += q + 3 * u * s; }
        } else {
          var ph = env.rect({ id: 'qr-placeholder', name: 'Code goes here', x: qx, y: y, w: q, h: q, fill: style === 'minimal' ? '#FFFFFF' : C.mix(bgUnder, ink, 0.04), stroke: { width: 0.4 * u, color: C.mix(bgUnder, ink, 0.35), dash: [1.6 * u, 1.2 * u] }, radius: 2 * u });
          out.push(ph);
          var phBg = style === 'minimal' ? '#FFFFFF' : C.mix(bgUnder, ink, 0.04);
          var pt = env.text({ id: 'qr-hint', name: 'Code hint', text: mode === 'upi' ? 'Add your UPI ID and payee name to make the code' : 'Paste your payment link to make the code', x: qx + q * 0.12, y: 0, w: q * 0.76, font: S.body, weight: 700, size: 3.2 * u, min: 1.8 * u, maxLines: 4, align: 'center', color: C.readable(phBg, [S.muted, S.ink]), balance: true });
          pt.y = y + (q - pt.h) / 2; out.push(pt);
          y += q + 3 * u * s;
        }
        if (mode === 'upi' && v.amount) push(env.text({ id: 'amount', name: 'Amount', text: '₹' + Number(v.amount).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }), x: x, y: 0, w: w, font: 'Inter', weight: 700, size: 6.4 * u * s, min: 3 * u, maxLines: 1, align: 'center', color: ink }), 1.2 * u * s);
        if (mode === 'upi' && v.note) push(env.text({ id: 'note', name: 'Note', text: v.note, x: x, y: 0, w: w, font: S.body, weight: 400, size: 3 * u * s, min: 2 * u, maxLines: 2, align: 'center', color: muted, balance: true }), 2.4 * u * s);
        if (mode === 'upi' && v.upiId) {
          push(env.text({ id: 'upi-label', name: 'UPI ID label', text: 'UPI ID', x: x, y: 0, w: w, font: S.body, weight: 700, size: 2.6 * u * s, min: 1.6 * u, maxLines: 1, uppercase: true, tracking: 0.16, align: 'center', color: muted }), 0.6 * u * s);
          push(env.text({ id: 'upi-id', name: 'UPI ID', text: v.upiId, x: x, y: 0, w: w, font: S.mono, weight: 700, size: 5 * u * s, min: 1.5 * u, maxLines: 1, align: 'center', color: ink }), 2.2 * u * s);
        }
        if (mode === 'link' && v.link) push(env.text({ id: 'link', name: 'Link', text: shortLink(v.link), x: x, y: 0, w: w, font: S.mono, weight: 400, size: 3.4 * u * s, min: 1.5 * u, maxLines: 3, align: 'center', color: ink }), 2.2 * u * s);
        if (v.accepted) push(env.text({ id: 'accepted', name: 'Accepted apps', text: v.accepted, x: x, y: 0, w: w, font: S.body, weight: 700, size: 3.6 * u * s, min: 1.8 * u, maxLines: 2, align: 'center', color: style === 'dark' || style === 'bold' ? ink : acc, balance: true }), 1.6 * u * s);
        var foot = mode === 'upi' && v.payee ? 'Check that your app shows “' + v.payee + '” before you pay.' : 'Check the name your app shows before you pay.';
        push(env.text({ id: 'check', name: 'Check line', text: foot, x: x, y: 0, w: w, font: S.body, weight: 400, size: 2.8 * u * s, min: 1.5 * u, maxLines: 3, align: 'center', color: muted, balance: true }));
        return { layers: out, h: y };
      }
      var qMax = Math.min(inner.w * (env.square ? 0.5 : 0.78), 62 * u), qMin = Math.min(inner.w * 0.42, 38 * u);
      var res, s = 1, q = qMax;
      for (var i = 0; i < 14; i++) {
        res = blocks(s, q);
        if (res.h <= inner.h) break;
        if (q > qMin) q = Math.max(qMin, q - (res.h - inner.h));
        else s = Math.max(0.55, s * 0.92);
      }
      var top = inner.y + (inner.h - res.h) / 2;
      res.layers.forEach(function (l) { l.y += top; });
      if (S.card) L.push(env.rect({ id: 'card', name: 'Card', x: card.x, y: card.y, w: card.w, h: card.h, radius: S.radius * u, fill: S.card, shadow: style === 'kraft' ? { color: 'rgba(60,40,10,.18)', blur: 3 * u, x: 0, y: 1 * u } : null }));
      if (style === 'minimal') L.push(env.rect({ id: 'border', name: 'Border', x: 3 * u, y: 3 * u, w: W - 6 * u, h: H - 6 * u, fill: { type: 'none' }, stroke: { width: 0.35 * u, color: '#111111' } }));
      if (style === 'bold') {
        L.push(env.rect({ id: 'band', name: 'Band', x: 0, y: 0, w: W, h: 2.2 * u, fill: ink }));
        L.push(env.rect({ id: 'band-bottom', name: 'Band', x: 0, y: H - 2.2 * u, w: W, h: 2.2 * u, fill: ink }));
      }
      if (style === 'kraft') {
        L.push(env.rect({ id: 'tape', name: 'Tape', x: W / 2 - 9 * u, y: card.y - 2.2 * u, w: 18 * u, h: 4.4 * u, fill: 'rgba(255,255,255,0.55)', rotation: -3 }));
      }
      if (style === 'dark') {
        L.push(env.rect({ id: 'accent-bar', name: 'Accent bar', x: card.x, y: card.y + card.h - 1.6 * u, w: card.w, h: 1.6 * u, fill: accent }));
      }
      L = L.concat(res.layers);
      page.layers = L;
      return { name: (v.heading || 'Scan to pay') + (v.payee ? ' — ' + v.payee : ''), pages: [page] };
  }
  /* Exposed for tests and agents: the exact payload a poster encodes. */
  LE.makers.payPayload = payload;
})();
