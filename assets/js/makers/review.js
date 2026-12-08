/* Quick maker: review / testimonial card (V20). */
(function () {
  'use strict';
  var LE = window.LE;
  if (!LE || !LE.makers) return;

  function starPoints(cx, cy, R, r) {
    var pts = [];
    for (var i = 0; i < 10; i++) {
      var a = -Math.PI / 2 + i * Math.PI / 5, rad = i % 2 ? r : R;
      pts.push((cx + Math.cos(a) * rad).toFixed(2) + ',' + (cy + Math.sin(a) * rad).toFixed(2));
    }
    return pts.join(' ');
  }
  /* Five stars as one graphic; halves use a hard-stop gradient. Plain SVG, no script. */
  function starsSvg(rating, on, off) {
    var out = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 560 100" preserveAspectRatio="xMinYMid meet"><defs><linearGradient id="half" x1="0" x2="1" y1="0" y2="0">' +
      '<stop offset="0.5" stop-color="' + on + '"/><stop offset="0.5" stop-color="' + off + '"/></linearGradient></defs>';
    for (var i = 0; i < 5; i++) {
      var f = rating - i;
      var fill = f >= 1 ? on : f >= 0.5 ? 'url(#half)' : off;
      out += '<polygon points="' + starPoints(50 + i * 115, 52, 48, 20) + '" fill="' + fill + '"/>';
    }
    return out + '</svg>';
  }
  function initials(name) {
    var parts = String(name || '?').trim().split(/\s+/).filter(Boolean);
    var s = parts.length > 1 ? parts[0].charAt(0) + parts[parts.length - 1].charAt(0) : (parts[0] || '?').slice(0, 2);
    return s.toUpperCase();
  }

  /* ---------- Styled set: ten luxury looks (group 'luxury') and the well-known review styles ---------- */
  function r1(n) { return Math.round(n * 10) / 10; }
  function svgDoc(w, h, body) { return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + r1(w) + ' ' + r1(h) + '">' + body + '</svg>'; }
  function hl(x1, x2, y, c, s) { return '<path d="M' + r1(x1) + ' ' + r1(y) + 'H' + r1(x2) + '" stroke="' + c + '" stroke-width="' + r1(s) + '" fill="none"/>'; }
  function ornament(kind, w, h, c) {
    var m = h / 2, s = Math.max(1.5, h * 0.07), cx = w / 2, b = '';
    if (kind === 'diamond') { var d = h * 0.3; b = hl(0, cx - d * 2.4, m, c, s) + hl(cx + d * 2.4, w, m, c, s) + '<path d="M' + r1(cx) + ' ' + r1(m - d) + 'L' + r1(cx + d) + ' ' + r1(m) + 'L' + r1(cx) + ' ' + r1(m + d) + 'L' + r1(cx - d) + ' ' + r1(m) + 'Z" fill="' + c + '"/>'; }
    else if (kind === 'dots') { var rr = h * 0.12; for (var i = -1; i <= 1; i++) b += '<circle cx="' + r1(cx + i * rr * 5) + '" cy="' + r1(m) + '" r="' + r1(rr) + '" fill="' + c + '"/>'; }
    else b = hl(0, w, m, c, s);
    return svgDoc(w, h, b);
  }
  /* Stars: solid (filled, halves by a hard stop) or fine (thin outlines, filled ones solid). */
  function stars2(rating, on, off, fine) {
    var out = '<defs><linearGradient id="h" x1="0" x2="1" y1="0" y2="0"><stop offset="0.5" stop-color="' + on + '"/><stop offset="0.5" stop-color="' + (fine ? 'rgba(0,0,0,0)' : off) + '"/></linearGradient></defs>';
    for (var i = 0; i < 5; i++) {
      var f = rating - i, fill = f >= 1 ? on : f >= 0.5 ? 'url(#h)' : (fine ? 'none' : off);
      var pts = starPoints(50 + i * 115, 52, fine ? 40 : 48, fine ? 15 : 20);
      out += '<polygon points="' + pts + '" fill="' + fill + '"' + (fine ? ' stroke="' + on + '" stroke-width="3" stroke-linejoin="round"' : '') + '/>';
    }
    return svgDoc(560, 100, out);
  }
  function cornersSvg(w, h, len, c, s) {
    var o = s / 2, d = 'M' + o + ' ' + len + 'V' + o + 'H' + len + 'M' + (w - len) + ' ' + o + 'H' + (w - o) + 'V' + len + 'M' + (w - o) + ' ' + (h - len) + 'V' + (h - o) + 'H' + (w - len) + 'M' + len + ' ' + (h - o) + 'H' + o + 'V' + (h - len);
    return svgDoc(w, h, '<path d="' + d + '" stroke="' + c + '" stroke-width="' + r1(s) + '" fill="none"/>');
  }
  function archFrameSvg(w, h, c, s) { var o = s / 2, r = w / 2 - o; return svgDoc(w, h, '<path d="M' + o + ' ' + (h - o) + 'V' + r1(r + o) + 'A' + r1(r) + ' ' + r1(r) + ' 0 0 1 ' + r1(w - o) + ' ' + r1(r + o) + 'V' + (h - o) + 'Z" stroke="' + c + '" stroke-width="' + r1(s) + '" fill="none"/>'); }

  var LUX = 'luxury';
  /* lay: centre | left | split | overlay | card | score | type | bubble. Fields as in the quote maker; st: star look
     (solid | fine | none), av: avatar beside the name. */
  var SET = [
    { id: 'concierge', name: 'Concierge ivory', group: LUX, hint: 'Ivory, a double hairline frame, gold fine stars', lay: 'centre', bg: '#F5F0E6', ink: '#1E1A15', muted: '#6B5F4F', acc: '#A8875A', qf: 'Cormorant Garamond', qw: 500, qi: true, qs: 1.06, nf: 'Jost', nw: 500, nu: true, nt: 0.3, st: 'fine', frame: 'double', orn: 'diamond', M: 150 },
    { id: 'noir', name: 'Noir and gold', group: LUX, hint: 'Black lacquer, Bodoni, gold stars', lay: 'centre', bg: '#0D0C0B', ink: '#F4EEE3', muted: '#BDB3A3', acc: '#C9A66B', qf: 'Bodoni Moda', qw: 400, qs: 0.9, lh: 1.24, nf: 'Montserrat', nw: 500, nu: true, nt: 0.32, st: 'fine', frame: 'single', M: 150 },
    { id: 'emerald', name: 'Emerald salon', group: LUX, hint: 'Deep green, gold corners, engraved capitals', lay: 'centre', bg: '#0E3A2D', ink: '#F3EEDF', muted: '#C9C1A8', acc: '#CDB27A', qf: 'Cormorant Garamond', qw: 500, qi: true, qs: 1.04, nf: 'Cinzel', nw: 600, nu: true, nt: 0.16, st: 'solid', frame: 'corners', orn: 'dots', M: 150 },
    { id: 'bordeaux', name: 'Bordeaux suite', group: LUX, hint: 'A photograph beside a wine-red panel', lay: 'split', bg: '#4A1420', ink: '#F6EEE6', muted: '#D9C3BC', acc: '#D2AE78', qf: 'Playfair Display', qw: 400, qi: true, nf: 'Jost', nw: 500, nu: true, nt: 0.28, st: 'fine' },
    { id: 'private', name: 'Private client', group: LUX, hint: 'Navy, a fine rule, Garamond flush left', lay: 'left', bg: '#0F1C2E', ink: '#F1ECE2', muted: '#AEB6C4', acc: '#B89A62', qf: 'EB Garamond', qw: 400, qs: 0.96, nf: 'Montserrat', nw: 500, nu: true, nt: 0.28, st: 'fine', mark: true },
    { id: 'champagne', name: 'Champagne', group: LUX, hint: 'A warm champagne gradient and a display serif', lay: 'centre', grad: ['#F6EBDA', '#E7D3B3'], bg: '#EEDFC6', ink: '#2E241A', muted: '#5E4E3C', acc: '#8F6E3E', qf: 'Prata', qw: 400, qs: 0.86, lh: 1.24, nf: 'Jost', nw: 500, nu: true, nt: 0.34, st: 'solid', frame: 'inset', orn: 'dots', M: 140 },
    { id: 'suite', name: 'Grand hotel', group: LUX, hint: 'A full photograph inside a white hairline frame', lay: 'overlay', bg: '#1A1714', ink: '#FFFFFF', muted: '#EDE6DA', acc: '#FFFFFF', qf: 'Cormorant Garamond', qw: 500, qi: true, qs: 1.02, nf: 'Jost', nw: 500, nu: true, nt: 0.32, st: 'fine', frame: 'single' },
    { id: 'seal', name: 'Monogram seal', group: LUX, hint: 'The reviewer’s initials in a gold seal', lay: 'centre', bg: '#F2EEE7', ink: '#1A1A1A', muted: '#5D584F', acc: '#9C8155', qf: 'Bodoni Moda', qw: 400, qs: 0.88, lh: 1.24, nf: 'Cinzel', nw: 500, nu: true, nt: 0.2, st: 'fine', seal: true, orn: 'line', M: 140 },
    { id: 'gallery', name: 'Gallery label', group: LUX, hint: 'A matted product photo and a museum caption', lay: 'gallery', bg: '#F4F2EE', ink: '#1B1B1B', muted: '#5C5A56', acc: '#1B1B1B', qf: 'Libre Caslon Text', qw: 400, qi: true, nf: 'Inter', nw: 600, nu: true, nt: 0.18, st: 'fine', M: 110 },
    { id: 'riviera', name: 'Riviera arch', group: LUX, hint: 'Sea blue on sand inside a fine arch', lay: 'centre', bg: '#EFE6D6', ink: '#16324F', muted: '#3E5770', acc: '#16324F', qf: 'Libre Caslon Text', qw: 400, qi: true, qs: 0.88, nf: 'Jost', nw: 500, nu: true, nt: 0.28, st: 'fine', frame: 'arch', M: 150 },

    { id: 'clean', name: 'Clean testimonial', hint: 'White, avatar, the house style of most product sites', lay: 'left', bg: '#FFFFFF', ink: '#101828', muted: '#475467', acc: '#F5A524', qf: 'Inter', qw: 500, qs: 0.78, lh: 1.32, track: -0.01, nf: 'Inter', nw: 600, st: 'solid', av: true },
    { id: 'score', name: 'Big score', hint: 'The rating as a big number', lay: 'score', bg: '#F7F7F5', ink: '#111111', muted: '#555555', acc: '#111111', qf: 'Inter Tight', qw: 500, qs: 0.7, lh: 1.3, nf: 'Inter Tight', nw: 700, st: 'solid', starOn: '#111111', av: true },
    { id: 'swiss', name: 'Swiss grid', hint: 'Rules, a red square, grotesque type', lay: 'swiss', bg: '#FFFFFF', ink: '#111111', muted: '#4A4A4A', acc: '#E2231A', qf: 'Inter Tight', qw: 600, qs: 0.92, lh: 1.1, track: -0.02, nf: 'Inter Tight', nw: 700, st: 'solid', starOn: '#E2231A' },
    { id: 'magazine', name: 'Press quote', hint: 'Red quotation marks, Instrument Serif', lay: 'left', bg: '#FBFAF7', ink: '#141414', muted: '#545454', acc: '#D7261E', qf: 'Instrument Serif', qw: 400, qs: 1.12, lh: 1.08, nf: 'Inter', nw: 700, nu: true, nt: 0.14, st: 'solid', starOn: '#141414', mark: true, bigMark: true },
    { id: 'poster', name: 'Loud statement', hint: 'Huge condensed capitals', lay: 'type', bg: '#151515', ink: '#F4F1EA', muted: '#C9C4BA', acc: '#C8FF3D', qf: 'Anton', qw: 400, qu: true, lh: 1.02, nf: 'Inter', nw: 700, nu: true, nt: 0.14, st: 'solid' },
    { id: 'softcard', name: 'Soft card', hint: 'A rounded white card on a pastel', lay: 'card', bg: '#E6E1FA', ink: '#191530', muted: '#55506B', acc: '#6B4EFF', card: '#FFFFFF', qf: 'Plus Jakarta Sans', qw: 500, qs: 0.82, lh: 1.32, nf: 'Plus Jakarta Sans', nw: 700, st: 'solid', av: true, tintBg: true, align: 'left' },
    { id: 'gradient', name: 'Vivid gradient', hint: 'Bright gradient, bold white words', lay: 'centre', grad: ['#FF6A3D', '#E5267A'], bg: '#F2485B', ink: '#FFFFFF', muted: '#FFFFFF', acc: '#FFFFFF', qf: 'Poppins', qw: 700, qs: 0.8, lh: 1.2, nf: 'Poppins', nw: 700, st: 'solid', starOn: '#FFFFFF', starOff: 'rgba(255,255,255,0.35)', av: true, gradAccent: true },
    { id: 'split', name: 'Product split', hint: 'Product photo on one side, words on white', lay: 'split', bg: '#FFFFFF', ink: '#15151A', muted: '#55555F', acc: '#15151A', qf: 'Fraunces', qw: 500, nf: 'Inter', nw: 700, nu: true, nt: 0.12, st: 'solid', starOn: '#15151A' },
    { id: 'serene', name: 'Serene', hint: 'Small words, a lot of white space', lay: 'centre', bg: '#FFFFFF', ink: '#2A2A2A', muted: '#6A6A6A', acc: '#2A2A2A', qf: 'Newsreader', qw: 400, qi: true, qs: 0.6, lh: 1.36, nf: 'Inter', nw: 500, nu: true, nt: 0.22, st: 'fine', orn: 'line', M: 190 },
    { id: 'bubble', name: 'Message bubble', hint: 'The review as a sent message', lay: 'bubble', bg: '#EAF2FF', ink: '#0F1A2E', muted: '#4A5872', acc: '#2F6BFF', qf: 'DM Sans', qw: 500, qs: 0.8, lh: 1.3, nf: 'DM Sans', nw: 700, st: 'solid', av: true, tintBg: true },
    { id: 'midnight', name: 'Midnight glow', hint: 'Dark with a soft colour glow', lay: 'centre', bg: '#0B0D17', ink: '#F2F4FA', muted: '#AAB0C4', acc: '#8B9BFF', qf: 'Sora', qw: 600, qs: 0.82, lh: 1.22, nf: 'Sora', nw: 600, st: 'solid', glow: true, av: true },
    { id: 'botanical', name: 'Botanical', hint: 'Sage and cream, a gentle serif', lay: 'centre', bg: '#E4E8DB', ink: '#203126', muted: '#4A5E4F', acc: '#5C7A5F', qf: 'Fraunces', qw: 400, qi: true, qs: 0.9, nf: 'DM Sans', nw: 700, nu: true, nt: 0.16, st: 'solid', orn: 'dots', av: true, M: 120 },
    { id: 'newsprint', name: 'Newsprint', hint: 'Thick and thin rules, an old-style serif', lay: 'left', bg: '#F0ECE2', ink: '#161512', muted: '#4D4A42', acc: '#161512', qf: 'Libre Caslon Text', qw: 700, qs: 0.84, lh: 1.18, nf: 'Libre Franklin', nw: 700, nu: true, nt: 0.12, st: 'solid', news: true },
    { id: 'brutal', name: 'Brutalist', hint: 'Thick black borders, a hard shadow', lay: 'card', bg: '#FF90E8', ink: '#0A0A0A', muted: '#0A0A0A', acc: '#0A0A0A', card: '#FFFFFF', border: true, qf: 'Archivo Black', qw: 400, qs: 0.74, lh: 1.1, nf: 'Space Mono', nw: 700, nu: true, nt: 0.04, st: 'solid', starOn: '#0A0A0A', starOff: '#D6D6D6', align: 'left', radius: 0 },
    { id: 'playful', name: 'Playful', hint: 'Bright blobs and a rounded face', lay: 'card', bg: '#FFE7B8', ink: '#2B1838', muted: '#5B4868', acc: '#FF5C8A', card: '#FFFFFF', qf: 'Fredoka', qw: 600, qs: 0.86, lh: 1.2, nf: 'Fredoka', nw: 600, st: 'solid', blobs: true, av: true, align: 'center', tintBg: true }
  ];
  var BY = {};
  SET.forEach(function (s) { BY[s.id] = s; });

  function styled(v, env, T0) {
    var W = env.W, H = env.H, C = env.color, k = env.k;
    var T = Object.assign({}, T0);
    var q = String(v.review || '').trim();
    var long = q.length > 180, mid = q.length > 100;
    var top = env.tall ? 230 : 0, bottom = env.tall ? 300 : 0;
    var M = Math.round((T.M || 100) * k);
    var rating = v.rating == null ? null : v.rating;
    var L = [];
    if (v.accent) {
      if (T.gradAccent) { T.grad = [C.shade(v.accent, 0.2), C.tint(v.accent, 0.12)]; T.bg = v.accent; }
      else if (T.tintBg) { T.bg = C.tint(v.accent, 0.8); T.acc = v.accent; }
      else T.acc = v.accent;
    }
    var bgBase = T.grad ? C.mix(T.grad[0], T.grad[1], 0.5) : T.bg;
    var page = env.page(T.grad ? { type: 'gradient', kind: 'linear', angle: 135, colors: T.grad.slice() } : T.bg);
    var ink = C.readable(bgBase, [T.ink, '#16131C', '#FFFFFF']);
    var muted = C.ensure(T.muted, bgBase, 4.5);
    var orn = T.acc;
    var baseQ = (long ? 54 : mid ? 68 : 86) * (T.qs || 1) * k;

    function hOf(ls) { if (!ls.length) return 0; var t = Infinity, b = -Infinity; ls.forEach(function (l) { t = Math.min(t, l.y); b = Math.max(b, l.y + l.h); }); return b - t; }
    function moveTo(ls, y) { if (!ls.length) return y; var t = Math.min.apply(null, ls.map(function (l) { return l.y; })); ls.forEach(function (l) { l.y += y - t; }); return y + hOf(ls); }
    function stackAll(groups, gap) { var y = 0, out = []; groups.forEach(function (g) { if (!g || !g.length) return; y = moveTo(g, y) + gap; out = out.concat(g); }); return out; }
    function body(spec) {
      return env.text(Object.assign({ id: 'review', name: 'Review', text: T.mark && !T.bigMark ? '“' + q + '”' : q, font: T.qf, weight: T.qw, italic: !!T.qi, uppercase: !!T.qu, size: baseQ, min: 22 * k, lineHeight: T.lh || 1.24, tracking: T.track || 0, color: ink }, spec));
    }
    function starRow(x, w, align, under, h) {
      if (rating == null || T.st === 'none') return [];
      h = (h || (T.st === 'fine' ? 34 : 44)) * k;
      var on = T.starOn || (T.st === 'fine' || (T.group === LUX) ? orn : '#F2B33D');
      var off = T.starOff || C.mix(under, on, 0.22);
      var sw = h * 5.6, sx = align === 'center' ? x + (w - sw) / 2 : align === 'right' ? x + w - sw : x;
      return [env.svg({ id: 'stars', name: 'Stars ' + rating + ' of 5', markup: stars2(rating, on, off, T.st === 'fine'), x: sx, y: 0, w: sw, h: h })];
    }
    function person(x, w, align, inkC, mutedC, under, opts) {
      opts = opts || {};
      var out = [], av = (T.av || opts.av) && !opts.noAv ? Math.round((opts.avSize || 100) * k) : 0, tx = x, tw = w;
      var al = align;
      if (av) {
        if (v.photo) out.push(env.photo({ id: 'avatar', name: 'Photo', src: v.photo, x: 0, y: 0, w: av, h: av, mask: 'ellipse', label: 'Photo or logo' }));
        else {
          var circ = C.ensure(orn, under, 3);
          out.push(env.ellipse({ id: 'avatar-bg', name: 'Initials circle', x: 0, y: 0, w: av, h: av, fill: circ }));
          out.push(env.text({ id: 'initials', name: 'Initials', text: initials(v.name), x: 0, y: 0, w: av, h: av, valign: 'middle', align: 'center', font: T.nf, weight: 700, size: av * 0.36, color: C.readable(circ, ['#FFFFFF', '#16131C']) }));
        }
      }
      var sizeN = T.nu ? 24 : 32, nm = env.text({ id: 'name', name: 'Name', text: v.name, x: 0, y: 0, w: (av && align !== 'center' ? w - av - 24 * k : w), font: T.nf, weight: T.nw, size: sizeN * k, min: 16 * k, maxLines: 1, uppercase: !!T.nu, tracking: T.nt || 0, align: av && align !== 'center' ? 'left' : al, color: inkC });
      var txt = [nm];
      if (v.role) txt.push(env.text({ id: 'role', name: 'Role', text: v.role, x: 0, y: 0, w: nm.w > 0 ? (av && align !== 'center' ? w - av - 24 * k : w) : w, font: T.rf || (T.group === LUX ? T.qf : T.nf), italic: T.group === LUX && !!T.qi, weight: 400, size: (T.group === LUX ? 28 : 26) * k, min: 15 * k, maxLines: 2, align: av && align !== 'center' ? 'left' : al, color: mutedC }));
      txt[0].y = 0; if (txt[1]) txt[1].y = txt[0].h + 6 * k;
      var th = hOf(txt);
      if (av && align !== 'center') {
        var ax = x, bx = x + av + 24 * k;
        out.forEach(function (l) { l.x += ax; l.y += Math.max(0, (th - av) / 2); });
        txt.forEach(function (l) { l.x += bx; l.y += Math.max(0, (av - th) / 2); });
        return out.concat(txt);
      }
      if (av) { out.forEach(function (l) { l.x += x + (w - av) / 2; }); txt.forEach(function (l) { l.x += x; l.y += av + 18 * k; }); return out.concat(txt); }
      txt.forEach(function (l) { l.x += x; });
      return txt;
    }
    function frameLayers(color, opts) {
      opts = opts || {};
      var out = [], f = T.frame, ins = opts.inset || Math.round(44 * k), sw = Math.max(2, 2 * k);
      var fx = ins, fy = ins + (opts.top || 0), fw = W - 2 * ins, fh = H - 2 * ins - (opts.top || 0) - (opts.bottom || 0);
      if (f === 'double' || f === 'single' || f === 'inset') {
        out.push(env.rect({ id: 'frame', name: 'Frame', x: fx, y: fy, w: fw, h: fh, fill: { type: 'none' }, stroke: { width: f === 'inset' ? sw * 1.5 : sw, color: color } }));
        if (f === 'double') out.push(env.rect({ id: 'frame-inner', name: 'Inner frame', x: fx + 14 * k, y: fy + 14 * k, w: fw - 28 * k, h: fh - 28 * k, fill: { type: 'none' }, stroke: { width: Math.max(1.5, 1.2 * k), color: color } }));
      } else if (f === 'corners') {
        out.push(env.svg({ id: 'frame', name: 'Corner frame', markup: cornersSvg(fw, fh, 90 * k, color, sw * 1.4), x: fx, y: fy, w: fw, h: fh }));
        out.push(env.rect({ id: 'frame-inner', name: 'Inner frame', x: fx + 18 * k, y: fy + 18 * k, w: fw - 36 * k, h: fh - 36 * k, fill: { type: 'none' }, stroke: { width: Math.max(1.5, 1.2 * k), color: C.rgba(color, 0.55) } }));
      }
      return out;
    }
    var lay = T.lay;
    if (lay === 'score' && rating == null) lay = 'left';
    if (lay === 'centre') {
      if (T.glow) {
        var g1 = W * 1.1;
        L.push(env.ellipse({ id: 'glow', name: 'Glow', x: -W * 0.35, y: -H * 0.25, w: g1, h: g1, fill: { type: 'radial', colors: [C.rgba(T.acc, 0.5), C.rgba(T.acc, 0.12), C.rgba(T.acc, 0)] } }));
        L.push(env.ellipse({ id: 'glow-2', name: 'Glow', x: W * 0.35, y: H * 0.45, w: g1, h: g1, fill: { type: 'radial', colors: [C.rgba('#36D6C3', 0.28), C.rgba('#36D6C3', 0.08), C.rgba('#36D6C3', 0)] } }));
      }
      L = L.concat(frameLayers(T.frame === 'inset' ? C.rgba(orn, 0.7) : orn, { top: env.tall ? 150 : 0, bottom: env.tall ? 200 : 0 }));
      var area = { x: M, y: Math.max(top, M), w: W - 2 * M, h: H - Math.max(top, M) - Math.max(bottom, M) };
      if (T.frame === 'arch') {
        var ah = env.tall ? H - top - bottom : H - 112 * k, aw = Math.min(W - 180 * k, ah * 0.74);
        var ax = (W - aw) / 2, ay = env.tall ? top : 56 * k;
        L.push(env.svg({ id: 'frame', name: 'Arch frame', markup: archFrameSvg(aw, ah, orn, Math.max(2, 2.2 * k)), x: ax, y: ay, w: aw, h: ah }));
        area = { x: ax + aw * 0.12, y: ay + aw * 0.3, w: aw * 0.76, h: ah - aw * 0.3 - 60 * k };
      }
      var seal = [];
      if (T.seal) {
        var sd = Math.round(150 * k);
        seal.push(env.ellipse({ id: 'seal', name: 'Seal', x: 0, y: 0, w: sd, h: sd, fill: { type: 'none' }, stroke: { width: Math.max(2, 2 * k), color: orn } }));
        seal.push(env.ellipse({ id: 'seal-inner', name: 'Seal ring', x: 10 * k, y: 10 * k, w: sd - 20 * k, h: sd - 20 * k, fill: { type: 'none' }, stroke: { width: Math.max(1.5, 1 * k), color: orn } }));
        seal.push(env.text({ id: 'monogram', name: 'Monogram', text: initials(v.name), x: 0, y: 0, w: sd, h: sd, valign: 'middle', align: 'center', font: 'Bodoni Moda', weight: 400, size: sd * 0.36, tracking: 0.04, color: C.ensure(orn, bgBase, 4.5) }));
        seal.forEach(function (l) { l.x += W / 2 - sd / 2; });
      }
      var avTop = T.av && !T.seal ? person(area.x, area.w, 'center', ink, muted, bgBase, { avSize: 120 }).slice(0, v.photo ? 1 : 2) : [];
      var st = starRow(area.x, area.w, 'center', bgBase);
      var who = person(area.x, area.w, 'center', ink, muted, bgBase, { noAv: true });
      var on = T.orn ? [env.svg({ id: 'ornament', name: 'Ornament', markup: ornament(T.orn, 180 * k, 22 * k, orn), x: area.x + (area.w - 180 * k) / 2, y: 0, w: 180 * k, h: 22 * k })] : [];
      var gap = 40 * k;
      var used = hOf(seal) + hOf(avTop) + hOf(st) + hOf(on) + hOf(who) + gap * 5;
      var rv = body({ x: area.x, y: 0, w: area.w, h: Math.max(80 * k, area.h - used), align: 'center', balance: true });
      var blk = stackAll([seal, avTop, st, [rv], on, who], gap);
      env.place(blk, area, 'middle');
      L = L.concat(blk);
    } else if (lay === 'left' || lay === 'score' || lay === 'swiss') {
      var la = { x: M, y: Math.max(top, M), w: W - 2 * M, h: H - Math.max(top, M) - Math.max(bottom, M) };
      var head = [];
      if (T.news) {
        head.push(env.rect({ id: 'rule-thick', name: 'Thick rule', x: la.x, y: 0, w: la.w, h: 10 * k, fill: ink }));
        head.push(env.rect({ id: 'rule-thin', name: 'Thin rule', x: la.x, y: 18 * k, w: la.w, h: Math.max(2, 2 * k), fill: ink }));
      } else if (lay === 'swiss') {
        head.push(env.rect({ id: 'rule-top', name: 'Rule', x: la.x, y: 0, w: la.w, h: 6 * k, fill: ink }));
        head.push(env.rect({ id: 'square', name: 'Red square', x: la.x, y: 40 * k, w: 64 * k, h: 64 * k, fill: orn }));
      }
      var score = [];
      if (lay === 'score') {
        var big = env.text({ id: 'score', name: 'Score', text: (Math.round(rating * 10) / 10).toFixed(1), x: la.x, y: 0, w: la.w * 0.6, font: 'Inter Tight', weight: 700, size: 220 * k, min: 80 * k, maxLines: 1, lineHeight: 0.95, tracking: -0.04, color: ink });
        var of = env.text({ id: 'out-of', name: 'Out of', text: 'out of 5', x: la.x, y: 0, w: la.w * 0.5, font: 'Inter Tight', weight: 500, size: 30 * k, min: 18 * k, maxLines: 1, color: muted });
        of.y = big.h + 4 * k;
        score = [big, of];
      }
      var mk = T.mark && T.bigMark ? [env.text({ id: 'mark', name: 'Quote mark', text: '“', x: la.x - 4 * k, y: 0, w: 220 * k, font: T.qf, weight: 400, size: 260 * k, lineHeight: 0.62, color: orn })] : [];
      var st2 = starRow(la.x, la.w, 'left', bgBase);
      if (lay === 'score') { st2 = starRow(la.x, la.w, 'left', bgBase, 40); }
      var who2 = person(la.x, la.w, 'left', ink, muted, bgBase);
      var rule = T.group === LUX ? [env.line({ id: 'rule', name: 'Rule', x: la.x, y: 0, w: 72 * k, width: Math.max(2, 2 * k), color: orn })] : lay === 'score' ? [env.line({ id: 'rule', name: 'Rule', x: la.x, y: 0, w: la.w, width: Math.max(2, 2 * k), color: C.mix(bgBase, ink, 0.2) })] : [];
      var gap2 = 36 * k;
      var groups = lay === 'score' ? [score, st2, rule, null, who2] : T.group === LUX ? [head, st2, null, rule, who2] : [head, mk, st2, null, rule, who2];
      var used2 = groups.reduce(function (a, g) { return a + (g ? hOf(g) + gap2 : 0); }, gap2);
      var rv2 = body({ x: la.x, y: 0, w: la.w, h: Math.max(80 * k, la.h - used2), align: 'left' });
      groups[groups.indexOf(null)] = [rv2];
      var blk2 = stackAll(groups, gap2);
      env.place(blk2, la, 'middle');
      L = L.concat(blk2);
    } else if (lay === 'split') {
      var side = env.square;
      var pr = side ? { x: 0, y: 0, w: Math.round(W * 0.46), h: H } : { x: 0, y: 0, w: W, h: Math.round(H * (env.tall ? 0.46 : 0.5)) };
      L.push(env.photo({ id: 'photo', name: 'Product photo', src: v.photo, x: pr.x, y: pr.y, w: pr.w, h: pr.h, label: 'Product photo' }));
      var pm = Math.round(72 * k);
      var sa = side ? { x: pr.w + pm, y: pm, w: W - pr.w - 2 * pm, h: H - 2 * pm } : { x: pm + 8 * k, y: pr.h + pm, w: W - 2 * pm - 16 * k, h: H - pr.h - pm - Math.max(bottom, pm) };
      var st3 = starRow(sa.x, sa.w, 'left', bgBase, T.st === 'fine' ? 28 : 34);
      var who3 = person(sa.x, sa.w, 'left', ink, muted, bgBase);
      var rv3 = body({ x: sa.x, y: 0, w: sa.w, h: Math.max(80 * k, sa.h - hOf(st3) - hOf(who3) - 90 * k), size: baseQ * (side ? 0.66 : 0.82), align: 'left' });
      var blk3 = stackAll([st3, [rv3], who3], 32 * k);
      env.place(blk3, sa, 'middle');
      L = L.concat(blk3);
    } else if (lay === 'overlay') {
      L.push(env.photo({ id: 'photo', name: 'Photo', src: v.photo, x: 0, y: 0, w: W, h: H, label: 'Add a photo', adjust: { saturation: -12 } }));
      L.push(env.rect({ id: 'scrim', name: 'Shade', x: 0, y: 0, w: W, h: H, fill: { type: 'linear', angle: 90, colors: ['rgba(14,11,8,0.42)', 'rgba(14,11,8,0.6)', 'rgba(14,11,8,0.76)'] } }));
      L = L.concat(frameLayers(C.rgba('#FFFFFF', 0.8), { inset: Math.round(48 * k), top: env.tall ? 150 : 0, bottom: env.tall ? 200 : 0 }));
      var oa = { x: M + 40 * k, y: Math.max(top, M), w: W - 2 * M - 80 * k, h: H - Math.max(top, M) - Math.max(bottom, M) };
      var st4 = starRow(oa.x, oa.w, 'center', '#000000');
      var who4 = person(oa.x, oa.w, 'center', '#FFFFFF', '#F1EBE0', '#000000', { noAv: true });
      var rv4 = body({ x: oa.x, y: 0, w: oa.w, h: Math.max(80 * k, oa.h - hOf(st4) - hOf(who4) - 120 * k), align: 'center', balance: true, color: '#FFFFFF' });
      var blk4 = stackAll([st4, [rv4], who4], 40 * k);
      env.place(blk4, oa, 'middle');
      L = L.concat(blk4);
    } else if (lay === 'gallery') {
      var ga = { x: M, y: Math.max(top, M), w: W - 2 * M, h: H - Math.max(top, M) - Math.max(bottom, M) };
      var pics = [];
      if (v.photo) {
        var pw5 = env.square ? Math.round(ga.w * 0.56) : ga.w, ph5 = Math.round(ga.h * (env.square ? 0.46 : 0.48) * (long ? 0.8 : 1));
        pics.push(env.rect({ id: 'mat', name: 'Mat', x: ga.x + (ga.w - pw5) / 2 - 26 * k, y: 0, w: pw5 + 52 * k, h: ph5 + 52 * k, fill: '#FFFFFF', shadow: { color: 'rgba(30,25,15,.16)', blur: 30 * k, x: 0, y: 10 * k } }));
        pics.push(env.photo({ id: 'photo', name: 'Product photo', src: v.photo, x: ga.x + (ga.w - pw5) / 2, y: 26 * k, w: pw5, h: ph5, label: 'Product photo' }));
      }
      var cx5 = env.square && v.photo ? ga.x + ga.w * 0.2 : ga.x, cw5 = env.square && v.photo ? ga.w * 0.6 : ga.w;
      var st5 = starRow(cx5, cw5, 'left', bgBase, 26);
      var who5 = person(cx5, cw5, 'left', ink, muted, bgBase, { noAv: true });
      var rl = [env.line({ id: 'rule', name: 'Rule', x: cx5, y: 0, w: cw5, width: Math.max(1.5, 1.4 * k), color: C.mix(bgBase, ink, 0.35) })];
      var rv5 = body({ x: cx5, y: 0, w: cw5, h: Math.max(80 * k, ga.h - hOf(pics) - hOf(st5) - hOf(who5) - 200 * k), size: baseQ * (v.photo ? 0.6 : 0.95), align: 'left' });
      var cap = stackAll([st5, [rv5], rl, who5], 20 * k);
      var all5 = stackAll([pics, cap], 60 * k);
      if (pics.length) pics[1].y = pics[0].y + 26 * k;
      env.place(all5, ga, 'middle');
      L = L.concat(all5);
    } else if (lay === 'card' || lay === 'bubble') {
      if (T.blobs) {
        L.push(env.ellipse({ id: 'blob', name: 'Blob', x: -W * 0.18, y: -H * 0.08, w: W * 0.62, h: W * 0.62, fill: C.mix(T.bg, T.acc, 0.55) }));
        L.push(env.ellipse({ id: 'blob-2', name: 'Blob', x: W * 0.62, y: H * 0.7, w: W * 0.6, h: W * 0.6, fill: C.mix(T.bg, '#7BD3C4', 0.7) }));
      }
      var cm = Math.round(76 * k);
      var cbox = { x: cm, y: Math.max(top, cm), w: W - 2 * cm, h: H - Math.max(top, cm) - Math.max(bottom, cm) };
      var pad = Math.round((lay === 'bubble' ? 56 : 72) * k);
      var cin = { x: cbox.x + pad, y: cbox.y + pad, w: cbox.w - 2 * pad, h: cbox.h - 2 * pad };
      var al = T.align || 'left';
      var cardC = lay === 'bubble' ? C.ensure(T.acc, '#FFFFFF', 4.5) : T.card;
      var inkC = C.readable(cardC, [lay === 'bubble' ? '#FFFFFF' : T.ink, '#16131C']), mutC = lay === 'bubble' ? inkC : C.ensure(T.muted, cardC, 4.5);
      var whoOut = lay === 'bubble' ? person(cbox.x + 20 * k, cbox.w - 20 * k, 'left', ink, muted, bgBase) : [];
      var st6 = starRow(cin.x, cin.w, al, cardC, 40);
      var who6 = lay === 'bubble' ? [] : person(cin.x, cin.w, al, inkC, mutC, cardC);
      var gap6 = 34 * k;
      var maxCard = cbox.h - (whoOut.length ? hOf(whoOut) + 40 * k : 0);
      var rv6 = body({ x: cin.x, y: 0, w: cin.w, h: Math.max(80 * k, maxCard - 2 * pad - hOf(st6) - hOf(who6) - gap6 * 3), size: baseQ * 0.9, align: al, color: inkC, balance: al === 'center' });
      var inner = stackAll([st6, [rv6], who6], gap6);
      var ih = hOf(inner);
      var chh = Math.min(maxCard, Math.max(ih + 2 * pad, lay === 'bubble' ? 0 : maxCard * 0.5));
      var card = lay === 'bubble'
        ? env.shape('speech-round', { id: 'card', name: 'Message bubble', x: cbox.x, y: 0, w: cbox.w, h: Math.round(chh / 0.8), params: { radius: 48 * k }, fill: cardC })
        : env.rect({ id: 'card', name: 'Card', x: cbox.x, y: 0, w: cbox.w, h: chh, radius: T.radius === 0 ? 0 : 44 * k, fill: cardC, stroke: T.border ? { width: 8 * k, color: '#0A0A0A' } : null, shadow: T.border ? { color: 'rgba(10,10,10,1)', blur: 0, x: 18 * k, y: 18 * k } : { color: 'rgba(20,24,40,.14)', blur: 60 * k, x: 0, y: 22 * k } });
      inner.forEach(function (l) { l.y += pad; });
      var grp = [card].concat(inner);
      if (lay === 'bubble') { var by = card.h + 24 * k; whoOut.forEach(function (l) { l.y += by; }); grp = grp.concat(whoOut); }
      env.place(grp, cbox, 'middle');
      L = L.concat(grp);
    } else if (lay === 'type') {
      var tm = Math.round(70 * k);
      var ta = { x: tm, y: Math.max(top, tm), w: W - 2 * tm, h: H - Math.max(top, tm) - Math.max(bottom, tm) };
      var st8 = starRow(ta.x, ta.w, 'left', bgBase, 56);
      if (st8.length) st8[0].svg = stars2(rating, C.ensure(orn, bgBase, 3), C.mix(bgBase, ink, 0.2), false);
      var who8 = person(ta.x, ta.w, 'left', ink, muted, bgBase);
      var rv8 = body({ x: ta.x, y: 0, w: ta.w, h: Math.max(80 * k, ta.h - hOf(st8) - hOf(who8) - 100 * k), size: (long ? 90 : mid ? 120 : 160) * k, lineHeight: 0.98 });
      var blk8 = stackAll([st8, [rv8], who8], 40 * k);
      env.place(blk8, ta, 'middle');
      L = L.concat(blk8);
    }
    page.layers = L;
    return { name: 'Review — ' + v.name, pages: [page] };
  }

  LE.makers.register({
    id: 'review',
    name: 'Review card',
    category: 'Business',
    summary: 'Turn a customer review into a post, with stars.',
    keywords: ['review', 'testimonial', 'luxury', 'hotel', 'feedback', 'customer', 'rating', 'stars', 'social proof', 'small business'],
    inputs: [
      { key: 'review', label: 'Review', type: 'longtext', required: true, max: 360, maxLines: 6, placeholder: 'Best coffee in the neighbourhood, and they remember my order.' },
      { key: 'name', label: 'Name', type: 'text', required: true, max: 40, placeholder: 'Priya S.' },
      { key: 'role', label: 'Role or company', type: 'text', max: 60, placeholder: 'Regular since 2021' },
      { key: 'rating', label: 'Stars', type: 'number', min: 0, max: 5, step: 0.5, default: 5 },
      { key: 'photo', label: 'Photo or logo', type: 'photo' },
      { key: 'accent', label: 'Brand colour', type: 'color' }
    ],
    styles: [
      { id: 'card', name: 'Card', hint: 'A white card on a soft tint' },
      { id: 'dark', name: 'Dark', hint: 'Centred serif words on near-black' },
      { id: 'chat', name: 'Chat bubble', hint: 'A speech bubble and the reviewer' },
      { id: 'product', name: 'Product', hint: 'Product photo above the words' },
      { id: 'statement', name: 'Statement', hint: 'Big words on the brand colour' }
    ].concat(SET.map(function (s) { var o = { id: s.id, name: s.name, hint: s.hint }; if (s.group) o.group = s.group; return o; })),
    sample: { values: { review: 'Best coffee in the neighbourhood, and they remember my order every single morning.', name: 'Priya Sharma', role: 'Regular since 2021', rating: 4.5, photo: 'stock:drinks-coffee' } },
    build: function (v, env) {
      if (BY[env.style]) return styled(v, env, BY[env.style]);
      return classic(v, env);
    }
  });

  /* ---------- The five original looks (unchanged) ---------- */
  function classic(v, env) {
      var W = env.W, H = env.H, C = env.color;
      var top = env.tall ? 230 : 96, bottom = env.tall ? 300 : 96, M = 96;
      var rating = v.rating == null ? null : v.rating;
      var long = v.review.length > 150;
      var L = [], page;
      var gold = '#F2B33D';

      function person(x, y, w, ink, muted, opts) {
        opts = opts || {};
        var out = [], av = opts.avatar || 0, tx = x;
        if (av) {
          if (v.photo) out.push(env.photo({ id: 'avatar', name: 'Photo', src: v.photo, x: x, y: y, w: av, h: av, mask: 'ellipse', label: 'Photo or logo' }));
          else {
            out.push(env.ellipse({ id: 'avatar-bg', name: 'Initials circle', x: x, y: y, w: av, h: av, fill: opts.circle }));
            out.push(env.text({ id: 'initials', name: 'Initials', text: initials(v.name), x: x, y: y, w: av, h: av, valign: 'middle', align: 'center', font: 'Inter', weight: 700, size: av * 0.36, color: C.readable(opts.circle, [opts.circleInk]) }));
          }
          tx = x + av + 28;
        }
        var nm = env.text({ id: 'name', name: 'Name', text: v.name, x: tx, y: y, w: x + w - tx, font: opts.font || 'Inter', weight: 700, size: opts.size || 34, min: 22, maxLines: 1, align: opts.align || 'left', color: ink });
        var parts = [nm];
        if (v.role) parts.push(env.text({ id: 'role', name: 'Role', text: v.role, x: tx, y: nm.y + nm.h + 4, w: x + w - tx, font: 'Inter', weight: 400, size: (opts.size || 34) * 0.8, min: 18, maxLines: 2, align: opts.align || 'left', color: muted }));
        if (av) env.place(parts, { x: tx, y: y, w: 1, h: av }, 'middle');
        return out.concat(parts);
      }
      function stars(x, y, h, on, off, align, w) {
        if (rating == null) return [];
        var sw = h * 5.6;
        var sx = align === 'center' ? x + (w - sw) / 2 : x;
        return [env.svg({ id: 'stars', name: 'Stars ' + rating + ' of 5', markup: starsSvg(rating, on, off), x: sx, y: y, w: sw, h: h })];
      }
      function stack(items, gaps) {
        for (var i = 1; i < items.length; i++) {
          var prev = items[i - 1], cur = [].concat(items[i]);
          var pb = Math.max.apply(null, [].concat(prev).map(function (l) { return l.y + l.h; }));
          var ct = Math.min.apply(null, cur.map(function (l) { return l.y; }));
          cur.forEach(function (l) { l.y += pb + gaps[i - 1] - ct; });
        }
        return [].concat.apply([], items);
      }

      if (env.style === 'card') {
        var bg = v.accent ? C.tint(v.accent, 0.82) : '#ECE8F7';
        page = env.page(bg);
        var cx = M - 24, cy = top, cw = W - 2 * (M - 24), ch = H - top - bottom;
        var card = env.rect({ id: 'card', name: 'Card', x: cx, y: cy, w: cw, h: ch, radius: 40, fill: '#FFFFFF', shadow: { color: 'rgba(30,20,60,.12)', blur: 50, x: 0, y: 18 } });
        var inner = { x: cx + 64, y: cy + 72, w: cw - 128, h: ch - 144 };
        var acc = C.ensure(v.accent || '#5B3FD9', '#FFFFFF', 4.5);
        var st = stars(inner.x, inner.y, 54, gold, '#E4E0EC');
        var rv = env.text({ id: 'review', name: 'Review', text: v.review, x: inner.x, y: 0, w: inner.w, h: inner.h - 250, font: 'DM Sans', weight: 400, size: long ? 54 : 74, min: 28, lineHeight: 1.28, color: '#1C1830' });
        var who = person(inner.x, 0, inner.w, '#1C1830', '#5E5967', { avatar: 112, circle: acc, circleInk: '#FFFFFF' });
        var all = stack(st.length ? [st, rv, who] : [rv, who], st.length ? [48, 56] : [56]);
        var bhh = env.place(all, inner, 'top');
        card.h = Math.max(Math.round(ch * 0.5), Math.round(bhh + 144));
        all.forEach(function (l) { l.y += (card.h - 144 - bhh) / 2; });
        env.place([card].concat(all), { x: 0, y: cy, w: W, h: ch }, 'middle');
        L.push(card);
        L = L.concat(all);
      } else if (env.style === 'dark') {
        var dk = '#141318';
        page = env.page(dk);
        var area = { x: M, y: top, w: W - 2 * M, h: H - top - bottom };
        var st2 = stars(area.x, 0, 84, v.accent ? C.ensure(v.accent, dk, 3) : gold, '#3A3742', 'center', area.w);
        var rv2 = env.text({ id: 'review', name: 'Review', text: '“' + v.review + '”', x: area.x, y: 0, w: area.w, h: area.h - 300, font: 'Fraunces', weight: 400, size: long ? 58 : 84, min: 30, lineHeight: 1.2, align: 'center', balance: true, color: '#F6F2EA' });
        var who2 = person(area.x, 0, area.w, '#F6F2EA', '#B9B4C4', { align: 'center', size: 34 });
        var all2 = stack(st2.length ? [st2, rv2, who2] : [rv2, who2], st2.length ? [64, 56] : [56]);
        env.place(all2, area, 'middle');
        L = L.concat(all2);
      } else if (env.style === 'chat') {
        var mint = v.accent ? C.tint(v.accent, 0.78) : '#DDF1E6';
        page = env.page(mint);
        var bw = W - 2 * (M - 24), bx = M - 24;
        var maxBubble = H - top - bottom - 200;
        var pad = 64;
        var st3 = stars(bx + pad, 0, 48, gold, '#E3E8E4');
        var rv3 = env.text({ id: 'review', name: 'Review', text: v.review, x: bx + pad, y: 0, w: bw - 2 * pad, h: maxBubble * 0.74 - 2 * pad - (st3.length ? 84 : 0), font: 'Nunito', weight: 700, size: long ? 52 : 70, min: 28, lineHeight: 1.26, color: '#16211B' });
        var content = stack(st3.length ? [st3, rv3] : [rv3], [36]);
        var contentH = env.place(content, { x: 0, y: 0, w: 1, h: 1 }, 'top');
        var bubbleBody = contentH + 2 * pad;
        var bh = Math.round(bubbleBody / 0.74);
        var bubble = env.shape('speech-round', { id: 'bubble', name: 'Speech bubble', x: bx, y: 0, w: bw, h: bh, params: { radius: 48 }, fill: '#FFFFFF', shadow: { color: 'rgba(20,40,30,.10)', blur: 40, x: 0, y: 14 } });
        content.forEach(function (l) { l.y += pad; });
        var who3 = person(bx + bw * 0.1, 0, bw * 0.9, '#16211B', '#3F5248', { avatar: 104, circle: C.ensure(v.accent || '#17A37A', '#FFFFFF', 4.5), circleInk: '#FFFFFF' });
        who3.forEach(function (l) { l.y += bh + 20; });
        var all3 = [bubble].concat(content, who3);
        env.place(all3, { x: 0, y: top, w: W, h: H - top - bottom }, 'middle');
        L = L.concat(all3);
      } else if (env.style === 'product') {
        page = env.page('#FFFFFF');
        var phH = Math.round(H * (env.tall ? 0.46 : env.square ? 0.44 : 0.48));
        L.push(env.photo({ id: 'photo', name: 'Product photo', src: v.photo, x: 0, y: 0, w: W, h: phH, label: 'Product photo' }));
        var pa = { x: M, y: phH + 64, w: W - 2 * M, h: H - phH - 64 - bottom + (env.tall ? 0 : 24) };
        var st4 = stars(pa.x, 0, 48, gold, '#E6E3EA');
        var rv4 = env.text({ id: 'review', name: 'Review', text: v.review, x: pa.x, y: 0, w: pa.w, h: pa.h - 180, font: 'Lora', italic: true, weight: 400, size: long ? 46 : 62, min: 26, lineHeight: 1.26, color: '#1B1722' });
        var who4 = person(pa.x, 0, pa.w, '#1B1722', '#5E5967', { size: 30 });
        var all4 = stack(st4.length ? [st4, rv4, who4] : [rv4, who4], st4.length ? [32, 36] : [36]);
        env.place(all4, pa, 'middle');
        L = L.concat(all4);
      } else {
        var brand = v.accent || '#E8553D';
        var ink = C.readable(brand, ['#FFFFFF', '#16131C']);
        page = env.page(brand);
        var sa = { x: M, y: top, w: W - 2 * M, h: H - top - bottom };
        var mark = env.text({ id: 'mark', name: 'Quote mark', text: '“', x: sa.x, y: 0, w: 200, font: 'Fraunces', weight: 700, size: 220, lineHeight: 0.8, color: ink, opacity: 0.9 });
        var rv5 = env.text({ id: 'review', name: 'Review', text: v.review, x: sa.x, y: 0, w: sa.w, h: sa.h - 330, font: 'Fraunces', weight: 700, size: long ? 60 : 88, min: 30, lineHeight: 1.14, tracking: -0.01, color: ink });
        var st5 = stars(sa.x, 0, 50, ink, C.mix(brand, ink, 0.35));
        var who5 = person(sa.x, 0, sa.w, ink, ink, { size: 32 });
        var all5 = stack(st5.length ? [[mark], rv5, st5, who5] : [[mark], rv5, who5], st5.length ? [10, 52, 24] : [10, 52]);
        env.place(all5, sa, 'middle');
        if (v.photo) {
          var lg = 150;
          L.push(env.photo({ id: 'photo', name: 'Logo or photo', src: v.photo, x: W - M - lg, y: top, w: lg, h: lg, mask: 'ellipse', label: 'Logo' }));
        }
        L = L.concat(all5);
      }
      page.layers = L;
      return { name: 'Review — ' + v.name, pages: [page] };
  }
})();
