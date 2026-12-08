/* Quick maker: milestone card (V2). Counts the time since a start date with calendar-correct maths. */
(function () {
  'use strict';
  var LE = window.LE;
  if (!LE || !LE.makers) return;

  var KINDS = {
    baby: { name: 'Baby', suffix: 'old', tint: '#F6E6D8', ink: '#5A2E1B', accent: '#D9774B' },
    pet: { name: 'Pet', suffix: 'with us', tint: '#E3EDDA', ink: '#22402A', accent: '#4F8A3C' },
    couple: { name: 'Couple', suffix: 'together', tint: '#F6DFE3', ink: '#5C1C34', accent: '#C9466E' },
    sober: { name: 'Sobriety', suffix: 'sober', tint: '#DFE9F3', ink: '#14304F', accent: '#2F6BB0' },
    work: { name: 'Work anniversary', suffix: 'and counting', tint: '#E9E4F6', ink: '#2A2154', accent: '#6A4FE8' },
    other: { name: 'Something else', suffix: 'and counting', tint: '#F2ECDD', ink: '#3A2E14', accent: '#B9832F' }
  };

  /* { num, unit, line }: num is a big figure when the span reads well as one ("6", "months today"). */
  function elapsed(v, env) {
    var kind = KINDS[v.kind] || KINDS.other;
    if (!v.start) return null;
    var asOf = v.asOf || env.today;
    var d = env.date.diff(v.start, asOf);
    if (!d || d.sign < 0) return { num: '', unit: '', line: 'Starts ' + env.date.format(v.start, 'D MMMM YYYY') };
    var exact = d.days === 0;
    var suffix = exact && v.kind !== 'sober' ? 'today' : kind.suffix;
    if (v.kind === 'sober' && d.totalDays < 1000) return { num: String(d.totalDays), unit: (d.totalDays === 1 ? 'day ' : 'days ') + suffix, line: d.totalDays + ' days ' + suffix };
    if (d.totalMonths < 1) {
      var weeks = d.totalDays >= 14 && d.totalDays % 7 === 0;
      var n = weeks ? d.totalWeeks : d.totalDays;
      var u = weeks ? (n === 1 ? 'week' : 'weeks') : (n === 1 ? 'day' : 'days');
      return { num: String(n), unit: u + ' ' + suffix, line: n + ' ' + u + ' ' + suffix };
    }
    if (exact && d.months === 0 && d.years) return { num: String(d.years), unit: (d.years === 1 ? 'year ' : 'years ') + suffix, line: d.years + (d.years === 1 ? ' year ' : ' years ') + suffix };
    if (exact && d.totalMonths < 24) return { num: String(d.totalMonths), unit: (d.totalMonths === 1 ? 'month ' : 'months ') + suffix, line: d.totalMonths + (d.totalMonths === 1 ? ' month ' : ' months ') + suffix };
    var text = env.date.describe(v.start, asOf);
    return { num: '', unit: '', line: text + ' ' + suffix };
  }

  function archPath(w, h) {
    var r = w / 2;
    return 'M0 ' + h + 'L0 ' + r.toFixed(1) + 'A' + r.toFixed(1) + ' ' + r.toFixed(1) + ' 0 0 1 ' + w + ' ' + r.toFixed(1) + 'L' + w + ' ' + h + 'Z';
  }

  /* ---------- Styled set: ten luxury looks (group 'luxury') and the well-known announcement styles ---------- */
  function r1(n) { return Math.round(n * 10) / 10; }
  function svgDoc(w, h, body) { return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + r1(w) + ' ' + r1(h) + '">' + body + '</svg>'; }
  function hl(x1, x2, y, c, s) { return '<path d="M' + r1(x1) + ' ' + r1(y) + 'H' + r1(x2) + '" stroke="' + c + '" stroke-width="' + r1(s) + '" fill="none"/>'; }
  function ornament(kind, w, h, c) {
    var m = h / 2, s = Math.max(1.5, h * 0.07), cx = w / 2, b = '';
    if (kind === 'diamond') { var d = h * 0.3; b = hl(0, cx - d * 2.4, m, c, s) + hl(cx + d * 2.4, w, m, c, s) + '<path d="M' + r1(cx) + ' ' + r1(m - d) + 'L' + r1(cx + d) + ' ' + r1(m) + 'L' + r1(cx) + ' ' + r1(m + d) + 'L' + r1(cx - d) + ' ' + r1(m) + 'Z" fill="' + c + '"/>'; }
    else if (kind === 'dots') { var rr = h * 0.12; for (var i = -1; i <= 1; i++) b += '<circle cx="' + r1(cx + i * rr * 5) + '" cy="' + r1(m) + '" r="' + r1(rr) + '" fill="' + c + '"/>'; }
    else if (kind === 'star') { var R = h * 0.42, q = R * 0.22; b = hl(0, cx - R * 2, m, c, s) + hl(cx + R * 2, w, m, c, s) + '<path d="M' + r1(cx) + ' ' + r1(m - R) + 'Q' + r1(cx + q) + ' ' + r1(m - q) + ' ' + r1(cx + R) + ' ' + r1(m) + 'Q' + r1(cx + q) + ' ' + r1(m + q) + ' ' + r1(cx) + ' ' + r1(m + R) + 'Q' + r1(cx - q) + ' ' + r1(m + q) + ' ' + r1(cx - R) + ' ' + r1(m) + 'Q' + r1(cx - q) + ' ' + r1(m - q) + ' ' + r1(cx) + ' ' + r1(m - R) + 'Z" fill="' + c + '"/>'; }
    else b = hl(0, w, m, c, s);
    return svgDoc(w, h, b);
  }
  function cornersSvg(w, h, len, c, s) {
    var o = s / 2, d = 'M' + o + ' ' + len + 'V' + o + 'H' + len + 'M' + (w - len) + ' ' + o + 'H' + (w - o) + 'V' + len + 'M' + (w - o) + ' ' + (h - len) + 'V' + (h - o) + 'H' + (w - len) + 'M' + len + ' ' + (h - o) + 'H' + o + 'V' + (h - len);
    return svgDoc(w, h, '<path d="' + d + '" stroke="' + c + '" stroke-width="' + r1(s) + '" fill="none"/>');
  }
  function sunSvg(w, h, cols) {
    var b = '', n = cols.length;
    for (var i = 0; i < n; i++) { var rr = w / 2 * (1 - i / n); b += '<path d="M' + r1(w / 2 - rr) + ' ' + h + 'A' + r1(rr) + ' ' + r1(rr) + ' 0 0 1 ' + r1(w / 2 + rr) + ' ' + h + 'Z" fill="' + cols[i] + '"/>'; }
    return svgDoc(w, h, b);
  }
  /* Scalloped seal edge (a rosette) as one shape. */
  function rosetteSvg(d, c, n) {
    var R = d / 2, r = R * 0.93, p = '';
    for (var i = 0; i <= n * 2; i++) { var a = -Math.PI / 2 + i * Math.PI / n, rad = i % 2 ? r : R; p += (i ? 'L' : 'M') + r1(R + Math.cos(a) * rad) + ' ' + r1(R + Math.sin(a) * rad); }
    return svgDoc(d, d, '<path d="' + p + 'Z" fill="' + c + '"/>');
  }

  var LUX = 'luxury';
  /* lay: centre | split | overlay | card | swiss | type | calendar | polaroid | seal | gallery | retro
     nf/nw number font, uf/ui/uu unit font, ph photo shape in centred looks (oval | arch | circle). */
  var SET = [
    { id: 'heirloom', name: 'Heirloom', group: LUX, hint: 'Ivory, a double frame, an oval portrait', lay: 'centre', bg: '#F5F0E6', ink: '#1E1A15', muted: '#6B5F4F', acc: '#A8875A', nf: 'Cormorant Garamond', nw: 500, uf: 'Cormorant Garamond', ui: true, hf: 'Jost', frame: 'double', orn: 'diamond', ph: 'oval', M: 150 },
    { id: 'noir', name: 'Noir and gold', group: LUX, hint: 'Black lacquer and a gold Didone numeral', lay: 'centre', bg: '#0D0C0B', ink: '#F4EEE3', muted: '#BDB3A3', acc: '#C9A66B', nf: 'Bodoni Moda', nw: 400, uf: 'Montserrat', uu: true, ut: 0.34, hf: 'Montserrat', frame: 'single', orn: 'star', ph: 'arch', numAcc: true, M: 150 },
    { id: 'emerald', name: 'Emerald jubilee', group: LUX, hint: 'Deep green, gold corners, engraved capitals', lay: 'centre', bg: '#0E3A2D', ink: '#F3EEDF', muted: '#C9C1A8', acc: '#CDB27A', nf: 'Cinzel', nw: 500, uf: 'Cormorant Garamond', ui: true, hf: 'Cinzel', frame: 'corners', orn: 'dots', ph: 'circle', numAcc: true, M: 150 },
    { id: 'bordeaux', name: 'Bordeaux', group: LUX, hint: 'A portrait beside a wine-red panel', lay: 'split', bg: '#4A1420', ink: '#F6EEE6', muted: '#D9C3BC', acc: '#D2AE78', nf: 'Playfair Display', nw: 400, uf: 'Playfair Display', ui: true, hf: 'Jost', orn: 'line', numAcc: true },
    { id: 'grand', name: 'Grand hotel', group: LUX, hint: 'A full photograph in a white hairline frame', lay: 'overlay', bg: '#1A1714', ink: '#FFFFFF', muted: '#EDE6DA', acc: '#FFFFFF', nf: 'Cormorant Garamond', nw: 500, uf: 'Cormorant Garamond', ui: true, hf: 'Jost', frame: 'single', orn: 'line' },
    { id: 'champagne', name: 'Champagne', group: LUX, hint: 'A champagne gradient and a display serif', lay: 'centre', grad: ['#F6EBDA', '#E7D3B3'], bg: '#EEDFC6', ink: '#2E241A', muted: '#5E4E3C', acc: '#8F6E3E', nf: 'Prata', nw: 400, uf: 'Jost', uu: true, ut: 0.34, hf: 'Jost', frame: 'inset', orn: 'dots', ph: 'oval', M: 140 },
    { id: 'seal', name: 'Gold seal', group: LUX, hint: 'The count inside a gold rosette seal', lay: 'seal', bg: '#14233A', ink: '#F3EEE2', muted: '#C3C9D4', acc: '#C9A66B', nf: 'Bodoni Moda', nw: 500, uf: 'Cinzel', uu: true, ut: 0.14, hf: 'Montserrat' },
    { id: 'gallery', name: 'Gallery print', group: LUX, hint: 'A matted photograph and a museum caption', lay: 'gallery', bg: '#F4F2EE', ink: '#1B1B1B', muted: '#5C5A56', acc: '#1B1B1B', nf: 'Libre Caslon Text', nw: 400, uf: 'Libre Caslon Text', ui: true, hf: 'Inter', M: 110 },
    { id: 'riviera', name: 'Riviera arch', group: LUX, hint: 'Sea blue on sand, an arched photograph', lay: 'centre', bg: '#EFE6D6', ink: '#16324F', muted: '#3E5770', acc: '#16324F', nf: 'Libre Caslon Text', nw: 400, uf: 'Libre Caslon Text', ui: true, hf: 'Jost', orn: 'star', ph: 'arch', M: 130 },
    { id: 'pearl', name: 'Pearl and blush', group: LUX, hint: 'Blush silk tones, a script flourish', lay: 'centre', grad: ['#F7EDEA', '#EBD5CF'], bg: '#F1E1DC', ink: '#3B2026', muted: '#6E4C52', acc: '#A9727B', nf: 'Cormorant Garamond', nw: 500, uf: 'Great Vibes', uw: 400, us: 1.3, hf: 'Jost', frame: 'single', orn: 'dots', ph: 'circle', M: 140 },

    { id: 'swiss', name: 'Swiss grid', hint: 'Rules, a red square, a huge numeral', lay: 'swiss', bg: '#FFFFFF', ink: '#111111', muted: '#4A4A4A', acc: '#E2231A', nf: 'Inter Tight', nw: 700, uf: 'Inter Tight', uw: 600, hf: 'Inter Tight' },
    { id: 'poster', name: 'Big poster', hint: 'A giant condensed number', lay: 'type', bg: '#151515', ink: '#F4F1EA', muted: '#C9C4BA', acc: '#C8FF3D', nf: 'Anton', nw: 400, uf: 'Bebas Neue', uw: 400, uu: true, hf: 'Inter' },
    { id: 'calendar', name: 'Calendar page', hint: 'A tear-off calendar page', lay: 'calendar', bg: '#EDEAE4', ink: '#1A1A1A', muted: '#55524C', acc: '#D83A2E', nf: 'Inter Tight', nw: 800, uf: 'Inter Tight', uw: 700, uu: true, ut: 0.1, hf: 'Inter' },
    { id: 'softcard', name: 'Soft card', hint: 'A rounded photo card on a pastel', lay: 'card', bg: '#E6E1FA', ink: '#191530', muted: '#55506B', acc: '#6B4EFF', nf: 'Plus Jakarta Sans', nw: 800, uf: 'Plus Jakarta Sans', uw: 600, hf: 'Plus Jakarta Sans', tintBg: true },
    { id: 'gradient', name: 'Vivid gradient', hint: 'A bright gradient and bold white type', lay: 'centre', grad: ['#7B2FF7', '#F1306C'], bg: '#9B2FC2', ink: '#FFFFFF', muted: '#FFFFFF', acc: '#FFFFFF', nf: 'Poppins', nw: 700, uf: 'Poppins', uw: 600, hf: 'Poppins', ph: 'circle', gradAccent: true },
    { id: 'split', name: 'Photo split', hint: 'Photo on one side, the count on white', lay: 'split', bg: '#FFFFFF', ink: '#15151A', muted: '#55555F', acc: '#15151A', nf: 'Fraunces', nw: 600, uf: 'Inter', uw: 700, uu: true, ut: 0.12, hf: 'Inter', orn: 'bar' },
    { id: 'serene', name: 'Serene', hint: 'Small type, a lot of white space', lay: 'centre', bg: '#FFFFFF', ink: '#2A2A2A', muted: '#6A6A6A', acc: '#2A2A2A', nf: 'Newsreader', nw: 300, uf: 'Newsreader', ui: true, hf: 'Inter', ns: 0.6, orn: 'line', ph: 'circle', M: 190 },
    { id: 'retro', name: 'Seventies', hint: 'A striped sun and a soft fat serif', lay: 'retro', bg: '#F6E7CB', ink: '#3B1F12', muted: '#6B3A22', acc: '#E0612B', nf: 'Shrikhand', nw: 400, uf: 'DM Sans', uw: 700, uu: true, ut: 0.12, hf: 'DM Sans' },
    { id: 'midnight', name: 'Midnight glow', hint: 'Dark with a soft colour glow', lay: 'centre', bg: '#0B0D17', ink: '#F2F4FA', muted: '#AAB0C4', acc: '#8B9BFF', nf: 'Sora', nw: 700, uf: 'Sora', uw: 500, hf: 'Sora', glow: true, ph: 'circle', orn: 'dots' },
    { id: 'botanical', name: 'Botanical', hint: 'Sage and cream, an arched photo', lay: 'centre', bg: '#E4E8DB', ink: '#203126', muted: '#4A5E4F', acc: '#5C7A5F', nf: 'Fraunces', nw: 400, uf: 'Fraunces', ui: true, hf: 'DM Sans', orn: 'dots', ph: 'arch', M: 120 },
    { id: 'nursery', name: 'Nursery', hint: 'Pastel stars and rounded type', lay: 'centre', bg: '#E5F0F7', ink: '#22344A', muted: '#4E6075', acc: '#F2B6C6', nf: 'Fredoka', nw: 600, uf: 'Fredoka', uw: 500, hf: 'Fredoka', stars: true, ph: 'circle', tintBg: true },
    { id: 'scrapbook', name: 'Scrapbook', hint: 'A taped snapshot with handwriting', lay: 'polaroid', bg: '#EFE3D0', ink: '#2A221C', muted: '#5A4B3E', acc: '#E7B4A0', nf: 'Caveat', nw: 700, uf: 'Caveat', uw: 700, hf: 'Caveat' },
    { id: 'newsprint', name: 'Newsprint', hint: 'A front-page headline', lay: 'news', bg: '#F0ECE2', ink: '#161512', muted: '#4D4A42', acc: '#161512', nf: 'Libre Caslon Text', nw: 700, uf: 'Libre Caslon Text', uw: 700, hf: 'Libre Franklin' },
    { id: 'brutal', name: 'Brutalist', hint: 'Thick borders, a hard shadow', lay: 'card', bg: '#B8F35A', ink: '#0A0A0A', muted: '#0A0A0A', acc: '#0A0A0A', nf: 'Archivo Black', nw: 400, uf: 'Space Mono', uw: 700, uu: true, hf: 'Space Mono', border: true },
    { id: 'playful', name: 'Playful', hint: 'Bright blobs and a rounded face', lay: 'centre', bg: '#FFE7B8', ink: '#2B1838', muted: '#5B4868', acc: '#FF5C8A', nf: 'Fredoka', nw: 700, uf: 'Fredoka', uw: 600, hf: 'Fredoka', blobs: true, ph: 'circle', tintBg: true }
  ];
  var BY = {};
  SET.forEach(function (s) { BY[s.id] = s; });

  function styled(v, env, T0) {
    var W = env.W, H = env.H, C = env.color, k = env.k;
    var T = Object.assign({}, T0);
    var kind = KINDS[v.kind] || KINDS.other;
    var e = v.headline ? { num: '', unit: '', line: v.headline } : (elapsed(v, env) || { num: '', unit: '', line: '6 months today' });
    var since = v.start ? 'Since ' + env.date.format(v.start, 'D MMMM YYYY') : '';
    var top = env.tall ? 230 : 0, bottom = env.tall ? 300 : 0;
    var M = Math.round((T.M || 100) * k);
    var L = [];
    if (v.accent) {
      if (T.gradAccent) { T.grad = [C.shade(v.accent, 0.25), C.tint(v.accent, 0.1)]; T.bg = v.accent; }
      else if (T.tintBg) { T.bg = C.tint(v.accent, 0.8); T.acc = v.accent; }
      else T.acc = v.accent;
    }
    var bgBase = T.grad ? C.mix(T.grad[0], T.grad[1], 0.5) : T.bg;
    var page = env.page(T.grad ? { type: 'gradient', kind: 'linear', angle: 135, colors: T.grad.slice() } : T.bg);
    var ink = C.readable(bgBase, [T.ink, '#16131C', '#FFFFFF']);
    var muted = C.ensure(T.muted, bgBase, 4.5);
    var orn = T.acc;
    var lux = T.group === LUX;

    function hOf(ls) { if (!ls.length) return 0; var t = Infinity, b = -Infinity; ls.forEach(function (l) { t = Math.min(t, l.y); b = Math.max(b, l.y + l.h); }); return b - t; }
    function moveTo(ls, y) { if (!ls.length) return y; var t = Math.min.apply(null, ls.map(function (l) { return l.y; })); ls.forEach(function (l) { l.y += y - t; }); return y + hOf(ls); }
    function stackAll(groups, gap) { var y = 0, out = []; groups.forEach(function (g) { if (!g || !g.length) return; y = moveTo(g, y) + gap; out = out.concat(g); }); return out; }
    /* The count: a big numeral and its unit, or one line when the span does not read as one number. */
    function count(x, w, h, align, inkC, under, sc) {
      sc = (sc || 1) * (T.ns || 1);
      var numC = T.numAcc ? C.ensure(orn, under, 4.5) : inkC;
      if (e.num) {
        var nsz = (env.square ? 250 : 300) * sc * k;
        var big = env.text({ id: 'number', name: 'Number', text: e.num, x: x, y: 0, w: w, h: h * 0.66, font: T.nf, weight: T.nw, size: nsz, min: nsz * 0.35, maxLines: 1, lineHeight: 1, align: align, color: numC });
        var usz = (T.us || 1) * (T.uu ? 34 : 64) * sc * k;
        var unit = env.text({ id: 'unit', name: 'Unit', text: e.unit, x: x, y: big.h + (T.uu ? 14 : 0) * k, w: w, h: h * 0.34, font: T.uf, weight: T.uw || 400, italic: !!T.ui, uppercase: !!T.uu, tracking: T.ut || 0, size: usz, min: usz * 0.45, maxLines: 2, lineHeight: 1.08, align: align, color: inkC, balance: true });
        return [big, unit];
      }
      var lsz = 104 * sc * k;
      return [env.text({ id: 'headline', name: 'Headline', text: e.line, x: x, y: 0, w: w, h: h, font: T.nf, weight: T.nw, size: lsz, min: lsz * 0.35, maxLines: 3, lineHeight: 1.06, align: align, color: numC, balance: true })];
    }
    function details(x, w, align, inkC, mutedC, sc) {
      sc = sc || 1;
      var out = [], y = 0;
      if (v.name) out.push(env.text({ id: 'name', name: 'Name', text: v.name, x: x, y: 0, w: w, font: lux ? T.nf : T.uf, weight: lux ? T.nw : (T.uw || 700), italic: lux && T.nf !== 'Cinzel' && T.nf !== 'Bodoni Moda' && T.nf !== 'Prata', size: 46 * sc * k, min: 22 * k, maxLines: 2, align: align, color: inkC, balance: true }));
      if (v.note) out.push(env.text({ id: 'note', name: 'Note', text: v.note, x: x, y: 0, w: w, font: T.hf === 'Caveat' ? 'Caveat' : (lux ? T.uf === 'Great Vibes' ? T.nf : T.uf : T.hf), italic: lux && !!T.ui, weight: 400, size: (T.hf === 'Caveat' ? 40 : 30) * sc * k, min: 16 * k, maxLines: 3, align: align, color: inkC, balance: true }));
      if (since) out.push(env.text({ id: 'since', name: 'Date', text: since, x: x, y: 0, w: w, font: T.hf, weight: T.hf === 'Caveat' ? 400 : 500, size: (T.hf === 'Caveat' ? 32 : 21) * sc * k, min: 14 * k, maxLines: 1, align: align, uppercase: T.hf !== 'Caveat', tracking: T.hf === 'Caveat' ? 0 : 0.26, color: mutedC }));
      out.forEach(function (l, i) { l.y = y; y += l.h + (i === out.length - 2 && since ? 26 : 10) * k; });
      return out;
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
    function ornLayer(x, w, color) { return env.svg({ id: 'ornament', name: 'Ornament', markup: ornament(T.orn, w, 22 * k, color), x: x, y: 0, w: w, h: 22 * k }); }
    function shaped(kindP, pw, ph) {
      var spec = { id: 'photo', name: 'Photo', src: v.photo, x: 0, y: 0, w: pw, h: ph, label: 'Add a photo' };
      if (kindP === 'oval' || kindP === 'circle') spec.mask = 'ellipse';
      else if (kindP === 'arch') spec.maskPath = archPath(pw, ph);
      return env.photo(spec);
    }
    var area = { x: M, y: Math.max(top, M), w: W - 2 * M, h: H - Math.max(top, M) - Math.max(bottom, M) };
    var lay = T.lay;
    if (lay === 'centre') {
      if (T.glow) {
        var g1 = W * 1.1;
        L.push(env.ellipse({ id: 'glow', name: 'Glow', x: -W * 0.35, y: -H * 0.25, w: g1, h: g1, fill: { type: 'radial', colors: [C.rgba(T.acc, 0.5), C.rgba(T.acc, 0.12), C.rgba(T.acc, 0)] } }));
        L.push(env.ellipse({ id: 'glow-2', name: 'Glow', x: W * 0.35, y: H * 0.45, w: g1, h: g1, fill: { type: 'radial', colors: [C.rgba('#E25CFF', 0.3), C.rgba('#E25CFF', 0.08), C.rgba('#E25CFF', 0)] } }));
      }
      if (T.blobs) {
        L.push(env.ellipse({ id: 'blob', name: 'Blob', x: -W * 0.2, y: -H * 0.1, w: W * 0.66, h: W * 0.66, fill: C.mix(T.bg, T.acc, 0.5) }));
        L.push(env.ellipse({ id: 'blob-2', name: 'Blob', x: W * 0.6, y: H * 0.72, w: W * 0.62, h: W * 0.62, fill: C.mix(T.bg, '#7BD3C4', 0.7) }));
      }
      if (T.stars) {
        [[0.1, 0.1, 70], [0.82, 0.16, 54], [0.14, 0.78, 46], [0.86, 0.84, 76], [0.5, 0.05, 34]].forEach(function (s, i) {
          L.push(env.star({ id: 'star', name: 'Star', x: W * s[0] - s[2] * k / 2, y: top * 0.6 + (H - top - bottom * 0.6) * s[1] - s[2] * k / 2, w: s[2] * k, h: s[2] * k, params: { points: 5, innerRatio: 0.5 }, fill: i % 2 ? '#F6D27A' : orn }));
        });
      }
      L = L.concat(frameLayers(T.frame === 'inset' ? C.rgba(orn, 0.7) : orn, { top: env.tall ? 150 : 0, bottom: env.tall ? 200 : 0 }));
      var ph = [];
      if (v.photo) {
        var pw = Math.round((env.square ? 0.19 : env.tall ? 0.46 : 0.3) * W);
        ph.push(shaped(T.ph, pw, T.ph === 'circle' ? pw : Math.round(pw * 1.22)));
        if (T.ph === 'circle' && !lux) ph[0].border = { width: 8 * k, color: '#FFFFFF' };
        ph[0].x = W / 2 - pw / 2;
      }
      var dt = details(area.x, area.w, 'center', ink, muted);
      var on = T.orn ? [ornLayer(area.x + (area.w - 200 * k) / 2, 200 * k, orn)] : [];
      var gp = (env.square ? 26 : 40) * k;
      var room = area.h - hOf(ph) - hOf(dt) - hOf(on) - 4 * gp;
      var ct = count(area.x, area.w, Math.max(120 * k, room), 'center', ink, bgBase, 1);
      var blk = stackAll([ph, ct, on, dt], gp);
      env.place(blk, area, 'middle');
      L = L.concat(blk);
    } else if (lay === 'split') {
      var side = env.square;
      var pr = side ? { x: 0, y: 0, w: Math.round(W * 0.5), h: H } : { x: 0, y: 0, w: W, h: Math.round(H * (env.tall ? 0.5 : 0.52)) };
      L.push(env.photo({ id: 'photo', name: 'Photo', src: v.photo, x: pr.x, y: pr.y, w: pr.w, h: pr.h, label: 'Add a photo' }));
      var pm = Math.round(72 * k);
      var sa = side ? { x: pr.w + pm, y: pm, w: W - pr.w - 2 * pm, h: H - 2 * pm } : { x: pm, y: pr.h + pm * 0.8, w: W - 2 * pm, h: H - pr.h - pm * 0.8 - Math.max(bottom, pm) };
      var on2 = T.orn === 'bar' ? [env.rect({ id: 'bar', name: 'Bar', x: sa.x, y: 0, w: 56 * k, h: 8 * k, fill: orn })] : [env.line({ id: 'rule', name: 'Rule', x: sa.x, y: 0, w: 72 * k, width: Math.max(2, 2 * k), color: orn })];
      var dt2 = details(sa.x, sa.w, 'left', ink, muted, side ? 0.8 : 0.9);
      var ct2 = count(sa.x, sa.w, Math.max(120 * k, sa.h - hOf(dt2) - hOf(on2) - 100 * k), 'left', ink, bgBase, side ? 0.66 : 0.72);
      var blk2 = stackAll([on2, ct2, dt2], 30 * k);
      env.place(blk2, sa, 'middle');
      L = L.concat(blk2);
    } else if (lay === 'overlay') {
      L.push(env.photo({ id: 'photo', name: 'Photo', src: v.photo, x: 0, y: 0, w: W, h: H, label: 'Add a photo', adjust: { saturation: -10 } }));
      L.push(env.rect({ id: 'scrim', name: 'Shade', x: 0, y: 0, w: W, h: H, fill: { type: 'linear', angle: 90, colors: ['rgba(14,11,8,0.2)', 'rgba(14,11,8,0.45)', 'rgba(14,11,8,0.8)'] } }));
      L = L.concat(frameLayers(C.rgba('#FFFFFF', 0.8), { inset: Math.round(48 * k), top: env.tall ? 150 : 0, bottom: env.tall ? 200 : 0 }));
      var oa = { x: M, y: Math.round(H * 0.42), w: W - 2 * M, h: H - Math.round(H * 0.42) - Math.max(bottom, M) };
      var dt3 = details(oa.x, oa.w, 'center', '#FFFFFF', '#F1EBE0');
      var ct3 = count(oa.x, oa.w, Math.max(100 * k, oa.h - hOf(dt3) - 120 * k), 'center', '#FFFFFF', '#000000', 0.8);
      var blk3 = stackAll([ct3, [ornLayer(oa.x + (oa.w - 160 * k) / 2, 160 * k, C.rgba('#FFFFFF', 0.85))], dt3], 34 * k);
      env.place(blk3, oa, 'bottom');
      L = L.concat(blk3);
    } else if (lay === 'seal') {
      var sd = Math.round(Math.min(W - 2 * M, (H - top - bottom) * 0.56) * (env.square ? 0.92 : 1));
      var sealL = [];
      sealL.push(env.svg({ id: 'seal', name: 'Seal', markup: rosetteSvg(sd, orn, 36), x: 0, y: 0, w: sd, h: sd, shadow: { color: 'rgba(0,0,0,.35)', blur: 30 * k, x: 0, y: 12 * k } }));
      var sealIn = C.shade(orn, 0.05);
      sealL.push(env.ellipse({ id: 'seal-face', name: 'Seal face', x: sd * 0.09, y: sd * 0.09, w: sd * 0.82, h: sd * 0.82, fill: sealIn, stroke: { width: Math.max(2, 2 * k), color: C.shade(orn, 0.35) } }));
      sealL.push(env.ellipse({ id: 'seal-ring', name: 'Seal ring', x: sd * 0.14, y: sd * 0.14, w: sd * 0.72, h: sd * 0.72, fill: { type: 'none' }, stroke: { width: Math.max(1.5, 1.2 * k), color: C.shade(orn, 0.35) } }));
      var sink = C.readable(sealIn, ['#2A1D0B', '#000000']);
      var inner = { x: sd * 0.2, y: sd * 0.22, w: sd * 0.6, h: sd * 0.56 };
      var ct4 = e.num
        ? [env.text({ id: 'number', name: 'Number', text: e.num, x: inner.x, y: 0, w: inner.w, h: inner.h * 0.66, font: T.nf, weight: T.nw, size: sd * 0.34, min: sd * 0.12, maxLines: 1, lineHeight: 1, align: 'center', color: sink }),
           env.text({ id: 'unit', name: 'Unit', text: e.unit, x: inner.x, y: 0, w: inner.w, h: inner.h * 0.34, font: T.uf, weight: 600, uppercase: true, tracking: 0.12, size: sd * 0.06, min: sd * 0.03, maxLines: 2, lineHeight: 1.1, align: 'center', color: sink, balance: true })]
        : [env.text({ id: 'headline', name: 'Headline', text: e.line, x: inner.x, y: 0, w: inner.w, h: inner.h, font: T.nf, weight: T.nw, size: sd * 0.11, min: sd * 0.04, maxLines: 4, lineHeight: 1.08, align: 'center', color: sink, balance: true })];
      if (ct4.length === 2) ct4[1].y = ct4[0].y + ct4[0].h + 6 * k;
      env.place(ct4, inner, 'middle');
      sealL = sealL.concat(ct4);
      sealL.forEach(function (l) { l.x += W / 2 - sd / 2; });
      var pre = v.photo ? [env.photo({ id: 'photo', name: 'Photo', src: v.photo, x: W / 2 - 90 * k, y: 0, w: 180 * k, h: 180 * k, mask: 'ellipse', border: { width: 4 * k, color: orn }, label: 'Add a photo' })] : [];
      var dt4 = details(area.x, area.w, 'center', ink, muted);
      var blk4 = stackAll([pre, sealL, dt4], 48 * k);
      env.place(blk4, area, 'middle');
      L = L.concat(blk4);
    } else if (lay === 'gallery') {
      var pics = [];
      if (v.photo) {
        var pw5 = env.square ? Math.round(area.w * 0.5) : area.w, ph5 = Math.round(area.h * (env.square ? 0.56 : 0.56));
        pics.push(env.rect({ id: 'mat', name: 'Mat', x: area.x + (area.w - pw5) / 2 - 26 * k, y: 0, w: pw5 + 52 * k, h: ph5 + 52 * k, fill: '#FFFFFF', shadow: { color: 'rgba(30,25,15,.16)', blur: 30 * k, x: 0, y: 10 * k } }));
        pics.push(env.photo({ id: 'photo', name: 'Photo', src: v.photo, x: area.x + (area.w - pw5) / 2, y: 26 * k, w: pw5, h: ph5, label: 'Add a photo' }));
      }
      var cx5 = env.square && v.photo ? area.x + area.w * 0.25 : area.x, cw5 = env.square && v.photo ? area.w * 0.5 : area.w;
      var dt5 = details(cx5, cw5, 'left', ink, muted, 0.8);
      var ct5 = count(cx5, cw5, Math.max(100 * k, area.h - hOf(pics) - hOf(dt5) - 160 * k), 'left', ink, bgBase, v.photo ? 0.62 : 0.9);
      var rl = [env.line({ id: 'rule', name: 'Rule', x: cx5, y: 0, w: cw5, width: Math.max(1.5, 1.4 * k), color: C.mix(bgBase, ink, 0.35) })];
      var cap = stackAll([ct5, rl, dt5], 18 * k);
      var all5 = stackAll([pics, cap], 56 * k);
      if (pics.length) pics[1].y = pics[0].y + 26 * k;
      env.place(all5, area, 'middle');
      L = L.concat(all5);
    } else if (lay === 'card') {
      var cm = Math.round(76 * k);
      var cb = { x: cm, y: Math.max(top, cm), w: W - 2 * cm, h: H - Math.max(top, cm) - Math.max(bottom, cm) };
      var cardC = '#FFFFFF';
      var inkC = C.readable(cardC, [T.ink]), mutC = C.ensure(T.muted, cardC, 4.5);
      var pad = Math.round(36 * k);
      var phH = Math.round(cb.h * (env.square ? 0.5 : 0.56));
      var cardL = [env.rect({ id: 'card', name: 'Card', x: cb.x, y: cb.y, w: cb.w, h: cb.h, radius: T.border ? 0 : 44 * k, fill: cardC, stroke: T.border ? { width: 8 * k, color: '#0A0A0A' } : null, shadow: T.border ? { color: 'rgba(10,10,10,1)', blur: 0, x: 18 * k, y: 18 * k } : { color: 'rgba(20,24,40,.14)', blur: 60 * k, x: 0, y: 22 * k } })];
      cardL.push(env.photo({ id: 'photo', name: 'Photo', src: v.photo, x: cb.x + pad, y: cb.y + pad, w: cb.w - 2 * pad, h: phH, radius: T.border ? 0 : 28 * k, border: T.border ? { width: 6 * k, color: '#0A0A0A' } : null, label: 'Add a photo' }));
      var ib = { x: cb.x + pad + 20 * k, y: cb.y + pad + phH + 30 * k, w: cb.w - 2 * pad - 40 * k, h: cb.h - phH - 2 * pad - 50 * k };
      var dt6 = details(ib.x, ib.w, 'left', inkC, mutC, 0.8);
      var ct6 = count(ib.x, ib.w, Math.max(80 * k, ib.h - hOf(dt6) - 30 * k), 'left', inkC, cardC, 0.5);
      if (ct6.length === 2) { ct6[1].x = ct6[0].x; }
      var blk6 = stackAll([ct6, dt6], 20 * k);
      env.place(blk6, ib, 'middle');
      L = L.concat(cardL, blk6);
    } else if (lay === 'swiss' || lay === 'type' || lay === 'news') {
      var tm = Math.round(72 * k);
      var ta = { x: tm, y: Math.max(top, tm), w: W - 2 * tm, h: H - Math.max(top, tm) - Math.max(bottom, tm) };
      var phT = 0;
      if (v.photo) {
        phT = Math.round(H * (env.square ? 0.34 : 0.36));
        if (lay === 'news') {
          var ny = ta.y + 130 * k;
          L.push(env.photo({ id: 'photo', name: 'Photo', src: v.photo, x: ta.x, y: ny, w: ta.w, h: phT, label: 'Add a photo', filter: 'mono' }));
        } else L.push(env.photo({ id: 'photo', name: 'Photo', src: v.photo, x: lay === 'swiss' ? ta.x + ta.w * 0.5 : 0, y: lay === 'swiss' ? ta.y + 40 * k : H - phT, w: lay === 'swiss' ? ta.w * 0.5 : W, h: lay === 'swiss' ? phT : phT, label: 'Add a photo', filter: 'mono' }));
      }
      if (lay === 'swiss') {
        L.push(env.rect({ id: 'rule-top', name: 'Rule', x: ta.x, y: ta.y, w: ta.w, h: 6 * k, fill: ink }));
        L.push(env.rect({ id: 'square', name: 'Red square', x: ta.x, y: ta.y + 40 * k, w: 64 * k, h: 64 * k, fill: orn }));
        var dt7 = details(ta.x, ta.w * 0.92, 'left', ink, muted, 0.9);
        var ct7 = count(ta.x, ta.w, Math.max(120 * k, ta.h - (v.photo ? phT : 104 * k) - hOf(dt7) - 120 * k), 'left', ink, bgBase, 1.1);
        var blk7 = stackAll([ct7, [env.rect({ id: 'rule-mid', name: 'Rule', x: ta.x, y: 0, w: ta.w, h: 2 * k, fill: ink })], dt7], 30 * k);
        env.place(blk7, { x: ta.x, y: ta.y + (v.photo ? phT + 70 * k : 140 * k), w: ta.w, h: ta.h - (v.photo ? phT + 70 * k : 140 * k) }, 'bottom');
        L = L.concat(blk7);
      } else if (lay === 'type') {
        var tb = { x: ta.x, y: ta.y, w: ta.w, h: (v.photo ? H - phT - 50 * k : ta.y + ta.h) - ta.y };
        var dt8 = details(ta.x, ta.w, 'left', ink, muted);
        var ct8 = count(ta.x, ta.w, Math.max(120 * k, tb.h - hOf(dt8) - 80 * k), 'left', ink, bgBase, 1.6);
        if (ct8.length === 2) ct8[0].color = C.ensure(orn, bgBase, 4.5);
        var blk8 = stackAll([ct8, [env.rect({ id: 'bar', name: 'Accent bar', x: ta.x, y: 0, w: 120 * k, h: 14 * k, fill: orn })], dt8], 26 * k);
        env.place(blk8, tb, 'middle');
        L = L.concat(blk8);
      } else {
        L.push(env.text({ id: 'masthead', name: 'Masthead', text: v.name ? v.name + ' Gazette' : 'The Good News Gazette', x: ta.x, y: ta.y, w: ta.w, font: 'UnifrakturMaguntia', weight: 400, size: 64 * k, min: 28 * k, maxLines: 1, align: 'center', color: ink }));
        var mh = L[L.length - 1];
        L.push(env.rect({ id: 'rule-thick', name: 'Thick rule', x: ta.x, y: mh.y + mh.h + 14 * k, w: ta.w, h: 8 * k, fill: ink }));
        L.push(env.rect({ id: 'rule-thin', name: 'Thin rule', x: ta.x, y: mh.y + mh.h + 30 * k, w: ta.w, h: 2 * k, fill: ink }));
        var nb = { x: ta.x, y: (v.photo ? ta.y + 130 * k + phT : mh.y + mh.h + 60 * k) + 40 * k, w: ta.w, h: 0 };
        nb.h = ta.y + ta.h - nb.y;
        var head9 = env.text({ id: 'headline', name: 'Headline', text: (e.num ? e.num + ' ' + e.unit : e.line), x: nb.x, y: 0, w: nb.w, h: nb.h * 0.62, font: T.nf, weight: 700, size: 110 * k, min: 36 * k, maxLines: 3, lineHeight: 1.04, align: 'center', color: ink, balance: true });
        var dt9 = details(nb.x, nb.w, 'center', ink, muted, 0.8);
        var blk9 = stackAll([[head9], dt9], 30 * k);
        env.place(blk9, nb, 'middle');
        L = L.concat(blk9);
      }
    } else if (lay === 'calendar') {
      var cw = Math.round(Math.min(W - 2 * 120 * k, (H - top - bottom) * (env.square ? (v.photo ? 0.4 : 0.48) : 0.56))), chh = Math.round(cw * 1.12);
      var cx = (W - cw) / 2;
      var cal = [];
      cal.push(env.rect({ id: 'page', name: 'Calendar page', x: cx, y: 0, w: cw, h: chh, radius: 18 * k, fill: '#FFFFFF', shadow: { color: 'rgba(20,20,20,.18)', blur: 40 * k, x: 0, y: 16 * k } }));
      var hb = Math.round(chh * 0.24);
      var accC = C.ensure(orn, '#FFFFFF', 4.5);
      cal.push(env.rect({ id: 'header', name: 'Header', x: cx, y: 0, w: cw, h: hb, radius: 18 * k, fill: accC }));
      cal.push(env.rect({ id: 'header-base', name: 'Header', x: cx, y: hb / 2, w: cw, h: hb / 2, fill: accC }));
      for (var r = 0; r < 2; r++) cal.push(env.ellipse({ id: 'ring', name: 'Ring', x: cx + cw * (r ? 0.72 : 0.22) - 14 * k, y: -22 * k, w: 28 * k, h: 56 * k, fill: { type: 'none' }, stroke: { width: 8 * k, color: '#3A3A3A' } }));
      var hdTxt = e.num ? e.unit : (v.name || kind.name);
      cal.push(env.text({ id: 'unit', name: 'Unit', text: hdTxt, x: cx + 30 * k, y: 0, w: cw - 60 * k, h: hb, valign: 'middle', font: T.uf, weight: 700, uppercase: true, tracking: 0.1, size: 44 * k, min: 18 * k, maxLines: 2, align: 'center', color: C.readable(accC, ['#FFFFFF']), balance: true }));
      var bodyB = { x: cx + 30 * k, y: hb + 20 * k, w: cw - 60 * k, h: chh - hb - 40 * k };
      var num = env.text({ id: e.num ? 'number' : 'headline', name: e.num ? 'Number' : 'Headline', text: e.num || e.line, x: bodyB.x, y: bodyB.y, w: bodyB.w, h: bodyB.h, valign: 'middle', font: T.nf, weight: T.nw, size: (e.num ? cw * 0.56 : cw * 0.14), min: cw * 0.06, maxLines: e.num ? 1 : 4, lineHeight: 1, align: 'center', color: '#1A1A1A', balance: true });
      cal.push(num);
      var pre2 = v.photo ? [env.photo({ id: 'photo', name: 'Photo', src: v.photo, x: W / 2 - 80 * k, y: 0, w: 160 * k, h: 160 * k, mask: 'ellipse', border: { width: 6 * k, color: '#FFFFFF' }, label: 'Add a photo' })] : [];
      var dt10 = details(area.x, area.w, 'center', ink, muted);
      var blk10 = stackAll([pre2, cal, dt10], 56 * k);
      env.place(blk10, { x: area.x, y: Math.max(top, 80 * k), w: area.w, h: H - Math.max(top, 80 * k) - Math.max(bottom, 80 * k) }, 'middle');
      L = L.concat(blk10);
    } else if (lay === 'polaroid') {
      var fw = Math.round(W * (env.square ? 0.56 : env.tall ? 0.78 : 0.7)), fpad = Math.round(fw * 0.06);
      var phw = fw - 2 * fpad, capH = Math.round(fw * 0.3), fh = fpad + phw + capH, fx = (W - fw) / 2;
      var grp = [];
      grp.push(env.rect({ id: 'frame', name: 'Snapshot frame', x: fx, y: 0, w: fw, h: fh, fill: '#FFFEFB', rotation: 2, shadow: { color: 'rgba(30,20,10,.22)', blur: 36 * k, x: 0, y: 14 * k } }));
      grp.push(env.photo({ id: 'photo', name: 'Photo', src: v.photo, x: fx + fpad, y: fpad, w: phw, h: phw, rotation: 2, label: 'Add a photo', adjust: { warmth: 8 } }));
      grp.push(env.text({ id: 'headline', name: 'Caption', text: e.line, x: fx + fpad, y: fpad + phw + fpad * 0.5, w: phw, h: capH - fpad, valign: 'middle', font: 'Caveat', weight: 700, size: 90 * k, min: 30 * k, maxLines: 2, lineHeight: 1, align: 'center', color: '#24212B', rotation: 2, balance: true }));
      grp.push(env.rect({ id: 'tape', name: 'Tape', x: W / 2 - 90 * k, y: -26 * k, w: 180 * k, h: 50 * k, fill: C.rgba(T.acc, 0.8), rotation: -4 }));
      grp.push(env.rect({ id: 'tape-2', name: 'Tape', x: fx + fw - 80 * k, y: fh - 40 * k, w: 140 * k, h: 44 * k, fill: C.rgba(T.acc, 0.8), rotation: 38 }));
      var dt11 = details(area.x, area.w, 'center', ink, muted);
      var blk11 = stackAll([grp, dt11], 64 * k);
      env.place(blk11, { x: 0, y: Math.max(top, 80 * k), w: W, h: H - Math.max(top, 80 * k) - Math.max(bottom, 80 * k) }, 'middle');
      L = L.concat(blk11);
    } else if (lay === 'retro') {
      var sw9 = Math.round(W * 0.9), sh9 = Math.round(sw9 / 2);
      L.push(env.svg({ id: 'sun', name: 'Striped sun', markup: sunSvg(sw9, sh9, [C.mix(T.bg, T.acc, 0.25), C.mix(T.bg, T.acc, 0.5), C.mix(T.bg, T.acc, 0.75), T.acc, C.shade(T.acc, 0.25)]), x: (W - sw9) / 2, y: H - sh9 - (env.tall ? 220 : 0), w: sw9, h: sh9 }));
      if (env.tall) L.push(env.rect({ id: 'ground', name: 'Ground', x: 0, y: H - 220, w: W, h: 220, fill: C.shade(T.acc, 0.25) }));
      var ra = { x: M, y: Math.max(top, 80 * k), w: W - 2 * M, h: H - sh9 - (env.tall ? 220 : 0) - Math.max(top, 80 * k) - 20 * k };
      var ph12 = v.photo ? [env.photo({ id: 'photo', name: 'Photo', src: v.photo, x: W / 2 - 80 * k, y: 0, w: 160 * k, h: 160 * k, mask: 'ellipse', border: { width: 8 * k, color: T.acc }, label: 'Add a photo' })] : [];
      var dt12 = details(ra.x, ra.w, 'center', ink, muted, 0.85);
      var ct12 = count(ra.x, ra.w, Math.max(100 * k, ra.h - hOf(dt12) - hOf(ph12) - 70 * k), 'center', ink, bgBase, 0.7);
      var blk12 = stackAll([ph12, ct12, dt12], 24 * k);
      env.place(blk12, ra, 'middle');
      L = L.concat(blk12);
    }
    page.layers = L;
    return { name: (v.name ? v.name + ' — ' : '') + e.line, pages: [page] };
  }

  LE.makers.register({
    id: 'milestone',
    name: 'Milestone card',
    category: 'Life',
    summary: '“6 months today” for a baby, a pet, a couple, sobriety or work.',
    keywords: ['milestone', 'anniversary', 'baby', 'months', 'birthday', 'pet', 'gotcha day', 'sober', 'sobriety', 'work anniversary', 'couple', 'together'],
    inputs: [
      { key: 'kind', label: 'For', type: 'choice', default: 'baby', options: Object.keys(KINDS).map(function (k) { return { id: k, name: KINDS[k].name }; }) },
      { key: 'start', label: 'Start date', type: 'date', hint: 'Birthday, adoption day, first date, last drink, first day at work' },
      { key: 'asOf', label: 'As of', type: 'date', today: true, hint: 'Today when left empty' },
      { key: 'headline', label: 'Headline', type: 'text', max: 40, placeholder: '6 months today', hint: 'Leave empty to count from the start date' },
      { key: 'name', label: 'Name', type: 'text', max: 40, placeholder: 'Arlo' },
      { key: 'note', label: 'Note', type: 'text', max: 80, placeholder: 'Our little sunshine' },
      { key: 'photo', label: 'Photo', type: 'photo' },
      { key: 'accent', label: 'Colour', type: 'color' }
    ],
    styles: [
      { id: 'soft', name: 'Soft arch', hint: 'An arched photo on a soft tint' },
      { id: 'bold', name: 'Big number', hint: 'Photo above a big yellow number' },
      { id: 'polaroid', name: 'Snapshot', hint: 'A tilted instant print' },
      { id: 'badge', name: 'Badge', hint: 'The count in a round badge' },
      { id: 'minimal', name: 'Full photo', hint: 'Full photo, words on a shade' }
    ].concat(SET.map(function (s) { var o = { id: s.id, name: s.name, hint: s.hint }; if (s.group) o.group = s.group; return o; })),
    sample: { values: { kind: 'baby', start: '2026-05-12', asOf: '2026-11-12', name: 'Arlo', note: 'Our little sunshine', photo: 'stock:kids-family' } },
    build: function (v, env) {
      if (BY[env.style]) return styled(v, env, BY[env.style]);
      return classic(v, env);
    }
  });

  /* ---------- The five original looks (unchanged) ---------- */
  function classic(v, env) {
      var W = env.W, H = env.H, C = env.color;
      var kind = KINDS[v.kind] || KINDS.other;
      var top = env.tall ? 220 : 88, bottom = env.tall ? 280 : 88, M = 88;
      var e = v.headline ? { num: '', unit: '', line: v.headline } : (elapsed(v, env) || { num: '', unit: '', line: '6 months today' });
      var since = v.start ? 'Since ' + env.date.format(v.start, 'D MMMM YYYY') : '';
      var accent = v.accent || kind.accent;
      var L = [], page;
      function sub(x, y, w, align, ink, size) {
        var out = [];
        var nm = [v.name, v.note].filter(Boolean);
        if (v.name) out.push(env.text({ id: 'name', name: 'Name', text: v.name, x: x, y: y, w: w, font: 'Fraunces', weight: 700, size: size * 1.35, min: size * 0.8, maxLines: 2, align: align, color: ink, balance: true }));
        if (v.note) out.push(env.text({ id: 'note', name: 'Note', text: v.note, x: x, y: 0, w: w, font: 'Inter', weight: 400, size: size, min: size * 0.7, maxLines: 3, align: align, color: ink, balance: true }));
        if (since) out.push(env.text({ id: 'since', name: 'Date', text: since, x: x, y: 0, w: w, font: 'Inter', weight: 700, size: size * 0.72, min: size * 0.5, maxLines: 1, align: align, uppercase: true, tracking: 0.14, color: ink }));
        var cy = y;
        out.forEach(function (l, i) { l.y = cy; cy += l.h + (i === out.length - 2 && since ? size * 0.9 : size * 0.35); });
        return out;
      }
      function headline(x, y, w, h, align, ink, accentInk, fonts) {
        var out = [];
        if (e.num) {
          var big = env.text({ id: 'number', name: 'Number', text: e.num, x: x, y: y, w: w, h: h * 0.62, font: fonts.num, weight: fonts.numWeight || 700, size: fonts.numSize, min: fonts.numSize * 0.4, maxLines: 1, lineHeight: 1, align: align, color: accentInk });
          var unit = env.text({ id: 'unit', name: 'Unit', text: e.unit, x: x, y: big.y + big.h + (fonts.gap || 0), w: w, h: h * 0.38, font: fonts.unit, weight: fonts.unitWeight || 400, italic: !!fonts.unitItalic, size: fonts.unitSize, min: fonts.unitSize * 0.45, maxLines: 2, lineHeight: 1.05, align: align, uppercase: !!fonts.upper, tracking: fonts.tracking || 0, color: ink, balance: true });
          out.push(big, unit);
        } else {
          out.push(env.text({ id: 'headline', name: 'Headline', text: e.line, x: x, y: y, w: w, h: h, font: fonts.line || fonts.unit, weight: fonts.lineWeight || 700, italic: !!fonts.lineItalic, size: fonts.lineSize, min: fonts.lineSize * 0.35, maxLines: 3, lineHeight: 1.05, align: align, uppercase: !!fonts.upper, color: fonts.lineInk || ink, balance: true }));
        }
        return out;
      }
      function below(a, b, gap) { var y = Math.max.apply(null, a.map(function (l) { return l.y + l.h; })) + gap; var t = Math.min.apply(null, b.map(function (l) { return l.y; })); b.forEach(function (l) { l.y += y - t; }); }

      if (env.style === 'soft') {
        var bg = v.accent ? C.tint(v.accent, 0.84) : kind.tint;
        var ink = C.ensure(kind.ink, bg, 7);
        page = env.page(bg);
        var aw = Math.round(W * (env.square ? 0.42 : env.tall ? 0.7 : 0.56)), ah = Math.round(aw * 1.18);
        var ax = (W - aw) / 2;
        var arch = env.photo({ id: 'photo', name: 'Photo', src: v.photo, x: ax, y: top, w: aw, h: ah, maskPath: archPath(aw, ah), label: 'Add a photo' });
        var hl = headline(M, 0, W - 2 * M, env.square ? 300 : 380, 'center', ink, C.ensure(accent, bg, 4.5), { num: 'Fraunces', numSize: env.square ? 200 : 240, unit: 'Dancing Script', unitWeight: 700, unitSize: 76, lineSize: 92, line: 'Fraunces', gap: -6 });
        below([arch], hl, 36);
        var sb = sub(M, 0, W - 2 * M, 'center', ink, 32);
        if (sb.length) below(hl, sb, 28);
        var all = [arch].concat(hl, sb);
        env.place(all, { x: 0, y: top, w: W, h: H - top - bottom }, 'middle');
        L = all;
      } else if (env.style === 'bold') {
        var dark = '#16131C';
        page = env.page(dark);
        var ph = Math.round(H * (env.tall ? 0.52 : 0.5));
        L.push(env.photo({ id: 'photo', name: 'Photo', src: v.photo, x: 0, y: 0, w: W, h: ph, label: 'Add a photo' }));
        var hot = C.ensure(v.accent || '#FFD43B', dark, 7);
        var area = { x: M, y: ph + 56, w: W - 2 * M, h: H - ph - 56 - bottom + (env.tall ? 0 : 20) };
        var hl2 = headline(area.x, area.y, area.w, area.h * 0.68, 'left', '#F6F2EA', hot, { num: 'Anton', numWeight: 400, numSize: env.square ? 230 : 300, unit: 'Bebas Neue', unitSize: 92, upper: true, tracking: 0.02, line: 'Anton', lineWeight: 400, lineSize: 120, lineInk: hot, gap: 4 });
        var sb2 = sub(area.x, 0, area.w, 'left', '#F6F2EA', 30);
        if (sb2.length) below(hl2, sb2, 24);
        var blk = hl2.concat(sb2);
        env.place(blk, area, 'middle');
        L = L.concat(blk);
      } else if (env.style === 'polaroid') {
        var bgp = v.accent ? C.tint(v.accent, 0.7) : C.mix(kind.tint, kind.accent, 0.22);
        page = env.page(bgp);
        var fw = Math.round(W * (env.square ? 0.6 : env.tall ? 0.8 : 0.74)), fpad = Math.round(fw * 0.06);
        var phw = fw - 2 * fpad, phh = phw;
        var capH = Math.round(fw * (env.square ? 0.3 : 0.34));
        var fh = fpad + phh + capH;
        var fx = (W - fw) / 2;
        var frame = env.rect({ id: 'frame', name: 'Snapshot frame', x: fx, y: 0, w: fw, h: fh, fill: '#FFFEFB', rotation: -2, shadow: { color: 'rgba(30,20,10,.22)', blur: 36, x: 0, y: 14 } });
        var pic = env.photo({ id: 'photo', name: 'Photo', src: v.photo, x: fx + fpad, y: fpad, w: phw, h: phh, rotation: -2, label: 'Add a photo', adjust: { warmth: 8, contrast: 4 } });
        var cap = env.text({ id: 'headline', name: 'Caption', text: e.line, x: fx + fpad, y: fpad + phh + fpad * 0.6, w: phw, h: capH - fpad * 1.6, valign: 'middle', font: 'Caveat', weight: 700, size: 96, min: 34, maxLines: 2, lineHeight: 1.0, align: 'center', color: '#24212B', rotation: -2, balance: true });
        var grp = [frame, pic, cap];
        var inkp = C.readable(bgp, [kind.ink, '#16131C']);
        var sb3 = sub(M, fh + 60, W - 2 * M, 'center', inkp, 32);
        var allp = grp.concat(sb3);
        env.place(allp, { x: 0, y: top, w: W, h: H - top - bottom }, 'middle');
        L = allp;
      } else if (env.style === 'badge') {
        var deep = v.accent ? C.shade(v.accent, 0.55) : C.shade(kind.accent, 0.6);
        var cream = '#FBF4E6';
        page = env.page(deep);
        var ring = Math.round(W * (env.square ? 0.56 : 0.66));
        var rx = (W - ring) / 2;
        var badge = [];
        badge.push(env.ellipse({ id: 'ring', name: 'Badge', x: rx, y: 0, w: ring, h: ring, fill: cream }));
        badge.push(env.ellipse({ id: 'ring-line', name: 'Badge ring', x: rx + ring * 0.05, y: ring * 0.05, w: ring * 0.9, h: ring * 0.9, fill: { type: 'none' }, stroke: { width: 4, color: deep } }));
        var inner = { x: rx + ring * 0.16, y: ring * 0.2, w: ring * 0.68, h: ring * 0.6 };
        var hl3 = headline(inner.x, 0, inner.w, inner.h, 'center', deep, deep, { num: 'Montserrat', numSize: ring * 0.36, unit: 'Montserrat', unitWeight: 700, unitSize: ring * 0.075, upper: true, tracking: 0.12, line: 'Montserrat', lineSize: ring * 0.11, gap: 0 });
        env.place(hl3, inner, 'middle');
        badge = badge.concat(hl3);
        var sb4 = sub(M, 0, W - 2 * M, 'center', cream, 34);
        var pre = [];
        if (v.photo) pre.push(env.photo({ id: 'photo', name: 'Photo', src: v.photo, x: (W - 180) / 2, y: 0, w: 180, h: 180, mask: 'ellipse', border: { width: 6, color: cream }, label: 'Add a photo' }));
        if (pre.length) below(pre, badge, 40);
        if (sb4.length) below(badge, sb4, 48);
        var allb = pre.concat(badge, sb4);
        env.place(allb, { x: 0, y: top, w: W, h: H - top - bottom }, 'middle');
        L = allb;
      } else {
        page = env.page('#2A2433');
        L.push(env.photo({ id: 'photo', name: 'Photo', src: v.photo, x: 0, y: 0, w: W, h: H, label: 'Add a photo' }));
        L.push(env.rect({ id: 'scrim', name: 'Shade', x: 0, y: Math.round(H * 0.35), w: W, h: H - Math.round(H * 0.35), fill: { type: 'linear', angle: 90, colors: ['rgba(10,8,16,0)', 'rgba(10,8,16,0.55)', 'rgba(10,8,16,0.88)'] } }));
        var fa = { x: M, y: Math.round(H * 0.56), w: W - 2 * M, h: H - Math.round(H * 0.56) - bottom };
        var hl4 = headline(fa.x, 0, fa.w, fa.h * 0.62, 'left', '#FFFFFF', '#FFFFFF', { num: 'Inter', numSize: 200, unit: 'Inter', unitWeight: 700, unitSize: 64, line: 'Inter', lineSize: 96, gap: -8 });
        var sb5 = sub(fa.x, 0, fa.w, 'left', '#FFFFFF', 30);
        if (sb5.length) below(hl4, sb5, 20);
        var blk5 = hl4.concat(sb5);
        env.place(blk5, fa, 'bottom');
        L = L.concat(blk5);
      }
      page.layers = L;
      return { name: (v.name ? v.name + ' — ' : '') + e.line, pages: [page] };
  }
  LE.makers.milestoneElapsed = elapsed;
})();
