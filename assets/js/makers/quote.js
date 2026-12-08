/* Quick maker: quote card (V8). Five original looks (editorial, bold, handwritten, minimal, photo) plus a styled
   set: ten luxury-house looks (group 'luxury') and the well-known social styles, each a theme over a few layouts. */
(function () {
  'use strict';
  var LE = window.LE;
  if (!LE || !LE.makers) return;

  function stripQuotes(s) { return String(s || '').replace(/^[\s"“”„«»'‘’]+|[\s"“”„«»'‘’]+$/g, ''); }
  function byline(v) { return v.author ? '— ' + v.author : ''; }
  function r1(n) { return Math.round(n * 10) / 10; }

  /* ---------- Ornaments, frames (plain SVG, no script) ---------- */
  function svgDoc(w, h, body) { return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + r1(w) + ' ' + r1(h) + '">' + body + '</svg>'; }
  function hl(x1, x2, y, c, s) { return '<path d="M' + r1(x1) + ' ' + r1(y) + 'H' + r1(x2) + '" stroke="' + c + '" stroke-width="' + r1(s) + '" fill="none"/>'; }
  function ornament(kind, w, h, c) {
    var m = h / 2, s = Math.max(1.5, h * 0.07), cx = w / 2, b = '';
    if (kind === 'diamond') {
      var d = h * 0.3;
      b = hl(0, cx - d * 2.4, m, c, s) + hl(cx + d * 2.4, w, m, c, s) + '<path d="M' + r1(cx) + ' ' + r1(m - d) + 'L' + r1(cx + d) + ' ' + r1(m) + 'L' + r1(cx) + ' ' + r1(m + d) + 'L' + r1(cx - d) + ' ' + r1(m) + 'Z" fill="' + c + '"/>';
    } else if (kind === 'star') {
      var R = h * 0.42, q = R * 0.22;
      b = hl(0, cx - R * 2, m, c, s) + hl(cx + R * 2, w, m, c, s) + '<path d="M' + r1(cx) + ' ' + r1(m - R) + 'Q' + r1(cx + q) + ' ' + r1(m - q) + ' ' + r1(cx + R) + ' ' + r1(m) + 'Q' + r1(cx + q) + ' ' + r1(m + q) + ' ' + r1(cx) + ' ' + r1(m + R) + 'Q' + r1(cx - q) + ' ' + r1(m + q) + ' ' + r1(cx - R) + ' ' + r1(m) + 'Q' + r1(cx - q) + ' ' + r1(m - q) + ' ' + r1(cx) + ' ' + r1(m - R) + 'Z" fill="' + c + '"/>';
    } else if (kind === 'dots') {
      var rr = h * 0.12;
      for (var i = -1; i <= 1; i++) b += '<circle cx="' + r1(cx + i * rr * 5) + '" cy="' + r1(m) + '" r="' + r1(rr) + '" fill="' + c + '"/>';
    } else if (kind === 'double') {
      b = hl(0, w, m - h * 0.14, c, s) + hl(w * 0.18, w * 0.82, m + h * 0.14, c, s);
    } else if (kind === 'circle') {
      var cr = h * 0.2;
      b = hl(0, cx - cr * 2.6, m, c, s) + hl(cx + cr * 2.6, w, m, c, s) + '<circle cx="' + r1(cx) + '" cy="' + r1(m) + '" r="' + r1(cr) + '" fill="none" stroke="' + c + '" stroke-width="' + r1(s) + '"/>';
    } else if (kind === 'bar') {
      b = '<rect x="' + r1(cx - w * 0.5) + '" y="' + r1(m - h * 0.18) + '" width="' + r1(w) + '" height="' + r1(h * 0.36) + '" fill="' + c + '"/>';
    } else {
      b = hl(0, w, m, c, s);
    }
    return svgDoc(w, h, b);
  }
  function cornersSvg(w, h, len, c, s) {
    var o = s / 2, d = 'M' + o + ' ' + len + 'V' + o + 'H' + len + 'M' + (w - len) + ' ' + o + 'H' + (w - o) + 'V' + len +
      'M' + (w - o) + ' ' + (h - len) + 'V' + (h - o) + 'H' + (w - len) + 'M' + len + ' ' + (h - o) + 'H' + o + 'V' + (h - len);
    return svgDoc(w, h, '<path d="' + d + '" stroke="' + c + '" stroke-width="' + r1(s) + '" fill="none"/>');
  }
  function archFrameSvg(w, h, c, s) {
    var o = s / 2, r = w / 2 - o;
    return svgDoc(w, h, '<path d="M' + o + ' ' + (h - o) + 'V' + r1(r + o) + 'A' + r1(r) + ' ' + r1(r) + ' 0 0 1 ' + r1(w - o) + ' ' + r1(r + o) + 'V' + (h - o) + 'Z" stroke="' + c + '" stroke-width="' + r1(s) + '" fill="none"/>');
  }
  function archPath(w, h) { var r = w / 2; return 'M0 ' + h + 'L0 ' + r1(r) + 'A' + r1(r) + ' ' + r1(r) + ' 0 0 1 ' + w + ' ' + r1(r) + 'L' + w + ' ' + h + 'Z'; }
  function sunSvg(w, h, cols) {
    var b = '', n = cols.length;
    for (var i = 0; i < n; i++) { var rr = w / 2 * (1 - i / n); b += '<path d="M' + r1(w / 2 - rr) + ' ' + h + 'A' + r1(rr) + ' ' + r1(rr) + ' 0 0 1 ' + r1(w / 2 + rr) + ' ' + h + 'Z" fill="' + cols[i] + '"/>'; }
    return svgDoc(w, h, b);
  }

  /* ---------- Styled set ----------
     lay: centre | left | split | overlay | card | swiss | type
     bg page colour (or grad: [c1, c2]), ink text, muted, acc ornament colour, qf/qw/qi/qu quote font, af/aw/au/at
     author font, sf/si source font, frame (double | single | corners | arch | inset), orn (ornament under the
     quote), mark (a big quotation glyph: top | hang | none), ph (how a photo sits: oval | arch | circle | rect | band | side). */
  var LUX = 'luxury';
  var SET = [
    { id: 'maison', name: 'Maison ivory', group: LUX, hint: 'Ivory, a double hairline frame, italic Garamond', lay: 'centre', bg: '#F5F0E6', ink: '#1E1A15', muted: '#6B5F4F', acc: '#A8875A', qf: 'Cormorant Garamond', qw: 500, qi: true, qs: 1.08, af: 'Jost', aw: 500, au: true, at: 0.32, sf: 'Cormorant Garamond', si: true, frame: 'double', orn: 'diamond', ph: 'oval', M: 150 },
    { id: 'noir', name: 'Noir and gold', group: LUX, hint: 'Black lacquer, gold hairlines, Bodoni', lay: 'centre', bg: '#0D0C0B', ink: '#F4EEE3', muted: '#BDB3A3', acc: '#C9A66B', qf: 'Bodoni Moda', qw: 400, qs: 0.92, lh: 1.24, af: 'Montserrat', aw: 500, au: true, at: 0.34, sf: 'Cormorant Garamond', si: true, frame: 'single', orn: 'star', ph: 'arch', M: 150 },
    { id: 'emerald', name: 'Emerald salon', group: LUX, hint: 'Deep green, gold corners, engraved capitals', lay: 'centre', bg: '#0E3A2D', ink: '#F3EEDF', muted: '#C9C1A8', acc: '#CDB27A', qf: 'Cormorant Garamond', qw: 500, qi: true, qs: 1.06, af: 'Cinzel', aw: 600, au: true, at: 0.2, sf: 'Cormorant Garamond', si: true, frame: 'corners', orn: 'circle', ph: 'circle', M: 150 },
    { id: 'bordeaux', name: 'Bordeaux atelier', group: LUX, hint: 'A photo beside a wine-red panel', lay: 'split', bg: '#4A1420', ink: '#F6EEE6', muted: '#D9C3BC', acc: '#D2AE78', qf: 'Playfair Display', qw: 400, qi: true, af: 'Jost', aw: 500, au: true, at: 0.3, sf: 'Playfair Display', si: true, orn: 'rule', align: 'left' },
    { id: 'private', name: 'Private bank', group: LUX, hint: 'Navy, a fine rule, Garamond set flush left', lay: 'left', bg: '#0F1C2E', ink: '#F1ECE2', muted: '#AEB6C4', acc: '#B89A62', qf: 'EB Garamond', qw: 400, qs: 0.98, af: 'Montserrat', aw: 500, au: true, at: 0.3, sf: 'EB Garamond', si: true, mark: 'hang', ph: 'band' },
    { id: 'champagne', name: 'Champagne', group: LUX, hint: 'Warm champagne gradient, a display serif', lay: 'centre', grad: ['#F6EBDA', '#E7D3B3'], bg: '#EEDFC6', ink: '#2E241A', muted: '#5E4E3C', acc: '#8F6E3E', qf: 'Prata', qw: 400, qs: 0.9, lh: 1.22, af: 'Jost', aw: 500, au: true, at: 0.36, sf: 'Cormorant Garamond', si: true, frame: 'inset', orn: 'dots', ph: 'oval', M: 140 },
    { id: 'atelier', name: 'Atelier photograph', group: LUX, hint: 'Full photograph, a white hairline frame', lay: 'overlay', bg: '#1A1714', ink: '#FFFFFF', muted: '#EDE6DA', acc: '#FFFFFF', qf: 'Cormorant Garamond', qw: 500, qi: true, qs: 1.04, af: 'Jost', aw: 500, au: true, at: 0.34, sf: 'Cormorant Garamond', si: true, frame: 'single', orn: 'rule', pos: 'centre' },
    { id: 'monogram', name: 'Monogram', group: LUX, hint: 'A large initial behind the words, Didone type', lay: 'centre', bg: '#F2EEE7', ink: '#1A1A1A', muted: '#5D584F', acc: '#9C8155', qf: 'Bodoni Moda', qw: 400, qs: 0.9, lh: 1.24, af: 'Cinzel', aw: 500, au: true, at: 0.22, sf: 'Bodoni Moda', si: false, orn: 'rule', monogram: true, ph: 'circle', M: 140 },
    { id: 'gallery', name: 'Gallery label', group: LUX, hint: 'A matted photograph and a museum caption', lay: 'gallery', bg: '#F4F2EE', ink: '#1B1B1B', muted: '#5C5A56', acc: '#1B1B1B', qf: 'Libre Caslon Text', qw: 400, qi: true, af: 'Inter', aw: 600, au: true, at: 0.2, sf: 'Libre Caslon Text', si: true, M: 110 },
    { id: 'riviera', name: 'Riviera arch', group: LUX, hint: 'Sea blue on sand inside a fine arch', lay: 'centre', bg: '#EFE6D6', ink: '#16324F', muted: '#3E5770', acc: '#16324F', qf: 'Libre Caslon Text', qw: 400, qi: true, qs: 0.92, af: 'Jost', aw: 500, au: true, at: 0.3, sf: 'Libre Caslon Text', si: true, frame: 'arch', orn: 'star', ph: 'arch', M: 150 },

    { id: 'swiss', name: 'Swiss grid', hint: 'Rules, a red square, grotesque type', lay: 'swiss', bg: '#FFFFFF', ink: '#111111', muted: '#4A4A4A', acc: '#E2231A', qf: 'Inter Tight', qw: 600, qs: 1, lh: 1.08, track: -0.02, af: 'Inter Tight', aw: 700, au: false, at: 0, sf: 'Inter Tight', si: false },
    { id: 'magazine', name: 'Magazine pull quote', hint: 'Big red quotation marks, Instrument Serif', lay: 'left', bg: '#FBFAF7', ink: '#141414', muted: '#545454', acc: '#D7261E', qf: 'Instrument Serif', qw: 400, qs: 1.14, lh: 1.08, af: 'Inter', aw: 700, au: true, at: 0.14, sf: 'Instrument Serif', si: true, mark: 'top', ph: 'band' },
    { id: 'poster', name: 'Type poster', hint: 'Huge condensed capitals', lay: 'type', bg: '#F1ECE2', ink: '#151515', muted: '#3A3A3A', acc: '#FF4F1F', qf: 'Anton', qw: 400, qu: true, lh: 1.02, af: 'Inter', aw: 700, au: true, at: 0.16, sf: 'Inter', si: false },
    { id: 'card', name: 'White card', hint: 'A rounded white card on colour', lay: 'card', bg: '#DCE6F7', ink: '#141826', muted: '#525A6E', acc: '#2F5BEA', card: '#FFFFFF', qf: 'Plus Jakarta Sans', qw: 600, qs: 0.9, lh: 1.25, af: 'Plus Jakarta Sans', aw: 700, au: false, at: 0, sf: 'Plus Jakarta Sans', si: false, mark: 'top', markFont: 'Plus Jakarta Sans', align: 'left', tintBg: true },
    { id: 'gradient', name: 'Vivid gradient', hint: 'A bright gradient, bold white words', lay: 'centre', grad: ['#7B2FF7', '#F1306C'], bg: '#9B2FC2', ink: '#FFFFFF', muted: '#FFFFFF', acc: '#FFFFFF', qf: 'Poppins', qw: 700, qs: 0.86, lh: 1.18, af: 'Poppins', aw: 400, au: false, at: 0.02, sf: 'Poppins', si: false, mark: 'top', markFont: 'Poppins', ph: 'circle', gradAccent: true },
    { id: 'split', name: 'Photo split', hint: 'Photo on one side, words on white', lay: 'split', bg: '#FFFFFF', ink: '#15151A', muted: '#55555F', acc: '#15151A', qf: 'Fraunces', qw: 600, af: 'Inter', aw: 700, au: true, at: 0.14, sf: 'Inter', si: false, orn: 'bar', align: 'left' },
    { id: 'serene', name: 'Serene', hint: 'Small words, a lot of white space', lay: 'centre', bg: '#FFFFFF', ink: '#2A2A2A', muted: '#6A6A6A', acc: '#2A2A2A', qf: 'Newsreader', qw: 400, qi: true, qs: 0.6, lh: 1.34, af: 'Inter', aw: 500, au: true, at: 0.24, sf: 'Newsreader', si: true, orn: 'rule', ph: 'circle', M: 190 },
    { id: 'retro', name: 'Seventies', hint: 'A striped sun and a soft fat serif', lay: 'retro', bg: '#F6E7CB', ink: '#3B1F12', muted: '#6B3A22', acc: '#E0612B', qf: 'Shrikhand', qw: 400, qs: 0.78, lh: 1.16, af: 'DM Sans', aw: 700, au: true, at: 0.16, sf: 'DM Sans', si: false },
    { id: 'midnight', name: 'Midnight glow', hint: 'Dark with a soft colour glow', lay: 'centre', bg: '#0B0D17', ink: '#F2F4FA', muted: '#AAB0C4', acc: '#7C8CFF', qf: 'Sora', qw: 600, qs: 0.86, lh: 1.2, track: -0.01, af: 'Sora', aw: 400, au: false, at: 0.02, sf: 'Sora', si: false, glow: true, orn: 'dots', ph: 'circle' },
    { id: 'botanical', name: 'Botanical', hint: 'Sage and cream, an arched photo', lay: 'centre', bg: '#E4E8DB', ink: '#203126', muted: '#4A5E4F', acc: '#5C7A5F', qf: 'Fraunces', qw: 400, qi: true, qs: 0.92, af: 'DM Sans', aw: 700, au: true, at: 0.18, sf: 'Fraunces', si: true, orn: 'circle', ph: 'arch', M: 120 },
    { id: 'newsprint', name: 'Newsprint', hint: 'Thick and thin rules, an old-style serif', lay: 'left', bg: '#F0ECE2', ink: '#161512', muted: '#4D4A42', acc: '#161512', qf: 'Libre Caslon Text', qw: 700, qs: 0.86, lh: 1.16, af: 'Libre Franklin', aw: 700, au: true, at: 0.14, sf: 'Libre Caslon Text', si: true, mark: 'none', news: true, ph: 'band' },
    { id: 'chalk', name: 'Chalkboard', hint: 'Handwriting on a green board', lay: 'centre', bg: '#22362D', ink: '#F4F1E8', muted: '#D8D4C8', acc: '#F2D16B', qf: 'Caveat', qw: 700, qs: 1.12, lh: 1.08, af: 'Caveat', aw: 400, au: false, at: 0, sf: 'Caveat', si: false, orn: 'dots', frame: 'chalk', ph: 'circle' },
    { id: 'brutal', name: 'Brutalist', hint: 'Thick black borders, a loud box', lay: 'card', bg: '#FFE14D', ink: '#0A0A0A', muted: '#0A0A0A', acc: '#0A0A0A', card: '#FFFFFF', border: true, qf: 'Archivo Black', qw: 400, qs: 0.78, lh: 1.08, af: 'Space Mono', aw: 700, au: true, at: 0.04, sf: 'Space Mono', si: false, mark: 'none', align: 'left', radius: 0 },
    { id: 'typewriter', name: 'Typewriter', hint: 'A typed note on paper', lay: 'left', bg: '#F7F3EA', ink: '#23211E', muted: '#5A554C', acc: '#B23A2B', qf: 'Courier Prime', qw: 400, qs: 0.74, lh: 1.4, af: 'Courier Prime', aw: 700, au: false, at: 0, sf: 'Courier Prime', si: true, mark: 'none', ph: 'band', typed: true },
    { id: 'playful', name: 'Playful', hint: 'Bright blobs and a rounded face', lay: 'card', bg: '#FFD8E4', ink: '#2B1838', muted: '#5B4868', acc: '#FF5C8A', card: '#FFFFFF', qf: 'Fredoka', qw: 600, qs: 0.92, lh: 1.18, af: 'Fredoka', aw: 500, au: false, at: 0, sf: 'Fredoka', si: false, mark: 'top', markFont: 'Fredoka', blobs: true, align: 'center', tintBg: true }
  ];
  var BY = {};
  SET.forEach(function (s) { BY[s.id] = s; });

  var CLASSIC = [
    { id: 'editorial', name: 'Editorial', hint: 'Cream paper, italic Playfair' },
    { id: 'bold', name: 'Bold', hint: 'Heavy words on one bright colour' },
    { id: 'handwritten', name: 'Handwritten', hint: 'Ruled paper, a taped snapshot' },
    { id: 'minimal', name: 'Minimal', hint: 'White, a dot, plain type' },
    { id: 'photo', name: 'Over a photo', hint: 'Full photo, words on a shade' }
  ];

  LE.makers.register({
    id: 'quote',
    name: 'Quote card',
    category: 'Social',
    summary: 'A quote, who said it, and an optional photo.',
    keywords: ['quote', 'saying', 'words', 'motivation', 'poem', 'lyrics', 'text post', 'luxury', 'elegant'],
    inputs: [
      { key: 'quote', label: 'Quote', type: 'longtext', required: true, max: 420, maxLines: 8, placeholder: 'The best way out is always through.' },
      { key: 'author', label: 'Who said it', type: 'text', max: 60, placeholder: 'Robert Frost' },
      { key: 'source', label: 'Source', type: 'text', max: 80, placeholder: 'A Servant to Servants' },
      { key: 'photo', label: 'Photo', type: 'photo' },
      { key: 'accent', label: 'Accent colour', type: 'color' }
    ],
    styles: CLASSIC.concat(SET.map(function (s) { var o = { id: s.id, name: s.name, hint: s.hint }; if (s.group) o.group = s.group; return o; })),
    sample: { values: { quote: 'Not all those who wander are lost.', author: 'J. R. R. Tolkien', source: 'The Fellowship of the Ring', photo: 'sample:travel-08' } },
    build: function (v, env) {
      if (BY[env.style]) return styled(v, env, BY[env.style]);
      return classic(v, env);
    }
  });

  /* ---------- The styled set ---------- */
  function styled(v, env, T0) {
    var W = env.W, H = env.H, C = env.color, k = env.k;
    var T = Object.assign({}, T0);
    var q = stripQuotes(v.quote);
    var long = q.length > 160, mid = q.length > 90;
    var top = env.tall ? 230 : 0, bottom = env.tall ? 300 : 0;
    var M = Math.round((T.M || 100) * k);
    var L = [];
    /* The person's colour: ornaments and marks; on colour-led looks, the page itself. */
    if (v.accent) {
      if (T.gradAccent) { T.grad = [C.shade(v.accent, 0.25), C.tint(v.accent, 0.1)]; T.bg = v.accent; }
      else if (T.tintBg) { T.bg = C.tint(v.accent, 0.78); T.acc = v.accent; }
      else T.acc = v.accent;
    }
    var bgBase = T.bg;
    if (T.gradAccent || T.grad) bgBase = T.grad ? C.mix(T.grad[0], T.grad[1], 0.5) : T.bg;
    var page = env.page(T.grad ? { type: 'gradient', kind: 'linear', angle: 135, colors: T.grad.slice() } : T.bg);
    var ink = C.readable(bgBase, [T.ink, '#16131C', '#FFFFFF']);
    var muted = C.ensure(T.muted, bgBase, 4.5);
    var orn = T.acc;
    var accText = C.ensure(T.acc, bgBase, 4.5);
    var baseQ = (long ? 58 : mid ? 76 : 100) * (T.qs || 1) * k;
    if (env.tall && !long) baseQ *= 1.08;

    function credits(x, w, align, inkC, mutedC) {
      var out = [];
      if (v.author) out.push(env.text({ id: 'author', name: 'Author', text: T.au ? v.author : byline(v), x: x, y: 0, w: w, font: T.af, weight: T.aw, size: (T.au ? 24 : 32) * k, min: 16 * k, maxLines: 2, tracking: T.at || 0, uppercase: !!T.au, align: align, color: inkC, balance: true }));
      if (v.source) out.push(env.text({ id: 'source', name: 'Source', text: v.source, x: x, y: 0, w: w, font: T.sf, italic: !!T.si, weight: 400, size: (T.si ? 30 : 24) * k, min: 16 * k, maxLines: 2, align: align, color: mutedC, balance: true }));
      var y = 0;
      out.forEach(function (l) { l.y = y; y += l.h + 12 * k; });
      return out;
    }
    function hOf(ls) { if (!ls.length) return 0; var t = Infinity, b = -Infinity; ls.forEach(function (l) { t = Math.min(t, l.y); b = Math.max(b, l.y + l.h); }); return b - t; }
    function moveTo(ls, y) { if (!ls.length) return y; var t = Math.min.apply(null, ls.map(function (l) { return l.y; })); ls.forEach(function (l) { l.y += y - t; }); return y + hOf(ls); }
    function stackAll(groups, gap) { var y = 0, out = []; groups.forEach(function (g) { if (!g || !g.length) return; y = moveTo(g, y) + gap; out = out.concat(g); }); return out; }
    function quoteText(spec) {
      return env.text(Object.assign({ id: 'quote', name: 'Quote', text: q, font: T.qf, weight: T.qw, italic: !!T.qi, uppercase: !!T.qu, size: baseQ, min: 24 * k, lineHeight: T.lh || 1.2, tracking: T.track || 0, color: ink }, spec));
    }
    function ornLayer(x, w, color, kind) {
      var oh = 22 * k;
      return env.svg({ id: 'ornament', name: 'Ornament', markup: ornament(kind || T.orn, w, oh, color), x: x, y: 0, w: w, h: oh });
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
      } else if (f === 'chalk') {
        out.push(env.rect({ id: 'frame', name: 'Board edge', x: 0, y: 0, w: W, h: H, fill: { type: 'none' }, stroke: { width: 36 * k, color: '#7A5534' } }));
      }
      return out;
    }
    function photoBlock(kind, w) {
      if (!v.photo || !kind) return [];
      var pw = Math.round(w), ph = kind === 'circle' ? pw : Math.round(pw * 1.22);
      var spec = { id: 'photo', name: 'Photo', src: v.photo, x: 0, y: 0, w: pw, h: ph, label: 'Add a photo' };
      if (kind === 'oval' || kind === 'circle') spec.mask = 'ellipse';
      else if (kind === 'arch') spec.maskPath = archPath(pw, ph);
      return [env.photo(spec)];
    }

    var lay = T.lay;
    if (lay === 'centre') {
      if (T.glow) {
        var g1 = W * 1.1;
        L.push(env.ellipse({ id: 'glow', name: 'Glow', x: -W * 0.35, y: -H * 0.25, w: g1, h: g1, fill: { type: 'radial', colors: [C.rgba(T.acc, 0.5), C.rgba(T.acc, 0.12), C.rgba(T.acc, 0)] } }));
        L.push(env.ellipse({ id: 'glow-2', name: 'Glow', x: W * 0.35, y: H * 0.45, w: g1, h: g1, fill: { type: 'radial', colors: [C.rgba('#E25CFF', 0.32), C.rgba('#E25CFF', 0.08), C.rgba('#E25CFF', 0)] } }));
      }
      L = L.concat(frameLayers(T.frame === 'inset' ? C.rgba(orn, 0.7) : orn, { top: env.tall ? 150 : 0, bottom: env.tall ? 200 : 0 }));
      var area = { x: M, y: Math.max(top, M), w: W - 2 * M, h: H - Math.max(top, M) - Math.max(bottom, M) };
      if (T.frame === 'arch') {
        var aw = Math.min(W - 2 * 90 * k, (H - top - bottom) * 0.72), ah = Math.min(H - top - bottom - 40 * k, aw * 1.5);
        var ax = (W - aw) / 2, ay = top + (H - top - bottom - ah) / 2 + (env.tall ? 0 : 0);
        if (!env.tall) { ay = 56 * k; ah = H - 112 * k; aw = Math.min(W - 180 * k, ah * 0.74); ax = (W - aw) / 2; }
        L.push(env.svg({ id: 'frame', name: 'Arch frame', markup: archFrameSvg(aw, ah, orn, Math.max(2, 2.2 * k)), x: ax, y: ay, w: aw, h: ah }));
        area = { x: ax + aw * 0.13, y: ay + aw * 0.36, w: aw * 0.74, h: ah - aw * 0.36 - 60 * k };
      }
      if (T.monogram && v.author) {
        var ini = v.author.replace(/[^A-Za-zÀ-ɏ ]/g, ' ').trim().split(/\s+/).pop().charAt(0).toUpperCase() || 'Q';
        var mg = env.text({ id: 'monogram', name: 'Monogram', text: ini, x: 0, y: 0, w: W, font: 'Bodoni Moda', weight: 400, size: Math.min(W, H) * 0.8, min: 100, maxLines: 1, lineHeight: 1, align: 'center', color: C.mix(bgBase, orn, 0.12), fill: { type: 'linear', angle: 90, colors: [C.mix(bgBase, orn, 0.16), C.mix(bgBase, orn, 0.04)] } });
        mg.y = (H - mg.h) / 2;
        L.push(mg);
      }
      var ph = photoBlock(v.photo ? T.ph : null, Math.min(area.w, (env.square ? 0.24 : env.tall ? 0.42 : 0.3) * W * (long ? 0.8 : 1)));
      var mark = T.mark === 'top' ? [env.text({ id: 'mark', name: 'Quote mark', text: '“', x: area.x, y: 0, w: area.w, font: T.markFont || T.qf, weight: 700, size: 170 * k, lineHeight: 0.62, align: 'center', color: orn })] : [];
      var cr = credits(area.x, area.w, 'center', T.au ? ink : ink, muted);
      var on = T.orn ? [ornLayer(area.x + (area.w - 200 * k) / 2, 200 * k, orn)] : [];
      var gap = 40 * k;
      var used = hOf(ph) + hOf(mark) + hOf(on) + hOf(cr) + gap * ([ph, mark, on, cr].filter(function (a) { return a.length; }).length);
      var qt = quoteText({ x: area.x, y: 0, w: area.w, h: Math.max(80 * k, area.h - used), align: 'center', balance: true });
      var blk = stackAll([ph, mark, [qt], on, cr], gap);
      if (ph.length) ph[0].x = W / 2 - ph[0].w / 2;
      env.place(blk, area, 'middle');
      L = L.concat(blk);
    } else if (lay === 'left') {
      var la = { x: M, y: Math.max(top, M), w: W - 2 * M, h: H - Math.max(top, M) - Math.max(bottom, M) };
      var head = [];
      if (T.news) {
        head.push(env.rect({ id: 'rule-thick', name: 'Thick rule', x: la.x, y: 0, w: la.w, h: 10 * k, fill: ink }));
        var thin = env.rect({ id: 'rule-thin', name: 'Thin rule', x: la.x, y: 18 * k, w: la.w, h: Math.max(2, 2 * k), fill: ink });
        head.push(thin);
      } else if (T.typed) {
        head.push(env.text({ id: 'date', name: 'Note line', text: v.source || ' ', x: la.x, y: 0, w: la.w, font: T.af, weight: 400, size: 26 * k, min: 16 * k, maxLines: 2, color: muted }));
      } else if (T.mark !== 'top') {
        head.push(env.line({ id: 'rule', name: 'Rule', x: la.x, y: 0, w: 88 * k, width: Math.max(2, 2 * k), color: orn }));
      }
      if (v.photo && T.ph === 'band') {
        var bh = Math.round(la.h * (env.tall ? 0.36 : env.square ? 0.32 : 0.36) * (long ? 0.75 : 1));
        var band = env.photo({ id: 'photo', name: 'Photo', src: v.photo, x: la.x, y: 0, w: la.w, h: bh, label: 'Add a photo' });
        head.push(band);
        band.y = hOf(head.slice(0, -1)) + (head.length > 1 ? 30 * k : 0);
      }
      var mk = [];
      if (T.mark === 'top' || T.mark === 'hang') mk.push(env.text({ id: 'mark', name: 'Quote mark', text: '“', x: la.x - (T.mark === 'hang' ? 6 * k : 0), y: 0, w: 220 * k, font: T.mark === 'hang' ? T.qf : T.qf, weight: 400, size: (T.mark === 'top' ? 260 : 190) * k, lineHeight: 0.62, color: orn }));
      var cr2 = credits(la.x, la.w, 'left', ink, muted);
      var rule2 = T.typed ? [] : [env.line({ id: 'rule-end', name: 'Rule', x: la.x, y: 0, w: T.news ? la.w : 64 * k, width: Math.max(2, (T.news ? 2 : 2) * k), color: T.news ? ink : orn })];
      var gap2 = 36 * k;
      var used2 = hOf(head) + hOf(mk) + hOf(cr2) + hOf(rule2) + gap2 * 4;
      var qt2 = quoteText({ x: la.x, y: 0, w: la.w, h: Math.max(80 * k, la.h - used2), align: 'left' });
      var blk2 = stackAll([head, mk, [qt2], rule2, cr2], gap2);
      env.place(blk2, la, env.tall || !v.photo ? 'middle' : 'top');
      L = L.concat(blk2);
    } else if (lay === 'split' || lay === 'overlay' || lay === 'gallery') {
      if (lay === 'split') {
        var side = env.square;
        var pr = side ? { x: 0, y: 0, w: Math.round(W * 0.46), h: H } : { x: 0, y: 0, w: W, h: Math.round(H * (env.tall ? 0.46 : 0.5)) };
        L.push(env.photo({ id: 'photo', name: 'Photo', src: v.photo, x: pr.x, y: pr.y, w: pr.w, h: pr.h, label: 'Add a photo' }));
        var pm = Math.round(72 * k);
        var sa = side ? { x: pr.w + pm, y: pm, w: W - pr.w - 2 * pm, h: H - 2 * pm } : { x: pm + 8 * k, y: pr.h + pm, w: W - 2 * pm - 16 * k, h: H - pr.h - pm - Math.max(bottom, pm) };
        var al = T.align || 'left';
        var cr3 = credits(sa.x, sa.w, al, ink, muted);
        var on3 = T.orn ? [T.orn === 'bar' ? env.rect({ id: 'bar', name: 'Bar', x: sa.x, y: 0, w: 56 * k, h: 8 * k, fill: orn }) : env.line({ id: 'rule', name: 'Rule', x: sa.x, y: 0, w: 72 * k, width: Math.max(2, 2 * k), color: orn })] : [];
        var qs3 = baseQ * (side ? 0.62 : 0.8);
        var qt3 = quoteText({ x: sa.x, y: 0, w: sa.w, h: Math.max(80 * k, sa.h - hOf(cr3) - hOf(on3) - 100 * k), size: qs3, align: al });
        var blk3 = stackAll([on3, [qt3], cr3], 34 * k);
        env.place(blk3, sa, 'middle');
        L = L.concat(blk3);
      } else if (lay === 'overlay') {
        L.push(env.photo({ id: 'photo', name: 'Photo', src: v.photo, x: 0, y: 0, w: W, h: H, label: 'Add a photo', adjust: { contrast: -4, saturation: -12 } }));
        L.push(env.rect({ id: 'scrim', name: 'Shade', x: 0, y: 0, w: W, h: H, fill: { type: 'linear', angle: 90, colors: ['rgba(14,11,8,0.42)', 'rgba(14,11,8,0.58)', 'rgba(14,11,8,0.72)'] } }));
        L = L.concat(frameLayers(C.rgba('#FFFFFF', 0.8), { inset: Math.round(48 * k), top: env.tall ? 150 : 0, bottom: env.tall ? 200 : 0 }));
        var oa = { x: M + 40 * k, y: Math.max(top, M), w: W - 2 * M - 80 * k, h: H - Math.max(top, M) - Math.max(bottom, M) };
        var cr4 = credits(oa.x, oa.w, 'center', '#FFFFFF', '#F1EBE0');
        var on4 = [ornLayer(oa.x + (oa.w - 160 * k) / 2, 160 * k, C.rgba('#FFFFFF', 0.85))];
        var qt4 = quoteText({ x: oa.x, y: 0, w: oa.w, h: Math.max(80 * k, oa.h - hOf(cr4) - 120 * k), align: 'center', balance: true, color: '#FFFFFF' });
        var blk4 = stackAll([[qt4], on4, cr4], 38 * k);
        env.place(blk4, oa, 'middle');
        L = L.concat(blk4);
      } else {
        /* Gallery: a matted print and a caption set like a museum label. */
        var ga = { x: M, y: Math.max(top, M), w: W - 2 * M, h: H - Math.max(top, M) - Math.max(bottom, M) };
        var blk5 = [];
        if (v.photo) {
          var pw5 = ga.w, ph5 = Math.round(ga.h * (env.tall ? 0.5 : 0.52) * (long ? 0.8 : 1));
          if (env.square) { pw5 = Math.round(ga.w * 0.62); ph5 = Math.round(ga.h * 0.5 * (long ? 0.8 : 1)); }
          blk5.push(env.rect({ id: 'mat', name: 'Mat', x: ga.x + (ga.w - pw5) / 2 - 26 * k, y: 0, w: pw5 + 52 * k, h: ph5 + 52 * k, fill: '#FFFFFF', shadow: { color: 'rgba(30,25,15,.16)', blur: 30 * k, x: 0, y: 10 * k } }));
          var pic = env.photo({ id: 'photo', name: 'Photo', src: v.photo, x: ga.x + (ga.w - pw5) / 2, y: 26 * k, w: pw5, h: ph5, label: 'Add a photo' });
          blk5.push(pic);
        }
        var capX = env.square && v.photo ? ga.x + ga.w * 0.19 : ga.x, capW = env.square && v.photo ? ga.w * 0.62 : ga.w;
        var cap = [];
        if (v.author) cap.push(env.text({ id: 'author', name: 'Author', text: v.author, x: capX, y: 0, w: capW, font: T.af, weight: 700, size: 24 * k, min: 15 * k, maxLines: 2, uppercase: true, tracking: 0.16, color: ink }));
        if (v.source) cap.push(env.text({ id: 'source', name: 'Source', text: v.source, x: capX, y: 0, w: capW, font: T.sf, italic: true, weight: 400, size: 26 * k, min: 15 * k, maxLines: 2, color: muted }));
        var used5 = hOf(blk5) + hOf(cap) + 140 * k;
        var qt5 = quoteText({ x: capX, y: 0, w: capW, h: Math.max(80 * k, ga.h - used5), size: baseQ * (v.photo ? 0.56 : 0.9), align: 'left' });
        var rl = env.line({ id: 'rule', name: 'Rule', x: capX, y: 0, w: capW, width: Math.max(1.5, 1.4 * k), color: C.mix(bgBase, ink, 0.35) });
        var capBlk = stackAll([[qt5], [rl]].concat(cap.map(function (c) { return [c]; })), 18 * k);
        var all5 = stackAll([blk5, capBlk], 64 * k);
        if (blk5.length) { blk5[1].y = blk5[0].y + 26 * k; }
        env.place(all5, ga, 'middle');
        L = L.concat(all5);
      }
    } else if (lay === 'card') {
      if (T.blobs) {
        L.push(env.ellipse({ id: 'blob', name: 'Blob', x: -W * 0.18, y: -H * 0.08, w: W * 0.62, h: W * 0.62, fill: C.mix(T.bg, T.acc, 0.55) }));
        L.push(env.ellipse({ id: 'blob-2', name: 'Blob', x: W * 0.62, y: H * 0.7, w: W * 0.6, h: W * 0.6, fill: C.mix(T.bg, '#FFC23D', 0.7) }));
        L.push(env.star({ id: 'sparkle', name: 'Sparkle', x: W * 0.8, y: H * 0.08 + top * 0.5, w: 90 * k, h: 90 * k, params: { points: 4, innerRatio: 0.32 }, fill: T.acc }));
      }
      var cm = Math.round(76 * k);
      var cbox = { x: cm, y: Math.max(top, cm), w: W - 2 * cm, h: H - Math.max(top, cm) - Math.max(bottom, cm) };
      var pad = Math.round(72 * k);
      var cin = { x: cbox.x + pad, y: cbox.y + pad, w: cbox.w - 2 * pad, h: cbox.h - 2 * pad };
      var al6 = T.align || 'left';
      var cardC = T.card;
      var inkC = C.readable(cardC, [T.ink]), mutC = C.ensure(T.muted, cardC, 4.5);
      var av = [];
      if (v.photo) av.push(env.photo({ id: 'photo', name: 'Photo', src: v.photo, x: al6 === 'center' ? cin.x + cin.w / 2 - 70 * k : cin.x, y: 0, w: 140 * k, h: 140 * k, mask: 'ellipse', label: 'Add a photo' }));
      var mk6 = T.mark === 'top' ? [env.text({ id: 'mark', name: 'Quote mark', text: '“', x: cin.x, y: 0, w: cin.w, font: T.markFont || T.qf, weight: 700, size: 150 * k, lineHeight: 0.6, align: al6, color: C.ensure(T.acc, cardC, 3) })] : [];
      if (T.border) mk6 = [env.rect({ id: 'tag', name: 'Tag', x: cin.x, y: 0, w: 64 * k, h: 64 * k, fill: T.bg, stroke: { width: 6 * k, color: '#0A0A0A' } })];
      var cr6 = credits(cin.x, cin.w, al6, inkC, mutC);
      var gap6 = 36 * k;
      var qt6 = quoteText({ x: cin.x, y: 0, w: cin.w, h: Math.max(80 * k, cin.h - hOf(av) - hOf(mk6) - hOf(cr6) - gap6 * 3), size: baseQ * 0.86, align: al6, color: inkC, balance: al6 === 'center' });
      var inner = stackAll([av, mk6, [qt6], cr6], gap6);
      var ih = hOf(inner);
      var chh = Math.min(cbox.h, Math.max(ih + 2 * pad, cbox.h * 0.52));
      var cy = cbox.y + (cbox.h - chh) / 2;
      var card = env.rect({ id: 'card', name: 'Card', x: cbox.x, y: cy, w: cbox.w, h: chh, radius: T.radius === 0 ? 0 : 44 * k, fill: cardC, stroke: T.border ? { width: 8 * k, color: '#0A0A0A' } : null, shadow: T.border ? { color: 'rgba(10,10,10,1)', blur: 0, x: 18 * k, y: 18 * k } : { color: 'rgba(20,24,40,.14)', blur: 60 * k, x: 0, y: 22 * k } });
      L.push(card);
      env.place(inner, { x: cin.x, y: cy + pad, w: cin.w, h: chh - 2 * pad }, 'middle');
      L = L.concat(inner);
    } else if (lay === 'swiss') {
      var sm = Math.round(72 * k);
      var sa7 = { x: sm, y: Math.max(top, sm), w: W - 2 * sm, h: H - Math.max(top, sm) - Math.max(bottom, sm) };
      var colW = Math.round(sa7.w * 0.28);
      L.push(env.rect({ id: 'rule-top', name: 'Rule', x: sa7.x, y: sa7.y, w: sa7.w, h: 6 * k, fill: ink }));
      L.push(env.rect({ id: 'square', name: 'Red square', x: sa7.x, y: sa7.y + 40 * k, w: 64 * k, h: 64 * k, fill: orn }));
      var lab = [];
      if (v.author) lab.push(env.text({ id: 'author', name: 'Author', text: v.author, x: sa7.x + colW, y: sa7.y + 40 * k, w: sa7.w - colW, font: T.af, weight: 700, size: 30 * k, min: 18 * k, maxLines: 2, color: ink }));
      if (v.source) { var s7 = env.text({ id: 'source', name: 'Source', text: v.source, x: sa7.x + colW, y: 0, w: sa7.w - colW, font: T.sf, weight: 400, size: 26 * k, min: 16 * k, maxLines: 2, color: muted }); s7.y = lab.length ? lab[0].y + lab[0].h + 6 * k : sa7.y + 40 * k; lab.push(s7); }
      L = L.concat(lab);
      var labB = Math.max(sa7.y + 104 * k, lab.length ? Math.max.apply(null, lab.map(function (l) { return l.y + l.h; })) : 0);
      var qy = labB + 60 * k, qbot = sa7.y + sa7.h - 30 * k;
      if (v.photo) {
        var ps = Math.round(env.square ? sa7.w * 0.26 : sa7.w * 0.4);
        L.push(env.photo({ id: 'photo', name: 'Photo', src: v.photo, x: sa7.x + sa7.w - ps, y: sa7.y + sa7.h - ps, w: ps, h: ps, label: 'Add a photo', filter: 'mono' }));
        qbot -= env.square ? 0 : ps + 30 * k;
      }
      L.push(env.rect({ id: 'rule-bottom', name: 'Rule', x: sa7.x, y: sa7.y + sa7.h - 2 * k, w: v.photo && env.square ? sa7.w - Math.round(sa7.w * 0.26) - 30 * k : sa7.w, h: 2 * k, fill: ink }));
      var qw7 = v.photo && env.square ? sa7.w - Math.round(sa7.w * 0.26) - 40 * k : sa7.w;
      var qt7 = quoteText({ x: sa7.x, y: qy, w: qw7, h: qbot - qy, align: 'left', valign: 'bottom' });
      L.push(qt7);
    } else if (lay === 'type') {
      var tm = Math.round(70 * k);
      var ta = { x: tm, y: Math.max(top, tm), w: W - 2 * tm, h: H - Math.max(top, tm) - Math.max(bottom, tm) };
      var ph8 = 0;
      if (v.photo) {
        ph8 = Math.round(H * (env.tall ? 0.28 : 0.3));
        L.push(env.photo({ id: 'photo', name: 'Photo', src: v.photo, x: 0, y: H - ph8, w: W, h: ph8, label: 'Add a photo', filter: 'mono' }));
        ta.h = H - ph8 - ta.y - 50 * k;
      }
      var cr8 = credits(ta.x, ta.w, 'left', ink, muted);
      var bar8 = env.rect({ id: 'bar', name: 'Accent bar', x: ta.x, y: 0, w: ta.w, h: 18 * k, fill: orn });
      var qt8 = quoteText({ x: ta.x, y: 0, w: ta.w, h: Math.max(80 * k, ta.h - hOf(cr8) - 18 * k - 80 * k), size: (long ? 96 : mid ? 130 : 170) * k, lineHeight: 0.98 });
      var blk8 = stackAll([[qt8], [bar8], cr8], 34 * k);
      env.place(blk8, ta, 'top');
      L = L.concat(blk8);
    } else if (lay === 'retro') {
      var sw9 = Math.round(W * 0.9), sh9 = Math.round(sw9 / 2);
      var sunCols = [C.mix(T.bg, T.acc, 0.25), C.mix(T.bg, T.acc, 0.5), C.mix(T.bg, T.acc, 0.75), T.acc, C.shade(T.acc, 0.25)];
      L.push(env.svg({ id: 'sun', name: 'Striped sun', markup: sunSvg(sw9, sh9, sunCols), x: (W - sw9) / 2, y: H - sh9 - (env.tall ? 220 : 0), w: sw9, h: sh9 }));
      if (env.tall) L.push(env.rect({ id: 'ground', name: 'Ground', x: 0, y: H - 220, w: W, h: 220, fill: C.shade(T.acc, 0.25) }));
      var ra = { x: M, y: Math.max(top, 90 * k), w: W - 2 * M, h: H - sh9 - (env.tall ? 220 : 0) - Math.max(top, 90 * k) - 30 * k };
      var cr9 = credits(ra.x, ra.w, 'center', ink, muted);
      var hasPh = !!v.photo;
      var ph9 = hasPh ? [env.photo({ id: 'photo', name: 'Photo', src: v.photo, x: W / 2 - 80 * k, y: 0, w: 160 * k, h: 160 * k, mask: 'ellipse', border: { width: 8 * k, color: T.acc }, label: 'Add a photo' })] : [];
      var qt9 = quoteText({ x: ra.x, y: 0, w: ra.w, h: Math.max(80 * k, ra.h - hOf(cr9) - hOf(ph9) - 70 * k), align: 'center', balance: true, color: C.readable(T.bg, [T.ink]) });
      var blk9 = stackAll([ph9, [qt9], cr9], 32 * k);
      env.place(blk9, ra, 'middle');
      L = L.concat(blk9);
    }
    page.layers = L;
    return { name: 'Quote — ' + (v.author || q.slice(0, 40)), pages: [page] };
  }

  /* ---------- The five original looks (unchanged) ---------- */
  function classic(v, env) {
      var W = env.W, H = env.H, C = env.color;
      var q = stripQuotes(v.quote);
      var long = q.length > 160;
      /* Safe area: stories keep clear of the top and bottom UI. */
      var top = env.tall ? 230 : 96, bottom = env.tall ? 300 : 96, M = env.tall ? 96 : 96;
      var area = { x: M, y: top, w: W - 2 * M, h: H - top - bottom };
      var page, L = [];
      var style = env.style;

      function credits(x, w, align, ink, muted, opts) {
        opts = opts || {};
        var out = [];
        if (v.author) out.push(env.text({ id: 'author', name: 'Author', text: opts.dash === false ? v.author : byline(v), x: x, y: 0, w: w, font: opts.font || 'Inter', weight: opts.weight || 700, size: opts.size || 28, min: 18, maxLines: 2, tracking: opts.tracking == null ? 0.12 : opts.tracking, uppercase: opts.upper !== false, align: align, color: ink }));
        if (v.source) out.push(env.text({ id: 'source', name: 'Source', text: v.source, x: x, y: 0, w: w, font: opts.sourceFont || 'Playfair Display', italic: opts.sourceItalic !== false, weight: 400, size: opts.sourceSize || 28, min: 18, maxLines: 2, align: align, color: muted }));
        var y = 0;
        out.forEach(function (l, i) { l.y = y; y += l.h + (i === 0 ? 10 : 0); });
        return out;
      }
      function stackBelow(first, rest, gap) {
        var y = first.y + first.h + gap;
        rest.forEach(function (l) { var dy = y - l.y; l.y += dy; y = l.y + l.h; });
      }

      if (style === 'editorial') {
        var paper = '#F3EEE4', ink = '#1F1A17', accent = v.accent || '#A4441F';
        var accentText = C.ensure(accent, paper, 3);
        page = env.page(paper);
        var textArea = area;
        if (v.photo) {
          var ph = Math.round((H - top - bottom) * (env.tall ? 0.42 : env.square ? 0.34 : 0.4) * (long ? 0.8 : 1));
          L.push(env.photo({ id: 'photo', name: 'Photo', src: v.photo, x: M, y: top, w: W - 2 * M, h: ph, label: 'Add a photo' }));
          textArea = { x: M, y: top + ph + 56, w: W - 2 * M, h: H - bottom - (top + ph + 56) };
        }
        var mark = env.text({ id: 'mark', name: 'Quote mark', text: '“', x: textArea.x - 8, y: textArea.y, w: 220, font: 'Playfair Display', weight: 700, size: v.photo ? 150 : 230, lineHeight: 0.9, color: accentText });
        var body = env.text({ id: 'quote', name: 'Quote', text: q, x: textArea.x, y: 0, w: textArea.w, h: textArea.h - mark.h * 0.45 - 150, font: 'Playfair Display', italic: true, weight: 400, size: v.photo ? (long ? 60 : 96) : (long ? 68 : 120), min: 30, lineHeight: 1.2, balance: !long, color: ink });
        var rule = env.line({ id: 'rule', name: 'Rule', x: textArea.x, y: 0, w: 96, width: 3, color: accentText });
        var cr = credits(textArea.x, textArea.w, 'left', ink, '#5E5248', { size: 28, sourceSize: 32 });
        var block = [mark, body, rule].concat(cr);
        body.y = mark.y + mark.h * 0.55;
        rule.y = body.y + body.h + 44;
        stackBelow(rule, cr, 28);
        env.place(block, textArea, 'middle');
        L = L.concat(block);
      } else if (style === 'bold') {
        var bg = v.accent || '#FFD43B';
        var ink2 = C.readable(bg, ['#141414', '#FFFFFF']);
        page = env.page(bg);
        var tArea = area;
        if (v.photo) {
          var bh = Math.round(H * (env.tall ? 0.36 : 0.38));
          L.push(env.photo({ id: 'photo', name: 'Photo', src: v.photo, x: 0, y: H - bh, w: W, h: bh, label: 'Add a photo' }));
          tArea = { x: M, y: top, w: W - 2 * M, h: H - bh - top - 72 };
        }
        var bar = env.rect({ id: 'bar', name: 'Bar', x: M, y: tArea.y, w: 120, h: 18, fill: ink2 });
        var big = env.text({ id: 'quote', name: 'Quote', text: q, x: tArea.x, y: 0, w: tArea.w, h: tArea.h - 200, font: 'Archivo Black', weight: 400, size: long ? 88 : 128, min: 26, lineHeight: 1.06, tracking: -0.01, color: ink2 });
        var cr2 = credits(tArea.x, tArea.w, 'left', ink2, ink2, { font: 'Space Grotesk', size: 34, sourceFont: 'Space Grotesk', sourceItalic: false, sourceSize: 30 });
        big.y = bar.y + bar.h + 48;
        stackBelow(big, cr2, 44);
        var blk = [bar, big].concat(cr2);
        env.place(blk, tArea, 'middle');
        L = L.concat(blk);
      } else if (style === 'handwritten') {
        var cream = '#FBF6EC', pen = '#22307A';
        page = env.page(cream);
        var lines = [];
        for (var y = top + 40; y < H - bottom + 40; y += 64) lines.push(env.line({ id: 'rule', name: 'Ruled line', x: 0, y: y, w: W, width: 2, color: '#E6DCCB' }));
        L = L.concat(lines);
        var hArea = area;
        if (v.photo) {
          var pw = Math.round(W * (env.tall ? 0.62 : env.square ? 0.42 : 0.5) * (long ? 0.72 : 1));
          var phh = Math.round(pw * 1.05);
          var fx = (W - pw) / 2, fy = top;
          L.push(env.rect({ id: 'print', name: 'Print', x: fx - 22, y: fy - 22, w: pw + 44, h: phh + 90, fill: '#FFFFFF', rotation: -3, shadow: { color: 'rgba(40,30,20,.18)', blur: 30, x: 0, y: 12 } }));
          L.push(env.photo({ id: 'photo', name: 'Photo', src: v.photo, x: fx, y: fy, w: pw, h: phh, rotation: -3, label: 'Add a photo' }));
          L.push(env.rect({ id: 'tape', name: 'Tape', x: W / 2 - 90, y: fy - 44, w: 180, h: 46, fill: 'rgba(232,180,160,0.78)', rotation: 4 }));
          hArea = { x: M, y: fy + phh + 120, w: W - 2 * M, h: H - bottom - (fy + phh + 120) };
        } else {
          L.push(env.rect({ id: 'tape', name: 'Tape', x: W / 2 - 100, y: top - 30, w: 200, h: 50, fill: 'rgba(232,180,160,0.78)', rotation: -4 }));
        }
        var hand = env.text({ id: 'quote', name: 'Quote', text: q, x: hArea.x, y: 0, w: hArea.w, h: hArea.h - 110, font: 'Caveat', weight: 700, size: v.photo ? (long ? 76 : 104) : (long ? 84 : 132), min: 30, lineHeight: 1.1, align: 'center', balance: true, color: pen });
        var cr3 = credits(hArea.x, hArea.w, 'center', pen, '#4A557F', { font: 'Caveat', weight: 400, size: 46, upper: false, tracking: 0, sourceFont: 'Caveat', sourceItalic: false, sourceSize: 38 });
        stackBelow(hand, cr3, 26);
        var hb = [hand].concat(cr3);
        env.place(hb, hArea, 'middle');
        L = L.concat(hb);
      } else if (style === 'minimal') {
        var white = '#FFFFFF', black = '#111111', acc = C.ensure(v.accent || '#2F6BFF', white, 3);
        page = env.page(white);
        L.push(env.ellipse({ id: 'dot', name: 'Dot', x: M, y: top, w: 30, h: 30, fill: acc }));
        var mArea = { x: M, y: top + 90, w: W - 2 * M, h: area.h - 90 };
        if (v.photo) {
          var sq = Math.round(W * (env.square ? 0.3 : 0.4));
          L.push(env.photo({ id: 'photo', name: 'Photo', src: v.photo, x: W - M - sq, y: top, w: sq, h: Math.round(sq * 1.25), label: 'Add a photo' }));
          mArea = { x: M, y: top + Math.round(sq * 1.25) + 64, w: W - 2 * M, h: H - bottom - (top + Math.round(sq * 1.25) + 64) };
        }
        var mq = env.text({ id: 'quote', name: 'Quote', text: q, x: mArea.x, y: 0, w: mArea.w * (long ? 1 : 0.92), h: mArea.h - 120, font: 'Inter', weight: 400, size: long ? 52 : 96, min: 28, lineHeight: 1.22, tracking: -0.015, color: black });
        var cr4 = credits(mArea.x, mArea.w, 'left', black, '#5C5C5C', { size: 30, tracking: 0, upper: false, weight: 700, sourceFont: 'Inter', sourceItalic: false, sourceSize: 28 });
        stackBelow(mq, cr4, 40);
        var mb = [mq].concat(cr4);
        env.place(mb, mArea, 'bottom');
        L = L.concat(mb);
      } else {
        /* Over a photo: full-bleed photo, a scrim that is darkest where the words sit. */
        page = env.page('#2A2433');
        L.push(env.photo({ id: 'photo', name: 'Photo', src: v.photo, x: 0, y: 0, w: W, h: H, label: 'Add a photo' }));
        L.push(env.rect({ id: 'scrim', name: 'Shade', x: 0, y: 0, w: W, h: H, fill: { type: 'linear', angle: 90, colors: ['rgba(12,10,18,0.30)', 'rgba(12,10,18,0.55)', 'rgba(12,10,18,0.86)'] } }));
        var pArea = { x: M, y: Math.round(top + (H - top - bottom) * 0.34), w: W - 2 * M, h: Math.round((H - top - bottom) * 0.66) };
        var pq = env.text({ id: 'quote', name: 'Quote', text: '“' + q + '”', x: pArea.x, y: 0, w: pArea.w, h: pArea.h - 130, font: 'DM Serif Display', weight: 400, size: long ? 66 : 92, min: 30, lineHeight: 1.16, align: 'center', balance: true, color: '#FFFFFF' });
        var cr5 = credits(pArea.x, pArea.w, 'center', '#FFFFFF', '#E9E4F0', { size: 30, sourceSize: 32 });
        stackBelow(pq, cr5, 36);
        var pb = [pq].concat(cr5);
        env.place(pb, pArea, 'bottom');
        L = L.concat(pb);
      }
      page.layers = L;
      return { name: 'Quote — ' + (v.author || q.slice(0, 40)), pages: [page] };
  }
})();
