/* Quick maker: receipt-style list (V4), plus ticket and ledger variants. */
(function () {
  'use strict';
  var LE = window.LE;
  if (!LE || !LE.makers) return;

  /* Paper with torn (zig-zag) top and bottom edges, as one stretchable graphic. */
  function tornPaper(w, h, color, tooth) {
    var t = tooth, n = Math.max(6, Math.round(w / (t * 2))), step = w / n, d = 'M0 ' + t;
    for (var i = 0; i < n; i++) d += 'L' + (i * step + step / 2).toFixed(1) + ' 0L' + ((i + 1) * step).toFixed(1) + ' ' + t;
    d += 'L' + w + ' ' + (h - t);
    for (var j = n; j > 0; j--) d += 'L' + (j * step - step / 2).toFixed(1) + ' ' + h + 'L' + ((j - 1) * step).toFixed(1) + ' ' + (h - t);
    d += 'Z';
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + w + ' ' + h + '" preserveAspectRatio="none"><path d="' + d + '" fill="' + color + '"/></svg>';
  }
  /* Decorative bars drawn from rectangles (not a scannable code). */
  function bars(env, w, h, color, key) {
    var x = 0, out = '', i = 0, s = 0;
    for (var c = 0; c < key.length; c++) s = (s * 31 + key.charCodeAt(c)) >>> 0;
    while (x < w) {
      s = (s * 1103515245 + 12345) >>> 0;
      var bw = 2 + (s >>> 16) % 4 * 2;
      if (i % 2 === 0 && x + bw <= w) out += '<rect x="' + x + '" y="0" width="' + bw + '" height="' + h + '" fill="' + color + '"/>';
      x += bw + (i % 2 ? 0 : 3);
      i++;
    }
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + w + ' ' + h + '" preserveAspectRatio="none">' + out + '</svg>';
  }

  /* ---------- Styled set: ten luxury documents (group 'luxury') and the well-known receipt and list styles ---------- */
  function r1(n) { return Math.round(n * 10) / 10; }
  function svgDoc(w, h, body) { return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + r1(w) + ' ' + r1(h) + '" preserveAspectRatio="none">' + body + '</svg>'; }
  function cornersSvg(w, h, len, c, s) {
    var o = s / 2, d = 'M' + o + ' ' + len + 'V' + o + 'H' + len + 'M' + (w - len) + ' ' + o + 'H' + (w - o) + 'V' + len + 'M' + (w - o) + ' ' + (h - len) + 'V' + (h - o) + 'H' + (w - len) + 'M' + len + ' ' + (h - o) + 'H' + o + 'V' + (h - len);
    return svgDoc(w, h, '<path d="' + d + '" stroke="' + c + '" stroke-width="' + r1(s) + '" fill="none"/>');
  }
  /* Paper with a scalloped (pinked) bottom edge. */
  function scallopPaper(w, h, color, r) {
    var n = Math.max(6, Math.round(w / (r * 2))), step = w / n, d = 'M0 0H' + w + 'V' + r1(h - r);
    for (var j = n; j > 0; j--) d += 'A' + r1(step / 2) + ' ' + r1(r) + ' 0 0 1 ' + r1((j - 1) * step) + ' ' + r1(h - r);
    return svgDoc(w, h, '<path d="' + d + 'Z" fill="' + color + '"/>');
  }
  function leaderSvg(w, h, color, r) {
    var d = '', step = r * 3.4;
    for (var x = r; x < w - r; x += step) d += '<circle cx="' + r1(x) + '" cy="' + r1(h / 2) + '" r="' + r1(r) + '"/>';
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + r1(w) + ' ' + r1(h) + '"><g fill="' + color + '">' + d + '</g></svg>';
  }

  var LUX = 'luxury';
  /* lay: card (paper on a backdrop) | full (the page is the paper) | pass (a card with a stub)
     paper, edge (torn | straight | round | scallop), hf/hw/hu/ht title, rf/rw row font, vf value font, row (split |
     leader | centre), sep (dash | hair | double | stars | none), orn (monogram | rule | stars | bar | none),
     frame (double | single | corners), bar (decorative barcode), tot (double | box | big | plain), band header colour. */
  var SET = [
    { id: 'folio', name: 'Hotel folio', group: LUX, hint: 'An ivory folio on forest green, gold monogram', lay: 'card', bg: '#173328', paper: '#FBF7EE', ink: '#1F1B15', muted: '#6B5F4F', acc: '#A8875A', edge: 'straight', hf: 'Cormorant Garamond', hw: 500, rf: 'Cormorant Garamond', rw: 500, vf: 'Cormorant Garamond', row: 'leader', sep: 'hair', orn: 'monogram', frame: 'double', tot: 'double', kf: 'Jost' },
    { id: 'noir', name: 'Noir bill', group: LUX, hint: 'Black lacquer, gold rules, Bodoni', lay: 'full', bg: '#0D0C0B', paper: '#0D0C0B', ink: '#F4EEE3', muted: '#BDB3A3', acc: '#C9A66B', hf: 'Bodoni Moda', hw: 400, hu: true, ht: 0.12, rf: 'Montserrat', rw: 400, ru: true, rt: 0.12, vf: 'Bodoni Moda', row: 'split', sep: 'hair', orn: 'rule', frame: 'single', tot: 'double', kf: 'Montserrat' },
    { id: 'tasting', name: 'Tasting menu', group: LUX, hint: 'Centred courses on cream, italic notes', lay: 'full', bg: '#F5EFE3', paper: '#F5EFE3', ink: '#2A2118', muted: '#6E5E4A', acc: '#8C6B3F', hf: 'Cormorant Garamond', hw: 600, hu: true, ht: 0.18, rf: 'Cormorant Garamond', rw: 600, vf: 'Cormorant Garamond', vi: true, row: 'centre', sep: 'stars', orn: 'stars', tot: 'plain', kf: 'Jost' },
    { id: 'statement', name: 'Private statement', group: LUX, hint: 'A navy band and a quiet ledger in Garamond', lay: 'full', bg: '#FFFFFF', paper: '#FFFFFF', ink: '#14202F', muted: '#566275', acc: '#B89A62', band: '#0F1C2E', hf: 'EB Garamond', hw: 500, rf: 'EB Garamond', rw: 400, vf: 'EB Garamond', row: 'split', sep: 'hair', rules: true, orn: 'none', tot: 'double', kf: 'Montserrat' },
    { id: 'couture', name: 'Couture invoice', group: LUX, hint: 'Spaced Didone capitals and hairlines on white', lay: 'full', bg: '#FFFFFF', paper: '#FFFFFF', ink: '#111111', muted: '#5B5B5B', acc: '#111111', hf: 'Bodoni Moda', hw: 400, hu: true, ht: 0.3, rf: 'Jost', rw: 400, ru: true, rt: 0.16, vf: 'Jost', row: 'split', sep: 'hair', rules: true, orn: 'none', tot: 'plain', kf: 'Jost', airy: true },
    { id: 'champagne', name: 'Champagne', group: LUX, hint: 'A champagne card on a warm gradient', lay: 'card', grad: ['#EAD8BA', '#CDB089'], bg: '#DCC4A2', paper: '#FFFCF6', ink: '#2E241A', muted: '#6B5A45', acc: '#8F6E3E', edge: 'round', hf: 'Prata', hw: 400, rf: 'Jost', rw: 400, vf: 'Prata', row: 'leader', sep: 'hair', orn: 'stars', tot: 'double', kf: 'Jost' },
    { id: 'emerald', name: 'Emerald card', group: LUX, hint: 'Deep green, gold corners, Cinzel', lay: 'full', bg: '#0E3A2D', paper: '#0E3A2D', ink: '#F3EEDF', muted: '#C9C1A8', acc: '#CDB27A', hf: 'Cinzel', hw: 500, rf: 'Cormorant Garamond', rw: 500, vf: 'Cinzel', row: 'leader', sep: 'hair', orn: 'stars', frame: 'corners', tot: 'double', kf: 'Montserrat' },
    { id: 'cellar', name: 'Wine list', group: LUX, hint: 'Bordeaux, cream type, dotted leaders', lay: 'full', bg: '#3E101B', paper: '#3E101B', ink: '#F6EEE6', muted: '#D9C3BC', acc: '#D2AE78', hf: 'Playfair Display', hw: 400, hi: true, rf: 'Playfair Display', rw: 400, vf: 'Playfair Display', row: 'leader', sep: 'hair', orn: 'rule', frame: 'single', tot: 'plain', kf: 'Jost' },
    { id: 'firstclass', name: 'First class pass', group: LUX, hint: 'A midnight pass with a gold stub', lay: 'pass', bg: '#C9C3B6', paper: '#101826', ink: '#F1ECE2', muted: '#AEB6C4', acc: '#C9A66B', hf: 'Cormorant Garamond', hw: 600, hu: true, ht: 0.08, rf: 'Montserrat', rw: 500, ru: true, rt: 0.1, vf: 'Cormorant Garamond', row: 'split', sep: 'hair', orn: 'none', tot: 'plain', kf: 'Montserrat' },
    { id: 'letterpress', name: 'Letterpress', group: LUX, hint: 'Cotton card on grey, a pressed Caslon', lay: 'card', bg: '#4A4A48', paper: '#F7F5F0', ink: '#1E1E1C', muted: '#5E5C57', acc: '#9E2F2B', edge: 'straight', hf: 'Libre Caslon Text', hw: 700, rf: 'Libre Caslon Text', rw: 400, vf: 'Libre Caslon Text', row: 'leader', sep: 'double', orn: 'rule', frame: 'single', tot: 'double', kf: 'Libre Caslon Text' },

    { id: 'thermal', name: 'Thermal till roll', hint: 'A long white roll, mono type, a tear', lay: 'card', bg: '#D9D6CF', paper: '#FFFFFF', ink: '#1A1A1A', muted: '#4A4A4A', acc: '#1A1A1A', edge: 'torn', hf: 'Courier Prime', hw: 700, hu: true, rf: 'Courier Prime', rw: 400, ru: true, vf: 'Courier Prime', row: 'split', sep: 'dash', orn: 'stars-text', tot: 'big', bar: true, kf: 'Courier Prime' },
    { id: 'cafe', name: 'Café slip', hint: 'Kraft paper, a script heading', lay: 'card', bg: '#2F4A3E', paper: '#E7D5B5', ink: '#2F2418', muted: '#5C4C38', acc: '#B5532F', edge: 'scallop', hf: 'Pacifico', hw: 400, rf: 'DM Sans', rw: 500, vf: 'DM Sans', row: 'leader', sep: 'dash', orn: 'none', tot: 'box', kf: 'DM Sans' },
    { id: 'diner', name: 'Guest check', hint: 'A green diner pad with red ruling', lay: 'card', bg: '#D94B3B', paper: '#E6F0DF', ink: '#1F3A2A', muted: '#3E5A48', acc: '#C8372B', edge: 'straight', hf: 'Bebas Neue', hw: 400, rf: 'Kalam', rw: 400, vf: 'Kalam', row: 'split', sep: 'none', rules: true, ruleC: '#E19A92', orn: 'bar', tot: 'box', kf: 'Inter' },
    { id: 'swiss', name: 'Swiss table', hint: 'Rules, a red total, grotesque type', lay: 'full', bg: '#FFFFFF', paper: '#FFFFFF', ink: '#111111', muted: '#4A4A4A', acc: '#E2231A', hf: 'Inter Tight', hw: 700, rf: 'Inter Tight', rw: 500, vf: 'Inter Tight', row: 'split', sep: 'hair', rules: true, orn: 'square', tot: 'big', kf: 'Inter Tight', left: true },
    { id: 'invoice', name: 'Modern invoice', hint: 'A colour header and a rounded card', lay: 'card', bg: '#EEF1F6', paper: '#FFFFFF', ink: '#0F172A', muted: '#475569', acc: '#4F46E5', edge: 'round', hf: 'Inter', hw: 800, rf: 'Inter', rw: 500, vf: 'Inter', row: 'split', sep: 'hair', zebra: true, orn: 'band', tot: 'box', kf: 'Inter', left: true },
    { id: 'minimal', name: 'Minimal list', hint: 'White, hairlines, plain type', lay: 'full', bg: '#FAFAF8', paper: '#FAFAF8', ink: '#1A1A1A', muted: '#606060', acc: '#1A1A1A', hf: 'Inter', hw: 600, rf: 'Inter', rw: 400, vf: 'Inter', row: 'split', sep: 'hair', rules: true, orn: 'none', tot: 'plain', kf: 'Inter', left: true, airy: true },
    { id: 'poster', name: 'Bold list', hint: 'Big black capitals on a bright colour', lay: 'full', bg: '#FFD43B', paper: '#FFD43B', ink: '#111111', muted: '#111111', acc: '#111111', hf: 'Anton', hw: 400, hu: true, rf: 'Archivo Black', rw: 400, ru: true, vf: 'Archivo Black', row: 'split', sep: 'thick', orn: 'none', tot: 'big', kf: 'Inter', left: true, colorBg: true },
    { id: 'neon', name: 'Neon terminal', hint: 'Black, green mono, a blinking feel', lay: 'full', bg: '#050505', paper: '#050505', ink: '#E6E6E6', muted: '#A3A3A3', acc: '#39FF88', hf: 'Geist Mono', hw: 700, rf: 'Geist Mono', rw: 400, vf: 'Geist Mono', row: 'leader', sep: 'dash', orn: 'prompt', tot: 'big', kf: 'Geist Mono', left: true },
    { id: 'pastel', name: 'Pastel card', hint: 'A rounded white card on lilac', lay: 'card', bg: '#E6E1FA', paper: '#FFFFFF', ink: '#191530', muted: '#55506B', acc: '#6B4EFF', edge: 'round', hf: 'Plus Jakarta Sans', hw: 800, rf: 'Plus Jakarta Sans', rw: 500, vf: 'Plus Jakarta Sans', row: 'split', sep: 'dash', orn: 'none', tot: 'box', kf: 'Plus Jakarta Sans', tintBg: true },
    { id: 'gradient', name: 'Glass on gradient', hint: 'A frosted card on a bright gradient', lay: 'card', grad: ['#4F46E5', '#DB2777'], bg: '#9435A6', paper: '#FFFFFF', ink: '#1A1033', muted: '#4D4466', acc: '#7C3AED', edge: 'round', hf: 'Outfit', hw: 800, rf: 'Outfit', rw: 500, vf: 'Outfit', row: 'split', sep: 'hair', orn: 'none', tot: 'box', kf: 'Outfit', gradAccent: true },
    { id: 'newsprint', name: 'Newsprint', hint: 'Classified columns and heavy rules', lay: 'full', bg: '#F0ECE2', paper: '#F0ECE2', ink: '#161512', muted: '#4D4A42', acc: '#161512', hf: 'Libre Caslon Text', hw: 700, rf: 'Libre Franklin', rw: 500, vf: 'Libre Franklin', row: 'leader', sep: 'double', orn: 'news', tot: 'double', kf: 'Libre Franklin' },
    { id: 'chalk', name: 'Chalkboard', hint: 'A café board in chalk', lay: 'full', bg: '#22362D', paper: '#22362D', ink: '#F4F1E8', muted: '#D8D4C8', acc: '#F2D16B', hf: 'Caveat', hw: 700, rf: 'Caveat', rw: 400, vf: 'Caveat', row: 'leader', sep: 'none', orn: 'none', tot: 'plain', kf: 'Caveat', board: true },
    { id: 'sheet', name: 'Spreadsheet', hint: 'Cells, a header row, a total row', lay: 'full', bg: '#FFFFFF', paper: '#FFFFFF', ink: '#1F2937', muted: '#4B5563', acc: '#107C41', hf: 'Inter', hw: 700, rf: 'Inter', rw: 400, vf: 'IBM Plex Mono', row: 'split', sep: 'none', cells: true, orn: 'none', tot: 'cell', kf: 'Inter', left: true },
    { id: 'arcade', name: 'Arcade score', hint: 'A dark screen with pixel type', lay: 'full', bg: '#0C0A1F', paper: '#0C0A1F', ink: '#F6F2FF', muted: '#BDB4E0', acc: '#FFD23F', hf: 'Press Start 2P', hw: 400, rf: 'VT323', rw: 400, ru: true, vf: 'VT323', row: 'leader', sep: 'none', orn: 'none', tot: 'big', kf: 'VT323', rs: 1.3 },
    { id: 'pass', name: 'Boarding pass', hint: 'A white pass with a perforated stub', lay: 'pass', bg: '#2F6BFF', paper: '#FFFFFF', ink: '#0F1A2E', muted: '#4A5872', acc: '#2F6BFF', hf: 'Inter Tight', hw: 800, hu: true, rf: 'Inter', rw: 500, vf: 'Inter', row: 'split', sep: 'hair', orn: 'none', tot: 'plain', kf: 'Inter', tintBg: false },
    { id: 'playful', name: 'Playful', hint: 'Bright blobs and a rounded card', lay: 'card', bg: '#FFE7B8', paper: '#FFFFFF', ink: '#2B1838', muted: '#5B4868', acc: '#FF5C8A', edge: 'round', hf: 'Fredoka', hw: 700, rf: 'Fredoka', rw: 500, vf: 'Fredoka', row: 'split', sep: 'dash', orn: 'none', tot: 'box', kf: 'Fredoka', blobs: true, tintBg: true }
  ];
  var BY = {};
  SET.forEach(function (s) { BY[s.id] = s; });

  function styled(v, env, T0) {
    var W = env.W, H = env.H, C = env.color;
    var T = Object.assign({}, T0);
    var top = env.tall ? 210 : 72, bottom = env.tall ? 260 : 72;
    var items = v.items || [['Item', '1']];
    var lux = T.group === LUX;
    var dateTxt = v.date ? env.date.format(v.date, lux ? 'D MMMM YYYY' : 'DD/MM/YYYY') : '';
    var totalLabel = v.totalLabel || 'Total';
    if (v.accent) {
      if (T.gradAccent) { T.grad = [C.shade(v.accent, 0.2), C.tint(v.accent, 0.12)]; T.bg = v.accent; T.acc = v.accent; }
      else if (T.tintBg) { T.bg = C.tint(v.accent, 0.78); T.acc = v.accent; }
      else if (T.colorBg) { T.bg = T.paper = v.accent; }
      else if (T.lay === 'card' || T.lay === 'pass') T.bg = C.isDark(v.accent) ? v.accent : C.shade(v.accent, 0.5);
      else T.acc = v.accent;
    }
    var full = T.lay === 'full';
    var page = env.page(T.grad ? { type: 'gradient', kind: 'linear', angle: 135, colors: T.grad.slice() } : T.bg);
    var paperC = full ? T.paper : T.paper;
    var ink = C.readable(paperC, [T.ink, '#16131C', '#FFFFFF']);
    var muted = C.ensure(T.muted, paperC, 4.5);
    var accT = C.ensure(T.acc, paperC, 4.5);
    var L = [];

    /* The paper's box */
    var pw, px, pad;
    if (full) { pw = W; px = 0; pad = Math.round(W * (T.airy ? 0.13 : env.tall ? 0.1 : 0.11)); }
    else { pw = Math.round(W * (T.lay === 'pass' ? (env.square ? 0.8 : 0.84) : env.tall ? 0.8 : env.square ? 0.64 : 0.72)); px = Math.round((W - pw) / 2); pad = Math.round(pw * (lux ? 0.1 : 0.09)); }
    var maxH = full ? H - top - bottom : H - top - bottom;
    var tooth = 14;
    var bandH = 0;

    function rowsBlock(y, x, w, u) {
      var out = [], size = u * (T.rs || 1);
      var rf = T.rf, vf = T.vf || T.rf;
      var valW = 0;
      items.forEach(function (r) { if (r[1]) valW = Math.max(valW, env.fit({ text: r[1], font: vf, weight: T.rw, size: size, min: size, uppercase: T.ru, letterSpacing: 0, w: 100000 }).textWidth); });
      valW = Math.min(Math.ceil(valW) + 4, w * 0.42);
      items.forEach(function (r, i) {
        var it, val = null;
        if (T.row === 'centre') {
          it = env.text({ id: 'item-' + (i + 1), name: 'Line ' + (i + 1), text: r[0] || ' ', x: x, y: y, w: w, font: rf, weight: T.rw, size: size * 1.08, min: size * 0.7, lineHeight: 1.2, uppercase: true, tracking: 0.14, align: 'center', color: ink, balance: true });
          out.push(it);
          var yy = it.y + it.h;
          if (r[1]) { val = env.text({ id: 'value-' + (i + 1), name: 'Value ' + (i + 1), text: r[1], x: x, y: yy + size * 0.1, w: w, font: vf, italic: !!T.vi, weight: 400, size: size * 1.05, min: size * 0.6, maxLines: 2, align: 'center', color: muted, balance: true }); out.push(val); yy = val.y + val.h; }
          y = yy + size * 0.9;
          if (i < items.length - 1 && T.sep === 'stars') out.push(env.text({ id: 'divider', name: 'Divider', text: '·', x: x, y: y - size * 0.9, w: w, font: rf, weight: 400, size: size, lineHeight: 1, align: 'center', color: T.acc }));
          return;
        }
        var gap = size * 1.2;
        it = env.text({ id: 'item-' + (i + 1), name: 'Line ' + (i + 1), text: r[0] || ' ', x: x + (T.cells ? size * 0.4 : 0), y: y, w: Math.max(40, w - valW - gap - (T.cells ? size * 0.8 : 0)), font: rf, weight: T.rw, size: size, min: size, lineHeight: 1.3, uppercase: !!T.ru, tracking: T.rt || 0, color: ink });
        if (T.zebra && i % 2 === 0) out.push(env.rect({ id: 'zebra', name: 'Row shade', x: x - size * 0.5, y: y - size * 0.25, w: w + size, h: it.h + size * 0.5, radius: size * 0.3, fill: C.mix(paperC, T.acc, 0.07) }));
        if (T.cells) out.push(env.rect({ id: 'cell', name: 'Row cells', x: x, y: y - size * 0.3, w: w, h: it.h + size * 0.6, fill: i % 2 ? '#FFFFFF' : '#F3F6F4', stroke: { width: 1.5, color: '#D0D7D3' } }));
        out.push(it);
        if (r[1]) {
          val = env.text({ id: 'value-' + (i + 1), name: 'Value ' + (i + 1), text: r[1], x: x + w - valW - (T.cells ? size * 0.4 : 0), y: y, w: valW, font: vf, weight: lux ? 500 : T.rw, size: size, min: size * 0.6, lineHeight: 1.3, align: 'right', maxLines: 1, uppercase: !!T.ru, color: ink });
          out.push(val);
          if (T.row === 'leader') {
            var fl = env.fit({ text: r[0] || ' ', font: it.font, weight: it.weight, size: it.size, min: it.size, lineHeight: 1.3, uppercase: it.uppercase, w: it.w });
            var lastW = env.fit({ text: fl.lines[fl.lines.length - 1] || ' ', font: it.font, weight: it.weight, size: it.size, min: it.size, uppercase: it.uppercase, w: 100000 }).textWidth;
            var vw = env.fit({ text: r[1], font: val.font, weight: val.weight, size: val.size, min: val.size, uppercase: val.uppercase, w: 100000 }).textWidth;
            var lx = x + lastW + size * 0.4, rx = x + w - vw - size * 0.4;
            if (rx - lx > size) out.push(env.svg({ id: 'leader', name: 'Dotted leader', x: lx, y: it.y + it.h - size * 0.62, w: rx - lx, h: size * 0.3, markup: leaderSvg(rx - lx, size * 0.3, C.mix(muted, paperC, 0.25), size * 0.06) }));
          }
        }
        var bot = it.y + it.h;
        if (T.rules) out.push(env.line({ id: 'rule', name: 'Row rule', x: x, y: bot + size * 0.22, w: w, width: Math.max(1.5, size * 0.04), color: T.ruleC || C.mix(paperC, ink, 0.18) }));
        y = bot + size * (T.cells ? 0.6 : T.rules ? 0.62 : 0.4);
      });
      return { layers: out, y: y };
    }

    function build(u) {
      var out = [], x = px + pad, w = pw - 2 * pad, y = (full ? 0 : pad * 0.8) + (T.edge === 'torn' ? tooth : 0);
      var al = T.left ? 'left' : 'center';
      function sep(kind) {
        kind = kind || T.sep;
        if (kind === 'none') { y += u * 0.6; return; }
        if (kind === 'dash') out.push(env.line({ id: 'rule', name: 'Dashed rule', x: x, y: y, w: w, width: 2, dash: [u * 0.45, u * 0.35], color: C.mix(paperC, ink, 0.55) }));
        else if (kind === 'double') { out.push(env.line({ id: 'rule', name: 'Rule', x: x, y: y, w: w, width: Math.max(2, u * 0.08), color: ink })); out.push(env.line({ id: 'rule', name: 'Rule', x: x, y: y + u * 0.24, w: w, width: 1.5, color: ink })); }
        else if (kind === 'thick') out.push(env.rect({ id: 'rule', name: 'Rule', x: x, y: y, w: w, h: u * 0.3, fill: ink }));
        else out.push(env.line({ id: 'rule', name: 'Rule', x: x, y: y, w: w, width: Math.max(1.5, u * 0.05), color: lux ? T.acc : C.mix(paperC, ink, 0.3) }));
        y += u * 1.2;
      }
      /* Header */
      if (T.orn === 'monogram') {
        var md = u * 3.6;
        out.push(env.ellipse({ id: 'monogram-ring', name: 'Monogram ring', x: x + w / 2 - md / 2, y: y, w: md, h: md, fill: { type: 'none' }, stroke: { width: Math.max(1.5, u * 0.06), color: T.acc } }));
        out.push(env.text({ id: 'monogram', name: 'Monogram', text: (v.title || 'R').replace(/[^A-Za-z]/g, '').charAt(0).toUpperCase() || 'R', x: x + w / 2 - md / 2, y: y, w: md, h: md, valign: 'middle', font: T.hf, weight: 500, size: md * 0.5, align: 'center', color: accT }));
        y += md + u * 0.9;
      } else if (T.orn === 'stars' || T.orn === 'rule' || T.orn === 'square') {
        if (T.orn === 'square') out.push(env.rect({ id: 'square', name: 'Red square', x: x, y: y, w: u * 1.6, h: u * 1.6, fill: T.acc }));
        else out.push(env.svg({ id: 'ornament', name: 'Ornament', markup: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 12"><path d="M0 6H48M72 6H120" stroke="' + T.acc + '" stroke-width="1.2"/>' + (T.orn === 'stars' ? '<path d="M60 0L62 4L66 6L62 8L60 12L58 8L54 6L58 4Z" fill="' + T.acc + '"/>' : '<circle cx="60" cy="6" r="2.2" fill="' + T.acc + '"/>') + '</svg>', x: x + w / 2 - u * 4, y: y, w: u * 8, h: u * 0.8 }));
        y += (T.orn === 'square' ? u * 1.6 : u * 0.8) + u * 1;
      } else if (T.orn === 'news') {
        out.push(env.rect({ id: 'rule-thick', name: 'Thick rule', x: x, y: y, w: w, h: u * 0.32, fill: ink }));
        out.push(env.rect({ id: 'rule-thin', name: 'Thin rule', x: x, y: y + u * 0.5, w: w, h: Math.max(1.5, u * 0.06), fill: ink }));
        y += u * 1.4;
      } else if (T.orn === 'stars-text') {
        out.push(env.text({ id: 'stars', name: 'Stars', text: '* * * * * * * *', x: x, y: y, w: w, font: T.rf, weight: 400, size: u * 0.9, lineHeight: 1, align: 'center', color: muted }));
        y += u * 1.6;
      } else if (T.orn === 'prompt') {
        out.push(env.text({ id: 'prompt', name: 'Prompt', text: '> cat receipt.txt', x: x, y: y, w: w, font: T.rf, weight: 400, size: u * 0.9, maxLines: 1, color: C.ensure(T.acc, paperC, 4.5) }));
        y += u * 1.8;
      } else if (T.orn === 'bar') {
        y += u * 0.4;
      }
      var tsz = u * (T.hf === 'Press Start 2P' ? 1.5 : T.hf === 'Pacifico' ? 2.4 : T.hf === 'Anton' || T.hf === 'Bebas Neue' ? 3.6 : T.hu ? 2.2 : 2.8);
      var t = env.text({ id: 'title', name: 'Title', text: v.title, x: x, y: y, w: w, font: T.hf, weight: T.hw, italic: !!T.hi, size: tsz, min: u * 1.1, maxLines: 2, uppercase: !!T.hu, tracking: T.ht || 0, lineHeight: 1.08, align: al, color: T.band ? C.readable(T.band, ['#FFFFFF']) : (T.orn === 'band' ? '#FFFFFF' : T.hf === 'Bebas Neue' ? C.ensure(T.acc, paperC, 4.5) : ink), balance: al === 'center' });
      out.push(t); y = t.y + t.h + u * 0.5;
      var meta = [v.subtitle, dateTxt].filter(Boolean);
      meta.forEach(function (m, mi) {
        var mt = env.text({ id: mi === 0 && v.subtitle ? 'subtitle' : 'date', name: mi === 0 && v.subtitle ? 'Subtitle' : 'Date', text: m, x: x, y: y, w: w, font: lux && mi === 0 && v.subtitle ? T.hf : T.kf, italic: lux && mi === 0 && !!v.subtitle && T.hf !== 'Cinzel' && T.hf !== 'Bodoni Moda' && T.hf !== 'Prata', weight: 400, size: u * (lux && mi === 0 && v.subtitle ? 1.1 : 0.85), min: u * 0.6, maxLines: 2, uppercase: !(lux && mi === 0 && v.subtitle) && lux, tracking: lux ? 0.2 : 0, align: al, color: T.band || T.orn === 'band' ? C.readable(T.band || T.acc, ['#FFFFFF']) : muted });
        out.push(mt); y = mt.y + mt.h + u * 0.25;
      });
      if (T.band || T.orn === 'band') { bandH = y + u * 1.2; y = bandH + u * 1.4; }
      else y += u * 1.1;
      if (T.orn === 'bar') { out.push(env.rect({ id: 'bar', name: 'Bar', x: x, y: y - u * 0.6, w: w, h: u * 0.25, fill: T.acc })); y += u * 0.6; }
      sep();
      var r = rowsBlock(y, x, w, u);
      out = out.concat(r.layers); y = r.y + u * 0.4;
      sep(T.tot === 'double' ? 'hair' : null);
      /* Total */
      var big = T.tot === 'big', tsz2 = u * (big ? 1.9 : 1.3);
      var tf = big && T.hf !== 'Press Start 2P' ? T.hf : T.rf;
      if (T.tot === 'box' || T.tot === 'cell') {
        var tb = env.rect({ id: 'total-box', name: 'Total box', x: x - u * 0.4, y: y, w: w + u * 0.8, h: u * 2.6, radius: T.tot === 'cell' ? 0 : u * 0.5, fill: T.tot === 'cell' ? '#107C41' : C.ensure(T.acc, paperC, 3) });
        out.push(tb);
        var tbC = C.readable(tb.fill.color, ['#FFFFFF', '#111111']);
        out.push(env.text({ id: 'total-label', name: 'Total label', text: totalLabel, x: x + u * 0.4, y: y, w: w * 0.45, h: u * 2.6, valign: 'middle', font: T.rf, weight: 700, size: u * 1.05, min: u * 0.6, maxLines: 1, uppercase: true, tracking: 0.06, color: tbC }));
        if (v.total) out.push(env.text({ id: 'total', name: 'Total', text: v.total, x: x + w * 0.4, y: y, w: w * 0.6 - u * 0.4, h: u * 2.6, valign: 'middle', font: T.vf || T.rf, weight: 700, size: u * 1.2, min: u * 0.55, maxLines: 1, align: 'right', color: tbC }));
        y += u * 2.6 + u * 1;
      } else {
        var tl = env.text({ id: 'total-label', name: 'Total label', text: totalLabel, x: x, y: y, w: w * 0.45, font: tf, weight: lux ? 500 : 700, size: lux ? u * 0.95 : tsz2, min: u * 0.7, maxLines: 1, uppercase: true, tracking: lux ? 0.22 : 0.02, color: lux ? accT : ink });
        out.push(tl);
        var tv = v.total ? env.text({ id: 'total', name: 'Total', text: v.total, x: x + w * 0.4, y: y, w: w * 0.6, font: lux ? T.hf : tf, weight: lux ? T.hw : 700, size: lux ? u * 1.5 : tsz2, min: u * 0.7, maxLines: 2, align: 'right', color: big && !lux ? C.ensure(T.acc, paperC, 4.5) : ink }) : null;
        if (tv) { out.push(tv); tl.y = tv.y + Math.max(0, (tv.h - tl.h) / 2); }
        y = Math.max(tl.y + tl.h, tv ? tv.y + tv.h : 0);
        if (T.tot === 'double' && tv) {
          out.push(env.line({ id: 'underline', name: 'Underline', x: x + w * 0.55, y: y + u * 0.3, w: w * 0.45, width: Math.max(1.5, u * 0.05), color: lux ? T.acc : ink }));
          out.push(env.line({ id: 'underline', name: 'Underline', x: x + w * 0.55, y: y + u * 0.55, w: w * 0.45, width: Math.max(1.5, u * 0.05), color: lux ? T.acc : ink }));
          y += u * 0.6;
        }
        y += u * 1.2;
      }
      if (v.footer) { var f = env.text({ id: 'footer', name: 'Footer', text: v.footer, x: x, y: y, w: w, font: lux ? T.hf : T.kf, italic: lux && T.hf !== 'Cinzel' && T.hf !== 'Bodoni Moda' && T.hf !== 'Prata', weight: 400, size: u * (lux ? 1.05 : 0.9), min: u * 0.6, maxLines: 3, align: al, uppercase: !lux && T.hf === 'Courier Prime', color: muted, balance: al === 'center' }); out.push(f); y = f.y + f.h + u * 0.9; }
      if (T.bar) { out.push(env.svg({ id: 'barcode', name: 'Barcode decoration', markup: bars(env, Math.round(w * 0.8), Math.round(u * 2.4), ink, v.title), x: x + w * 0.1, y: y, w: Math.round(w * 0.8), h: Math.round(u * 2.4) })); y += u * 2.4 + u; }
      y += full ? 0 : pad * 0.6 + (T.edge === 'torn' ? tooth : T.edge === 'scallop' ? u * 0.6 : 0);
      return { layers: out, h: y };
    }
    var u = Math.round((full ? W - 2 * pad : pw - 2 * pad) / (lux && full ? 22 : lux ? 19 : 20)), res;
    for (var i = 0; i < 10; i++) { res = build(u); if (res.h <= maxH) break; u = u * Math.max(0.6, Math.min(0.97, maxH / res.h)); }
    var py = Math.round(top + (maxH - res.h) / 2);
    if (full) {
      if (T.board) L.push(env.rect({ id: 'frame', name: 'Board edge', x: 0, y: 0, w: W, h: H, fill: { type: 'none' }, stroke: { width: 36, color: '#7A5534' } }));
      if (T.frame) {
        var fi = 44, fc = T.acc;
        if (T.frame === 'corners') {
          L.push(env.svg({ id: 'frame', name: 'Corner frame', markup: cornersSvg(W - 2 * fi, H - 2 * fi, 90, fc, 3), x: fi, y: fi, w: W - 2 * fi, h: H - 2 * fi }));
          L.push(env.rect({ id: 'frame-inner', name: 'Inner frame', x: fi + 18, y: fi + 18, w: W - 2 * fi - 36, h: H - 2 * fi - 36, fill: { type: 'none' }, stroke: { width: 1.5, color: C.rgba(fc, 0.55) } }));
        } else L.push(env.rect({ id: 'frame', name: 'Frame', x: fi, y: fi, w: W - 2 * fi, h: H - 2 * fi, fill: { type: 'none' }, stroke: { width: 2, color: fc } }));
      }
      if (T.band) L.push(env.rect({ id: 'band', name: 'Header band', x: 0, y: 0, w: W, h: py + bandH, fill: T.band }));
    } else {
      var ph = Math.round(res.h);
      if (T.blobs) {
        L.push(env.ellipse({ id: 'blob', name: 'Blob', x: -W * 0.2, y: -H * 0.08, w: W * 0.66, h: W * 0.66, fill: C.mix(T.bg, T.acc, 0.55) }));
        L.push(env.ellipse({ id: 'blob-2', name: 'Blob', x: W * 0.6, y: H * 0.72, w: W * 0.62, h: W * 0.62, fill: C.mix(T.bg, '#7BD3C4', 0.7) }));
      }
      var sh = { color: 'rgba(0,0,0,.28)', blur: 40, x: 0, y: 16 };
      if (T.edge === 'torn') L.push(env.svg({ id: 'paper', name: 'Receipt paper', markup: tornPaper(pw, ph, paperC, tooth), x: px, y: py, w: pw, h: ph, shadow: sh }));
      else if (T.edge === 'scallop') L.push(env.svg({ id: 'paper', name: 'Receipt paper', markup: scallopPaper(pw, ph, paperC, 12), x: px, y: py, w: pw, h: ph, shadow: sh }));
      else L.push(env.rect({ id: 'paper', name: 'Paper', x: px, y: py, w: pw, h: ph, radius: T.edge === 'round' || T.lay === 'pass' ? 36 : 0, fill: paperC, shadow: lux ? { color: 'rgba(0,0,0,.35)', blur: 50, x: 0, y: 22 } : sh }));
      if (T.orn === 'band') { L.push(env.rect({ id: 'band', name: 'Header band', x: px, y: py, w: pw, h: bandH, radius: 36, fill: C.ensure(T.acc, '#FFFFFF', 4.5) })); L.push(env.rect({ id: 'band-base', name: 'Header band', x: px, y: py + bandH / 2, w: pw, h: bandH / 2, fill: C.ensure(T.acc, '#FFFFFF', 4.5) })); }
      if (T.frame) {
        var ins = Math.round(pw * 0.035);
        L.push(env.rect({ id: 'frame', name: 'Frame', x: px + ins, y: py + ins, w: pw - 2 * ins, h: ph - 2 * ins, fill: { type: 'none' }, stroke: { width: 2, color: T.acc } }));
        if (T.frame === 'double') L.push(env.rect({ id: 'frame-inner', name: 'Inner frame', x: px + ins + 12, y: py + ins + 12, w: pw - 2 * ins - 24, h: ph - 2 * ins - 24, fill: { type: 'none' }, stroke: { width: 1.5, color: T.acc } }));
      }
      if (T.lay === 'pass') {
        var notch = 56, sy;
        var stubY = res.layers.filter(function (l) { return l.id === 'total-label'; })[0];
        sy = stubY ? py + stubY.y - 40 : py + ph * 0.8;
        L.push(env.ellipse({ id: 'notch-left', name: 'Notch', x: px - notch / 2, y: sy - notch / 2, w: notch, h: notch, fill: T.bg }));
        L.push(env.ellipse({ id: 'notch-right', name: 'Notch', x: px + pw - notch / 2, y: sy - notch / 2, w: notch, h: notch, fill: T.bg }));
        L.push(env.line({ id: 'perforation', name: 'Perforation', x: px + notch / 2 + 12, y: sy - 1.5, w: pw - notch - 24, width: 3, dash: [10, 10], color: C.mix(paperC, T.acc, 0.6) }));
      }
    }
    res.layers.forEach(function (l) { l.y += py; });
    L = L.concat(res.layers);
    page.layers = L;
    return { name: 'Receipt — ' + v.title, pages: [page] };
  }

  LE.makers.register({
    id: 'receipt',
    name: 'Receipt list',
    category: 'Social',
    summary: 'A year, a trip or a week as a receipt, a ticket or a ledger.',
    keywords: ['receipt', 'list', 'menu', 'invoice', 'folio', 'year in review', 'recap', 'ticket', 'ledger', 'trip', 'wrapped', 'stats'],
    inputs: [
      { key: 'title', label: 'Title', type: 'text', required: true, max: 32, placeholder: 'My 2026' },
      { key: 'subtitle', label: 'Subtitle', type: 'text', max: 48, placeholder: 'A year, itemised' },
      { key: 'items', label: 'Lines', type: 'list', columns: ['Item', 'Value'], max: 15, cellMax: 36, placeholder: 'Coffees' },
      { key: 'totalLabel', label: 'Total label', type: 'text', max: 20, placeholder: 'Total' },
      { key: 'total', label: 'Total', type: 'text', max: 24, placeholder: '1 great year' },
      { key: 'date', label: 'Date', type: 'date' },
      { key: 'footer', label: 'Footer', type: 'text', max: 80, placeholder: 'Thank you, come again' },
      { key: 'accent', label: 'Colour', type: 'color' }
    ],
    styles: [
      { id: 'receipt', name: 'Receipt', hint: 'A torn till receipt on charcoal' },
      { id: 'bright', name: 'Receipt, bright', hint: 'A torn receipt on a bright gradient' },
      { id: 'ticket', name: 'Ticket', hint: 'A cream ticket with a stub' },
      { id: 'ledger', name: 'Ledger', hint: 'Ruled paper and handwritten entries' }
    ].concat(SET.map(function (s) { var o = { id: s.id, name: s.name, hint: s.hint }; if (s.group) o.group = s.group; return o; })),
    sample: { values: {
      title: 'My 2026', subtitle: 'A year, itemised',
      items: [['Cities visited', '7'], ['Books finished', '23'], ['Coffees', '412'], ['Sunrises seen', '9'], ['New friends', '5'], ['Times I said yes', 'plenty']],
      totalLabel: 'Total', total: '1 good year', date: '2026-12-31', footer: 'Thank you, come again'
    } },
    build: function (v, env) {
      if (BY[env.style]) return styled(v, env, BY[env.style]);
      return classic(v, env);
    }
  });

  /* ---------- The four original looks (unchanged) ---------- */
  function classic(v, env) {
      var W = env.W, H = env.H, C = env.color;
      var top = env.tall ? 210 : 72, bottom = env.tall ? 260 : 72;
      var items = v.items || [['Item', '1']];
      var style = env.style;
      var dateTxt = v.date ? env.date.format(v.date, style === 'ledger' ? 'D MMMM YYYY' : 'DD/MM/YYYY') : '';
      var totalLabel = v.totalLabel || 'Total';
      var page, L = [];

      /* Rows of item (left, up to 2 lines) and value (right), all at one size. */
      function rows(y, x, w, u, o) {
        var out = [];
        var size = u * (o.scale || 1);
        var valW = 0;
        items.forEach(function (r) {
          if (!r[1]) return;
          var f = env.fit({ text: r[1], font: o.valueFont || o.font, weight: o.valueWeight || o.weight, size: size, min: size, w: 100000 });
          valW = Math.max(valW, f.textWidth);
        });
        valW = Math.min(Math.ceil(valW) + 2, w * 0.45);
        var gap = size * 1.2;
        items.forEach(function (r, i) {
          var it = env.text({ id: 'item-' + (i + 1), name: 'Line ' + (i + 1), text: r[0] || ' ', x: x, y: y, w: Math.max(40, w - valW - gap), font: o.font, weight: o.weight, size: size, min: size, lineHeight: o.lh || 1.3, uppercase: o.upper, color: o.ink });
          out.push(it);
          if (r[1]) out.push(env.text({ id: 'value-' + (i + 1), name: 'Value ' + (i + 1), text: r[1], x: x + w - valW, y: y, w: valW, font: o.valueFont || o.font, weight: o.valueWeight || o.weight, size: size, min: size * 0.6, lineHeight: o.lh || 1.3, align: 'right', maxLines: 1, uppercase: o.upper, color: o.valueInk || o.ink }));
          if (o.rule) out.push(o.rule(it.y + it.h + size * 0.12, i));
          y = it.y + it.h + size * (o.rowGap == null ? 0.35 : o.rowGap);
        });
        return { layers: out, y: y };
      }
      function compose(fn, maxH) {
        var u = fn.base, res = null;
        for (var i = 0; i < 8; i++) {
          res = fn(u);
          if (res.h <= maxH) break;
          u = u * Math.max(0.6, Math.min(0.97, maxH / res.h));
        }
        return res;
      }

      if (style === 'receipt' || style === 'bright') {
        var bright = style === 'bright';
        var bg = bright ? (v.accent || '#FF6B4A') : (v.accent ? C.shade(v.accent, 0.72) : '#26252C');
        page = env.page(bright ? { type: 'gradient', kind: 'linear', angle: 135, colors: [C.tint(bg, 0.1), C.shade(bg, 0.12)] } : bg);
        var paperC = bright ? '#FFFFFF' : '#FBFAF5', ink = '#24222A';
        var font = bright ? 'IBM Plex Mono' : 'Space Mono';
        var pw = Math.round(W * (env.tall ? 0.78 : env.square ? 0.62 : 0.7));
        var px = Math.round((W - pw) / 2), pad = Math.round(pw * 0.09), tooth = 14;
        var maxH = H - top - bottom;
        var build = function (u) {
          var out = [], x = px + pad, w = pw - 2 * pad, y = tooth + u * 1.6;
          function sep() { out.push(env.line({ id: 'rule', name: 'Dashed rule', x: x, y: y, w: w, width: 2, dash: [u * 0.45, u * 0.35], color: '#6E6A76' })); y += u * 1.1; }
          var t = env.text({ id: 'title', name: 'Title', text: v.title, x: x, y: y, w: w, font: font, weight: 700, size: u * 2.2, min: u * 1.1, maxLines: 2, uppercase: true, align: 'center', tracking: 0.04, color: bright ? C.ensure(bg, paperC, 4.5) : ink, balance: true });
          out.push(t); y = t.y + t.h + u * 0.4;
          if (v.subtitle) { var s = env.text({ id: 'subtitle', name: 'Subtitle', text: v.subtitle, x: x, y: y, w: w, font: font, weight: 400, size: u * 0.95, min: u * 0.7, maxLines: 2, align: 'center', color: '#4A4652' }); out.push(s); y = s.y + s.h + u * 0.3; }
          if (dateTxt) { var d = env.text({ id: 'date', name: 'Date', text: dateTxt + '   No. ' + ('000' + (env.seed % 9000 + 1000)).slice(-4), x: x, y: y, w: w, font: font, weight: 400, size: u * 0.85, min: u * 0.6, maxLines: 1, align: 'center', color: '#4A4652' }); out.push(d); y = d.y + d.h; }
          y += u * 0.9; sep();
          var r = rows(y, x, w, u, { font: font, weight: 400, ink: ink, lh: 1.3 });
          out = out.concat(r.layers); y = r.y + u * 0.5; sep();
          var tl = env.text({ id: 'total-label', name: 'Total label', text: totalLabel, x: x, y: y, w: w * 0.45, font: font, weight: 700, size: u * 1.25, min: u * 0.8, maxLines: 1, uppercase: true, color: ink });
          out.push(tl);
          if (v.total) out.push(env.text({ id: 'total', name: 'Total', text: v.total, x: x + w * 0.45, y: y, w: w * 0.55, font: font, weight: 700, size: u * 1.25, min: u * 0.7, maxLines: 2, align: 'right', color: ink }));
          y = Math.max.apply(null, out.slice(-2).map(function (l) { return l.y + l.h; })) + u * 0.6; sep();
          if (v.footer) { var f = env.text({ id: 'footer', name: 'Footer', text: v.footer, x: x, y: y, w: w, font: font, weight: 400, size: u * 0.9, min: u * 0.65, maxLines: 3, align: 'center', uppercase: true, tracking: 0.04, color: ink, balance: true }); out.push(f); y = f.y + f.h + u * 0.9; }
          out.push(env.svg({ id: 'barcode', name: 'Barcode decoration', markup: bars(env, Math.round(w * 0.8), Math.round(u * 2.6), ink, v.title), x: x + w * 0.1, y: y, w: Math.round(w * 0.8), h: Math.round(u * 2.6) }));
          y += u * 2.6 + u * 1.6 + tooth;
          return { layers: out, h: y };
        };
        build.base = Math.round(pw / (env.tall ? 21 : 24));
        var res = compose(build, maxH);
        var py = Math.round(top + (maxH - res.h) / 2);
        L.push(env.svg({ id: 'paper', name: 'Receipt paper', markup: tornPaper(pw, Math.round(res.h), paperC, tooth), color: null, x: px, y: py, w: pw, h: Math.round(res.h), shadow: { color: 'rgba(0,0,0,.28)', blur: 40, x: 0, y: 16 } }));
        res.layers.forEach(function (l) { l.y += py; });
        L = L.concat(res.layers);
      } else if (style === 'ticket') {
        var navy = v.accent ? C.shade(v.accent, 0.55) : '#1F2A44';
        page = env.page(navy);
        var card = '#F5E6C8', tink = '#1F2A44', tacc = C.ensure(v.accent || '#C8432B', card, 4.5);
        var tw = W - 2 * (env.tall ? 90 : 80), tx = (W - tw) / 2, tpad = 64;
        var tb = function (u) {
          var out = [], x = tx + tpad, w = tw - 2 * tpad, y = tpad;
          out.push(env.text({ id: 'admit', name: 'Kicker', text: v.subtitle || 'Admit one', x: x, y: y, w: w, font: 'Space Grotesk', weight: 700, size: u * 0.9, min: u * 0.6, maxLines: 2, uppercase: true, tracking: 0.2, color: tacc }));
          y = out[0].y + out[0].h + u * 0.3;
          var t = env.text({ id: 'title', name: 'Title', text: v.title, x: x, y: y, w: w, font: 'Bebas Neue', weight: 400, size: u * 4.4, min: u * 2, maxLines: 2, lineHeight: 0.95, color: tink });
          out.push(t); y = t.y + t.h + u * 0.9;
          out.push(env.line({ id: 'rule', name: 'Rule', x: x, y: y, w: w, width: 3, color: tink })); y += u * 1.1;
          var r = rows(y, x, w, u, { font: 'Space Grotesk', weight: 400, valueWeight: 700, ink: tink, lh: 1.25, rowGap: 0.45 });
          out = out.concat(r.layers); y = r.y + u * 0.6;
          out.push(env.line({ id: 'rule', name: 'Rule', x: x, y: y, w: w, width: 3, color: tink })); y += u * 0.9;
          var tl = env.text({ id: 'total-label', name: 'Total label', text: totalLabel, x: x, y: y, w: w * 0.45, font: 'Bebas Neue', weight: 400, size: u * 1.9, min: u, maxLines: 1, color: tink });
          out.push(tl);
          if (v.total) out.push(env.text({ id: 'total', name: 'Total', text: v.total, x: x + w * 0.4, y: y, w: w * 0.6, font: 'Bebas Neue', weight: 400, size: u * 1.9, min: u, maxLines: 2, align: 'right', color: tacc }));
          y = Math.max.apply(null, out.slice(-2).map(function (l) { return l.y + l.h; })) + tpad * 0.8;
          var stubY = y;
          y += tpad * 0.8;
          var sl = [];
          if (dateTxt) sl.push(env.text({ id: 'date', name: 'Date', text: dateTxt, x: x, y: y, w: w * 0.5, font: 'Space Grotesk', weight: 700, size: u * 0.95, min: u * 0.7, maxLines: 1, tracking: 0.08, color: tink }));
          if (v.footer) sl.push(env.text({ id: 'footer', name: 'Footer', text: v.footer, x: x, y: y + (dateTxt ? u * 1.5 : 0), w: w * 0.56, font: 'Space Grotesk', weight: 400, size: u * 0.8, min: u * 0.6, maxLines: 3, color: '#3B4560' }));
          var bw = Math.round(w * 0.38), bh = Math.round(u * 2.4);
          sl.push(env.svg({ id: 'barcode', name: 'Barcode decoration', markup: bars(env, bw, bh, tink, v.title + 't'), x: x + w - bw, y: y, w: bw, h: bh }));
          out = out.concat(sl);
          y = Math.max.apply(null, sl.map(function (l) { return l.y + l.h; })) + tpad;
          return { layers: out, h: y, stubY: stubY };
        };
        tb.base = Math.round(tw / 26);
        var tr = compose(tb, H - top - bottom);
        var ty = Math.round(top + (H - top - bottom - tr.h) / 2);
        L.push(env.rect({ id: 'ticket', name: 'Ticket card', x: tx, y: ty, w: tw, h: Math.round(tr.h), radius: 28, fill: card, shadow: { color: 'rgba(0,0,0,.3)', blur: 40, x: 0, y: 16 } }));
        var notch = 56, sy = ty + tr.stubY;
        L.push(env.ellipse({ id: 'notch-left', name: 'Notch', x: tx - notch / 2, y: sy - notch / 2, w: notch, h: notch, fill: navy }));
        L.push(env.ellipse({ id: 'notch-right', name: 'Notch', x: tx + tw - notch / 2, y: sy - notch / 2, w: notch, h: notch, fill: navy }));
        L.push(env.line({ id: 'perforation', name: 'Perforation', x: tx + notch / 2 + 12, y: sy - 1.5, w: tw - notch - 24, width: 3, dash: [10, 10], color: '#B9A47E' }));
        tr.layers.forEach(function (l) { l.y += ty; });
        L = L.concat(tr.layers);
      } else {
        /* Ledger: ruled paper, a red margin, handwritten entries. */
        var paper = '#F7F2E5', blue = '#1E2B5C', red = '#B3303A', rule = '#B8C7DE';
        page = env.page(paper);
        var mx = env.tall ? 110 : 96, lx = mx + 70;
        L.push(env.rect({ id: 'margin', name: 'Margin line', x: lx - 36, y: 0, w: 3, h: H, fill: red }));
        var lb = function (u) {
          var out = [], x = lx, w = W - lx - mx, y = 0;
          var t = env.text({ id: 'title', name: 'Title', text: v.title, x: x, y: y, w: w, font: 'Libre Baskerville', weight: 700, size: u * 2.3, min: u * 1.2, maxLines: 2, lineHeight: 1.12, color: blue });
          out.push(t); y = t.y + t.h + u * 0.3;
          var meta = [v.subtitle, dateTxt].filter(Boolean).join(' · ');
          if (meta) { var mt = env.text({ id: 'subtitle', name: 'Subtitle', text: meta, x: x, y: y, w: w, font: 'Libre Baskerville', italic: true, weight: 400, size: u * 0.85, min: u * 0.6, maxLines: 2, color: '#4B5878' }); out.push(mt); y = mt.y + mt.h; }
          y += u * 1.1;
          out.push(env.line({ id: 'rule', name: 'Double rule', x: lx - 34, y: y, w: W - lx + 34, width: 2, color: blue })); y += u * 0.9;
          var r = rows(y, x, w, u, { font: 'Kalam', weight: 400, ink: blue, lh: 1.25, rowGap: 0.3,
            rule: function (ry, i) { return env.line({ id: 'rule', name: 'Ruled line', x: 0, y: ry, w: W, width: 2, color: rule }); } });
          out = out.concat(r.layers); y = r.y + u * 0.5;
          var tl = env.text({ id: 'total-label', name: 'Total label', text: totalLabel, x: x, y: y, w: w * 0.45, font: 'Libre Baskerville', weight: 700, size: u * 1.1, min: u * 0.7, maxLines: 1, uppercase: true, tracking: 0.08, color: blue });
          out.push(tl);
          var tv = v.total ? env.text({ id: 'total', name: 'Total', text: v.total, x: x + w * 0.4, y: y - u * 0.15, w: w * 0.6, font: 'Kalam', weight: 700, size: u * 1.4, min: u * 0.8, maxLines: 2, align: 'right', color: red }) : null;
          if (tv) {
            out.push(tv);
            var uy = tv.y + tv.h + 4;
            out.push(env.line({ id: 'underline', name: 'Underline', x: tv.x, y: uy, w: tv.w, width: 3, color: red }));
            out.push(env.line({ id: 'underline', name: 'Underline', x: tv.x, y: uy + 9, w: tv.w, width: 3, color: red }));
            y = uy + 9;
          } else y = tl.y + tl.h;
          if (v.footer) { y += u * 1.4; var f = env.text({ id: 'footer', name: 'Footer', text: v.footer, x: x, y: y, w: w, font: 'Kalam', weight: 400, size: u, min: u * 0.7, maxLines: 3, color: '#4B5878' }); out.push(f); y = f.y + f.h; }
          return { layers: out, h: y };
        };
        lb.base = Math.round((W - lx - mx) / 19);
        var lr = compose(lb, H - top - bottom);
        var ly = Math.round(top + (H - top - bottom - lr.h) / 2);
        lr.layers.forEach(function (l) { l.y += ly; });
        L = L.concat(lr.layers);
      }
      page.layers = L;
      return { name: 'Receipt — ' + v.title, pages: [page] };
  }
})();
