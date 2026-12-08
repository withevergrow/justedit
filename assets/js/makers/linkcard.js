/* Quick maker: link preview card and README / profile banner (V22). 1200 × 630 social cards, 1280 × 640 repository
   cards and 1500 × 500 headers, in styles developers use. Icons come from the built-in generic set; no brand marks. */
(function () {
  'use strict';
  var LE = window.LE;
  if (!LE || !LE.makers) return;

  var ICONS = ['code', 'terminal', 'rocket', 'zap', 'package', 'book-open', 'globe', 'shield', 'cpu', 'database', 'sparkles', 'leaf', 'puzzle', 'layers', 'git-branch', 'braces'];
  var S = {
    dark: { bg: '#111216', ink: '#F2F3F5', muted: '#A9ADB8', accent: '#7C9CFF', head: 'Inter', body: 'Inter', mono: 'JetBrains Mono' },
    mesh: { bg: '#170F2E', ink: '#FFFFFF', muted: '#E2DCF5', accent: '#8B5CF6', head: 'Outfit', body: 'Outfit', mono: 'JetBrains Mono' },
    grid: { bg: '#FAFAF6', ink: '#14161A', muted: '#4D5360', accent: '#2563EB', head: 'Space Grotesk', body: 'Space Grotesk', mono: 'Space Mono' },
    terminal: { bg: '#E9EBEE', ink: '#D8F5DC', muted: '#9FB3A4', accent: '#5FD38D', head: 'JetBrains Mono', body: 'JetBrains Mono', mono: 'JetBrains Mono', win: '#15181C' },
    editorial: { bg: '#F4EFE6', ink: '#1C1A17', muted: '#575047', accent: '#C2410C', head: 'Fraunces', body: 'Inter', mono: 'IBM Plex Mono' }
  };

  /* ---------- Styled set: ten luxury looks (group 'luxury') and well-known card styles ---------- */
  function r1(n) { return Math.round(n * 10) / 10; }
  function svgDoc(w, h, body) { return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + r1(w) + ' ' + r1(h) + '">' + body + '</svg>'; }
  function hl(x1, x2, y, c, s) { return '<path d="M' + r1(x1) + ' ' + r1(y) + 'H' + r1(x2) + '" stroke="' + c + '" stroke-width="' + r1(s) + '" fill="none"/>'; }
  function diamondRule(w, h, c) { var m = h / 2, d = h * 0.3, cx = w / 2, s = Math.max(1.5, h * 0.07); return svgDoc(w, h, hl(0, cx - d * 2.4, m, c, s) + hl(cx + d * 2.4, w, m, c, s) + '<path d="M' + r1(cx) + ' ' + r1(m - d) + 'L' + r1(cx + d) + ' ' + r1(m) + 'L' + r1(cx) + ' ' + r1(m + d) + 'L' + r1(cx - d) + ' ' + r1(m) + 'Z" fill="' + c + '"/>'); }
  function cornersSvg(w, h, len, c, s) {
    var o = s / 2, d = 'M' + o + ' ' + len + 'V' + o + 'H' + len + 'M' + (w - len) + ' ' + o + 'H' + (w - o) + 'V' + len + 'M' + (w - o) + ' ' + (h - len) + 'V' + (h - o) + 'H' + (w - len) + 'M' + len + ' ' + (h - o) + 'H' + o + 'V' + (h - len);
    return svgDoc(w, h, '<path d="' + d + '" stroke="' + c + '" stroke-width="' + r1(s) + '" fill="none"/>');
  }
  function gridSvg(W, H, step, c, sw, dots) {
    var g = '';
    if (dots) { for (var x = step; x < W; x += step) for (var y = step; y < H; y += step) g += '<circle cx="' + r1(x) + '" cy="' + r1(y) + '" r="' + r1(sw) + '"/>'; return svgDoc(W, H, '<g fill="' + c + '">' + g + '</g>'); }
    for (var gx = 0; gx <= W; gx += step) g += 'M' + r1(gx) + ' 0V' + H;
    for (var gy = 0; gy <= H; gy += step) g += 'M0 ' + r1(gy) + 'H' + W;
    return svgDoc(W, H, '<path d="' + g + '" stroke="' + c + '" stroke-width="' + sw + '" fill="none"/>');
  }
  function stripesSvg(w, h, cols) { var b = '', sh = h / cols.length; cols.forEach(function (c, i) { b += '<rect x="0" y="' + r1(i * sh) + '" width="' + w + '" height="' + r1(sh + 0.5) + '" fill="' + c + '"/>'; }); return svgDoc(w, h, b); }

  var LUX = 'luxury';
  /* lay: centre (centred words, optional frame) | left (words left, emblem right) | split (photo panel) | overlay (full photo)
     | band (colour block with the icon) | glass (frosted card on a gradient). tg: tag look (chips | outline | dots | hash). */
  var SET = [
    { id: 'maison', name: 'Maison ivory', group: LUX, hint: 'Ivory, a double hairline frame, Garamond', lay: 'centre', bg: '#F5F0E6', ink: '#1E1A15', muted: '#6B5F4F', accent: '#A8875A', head: 'Cormorant Garamond', hw: 500, ts: 1.15, body: 'Cormorant Garamond', bi: true, kick: 'Jost', tg: 'dots', frame: 'double', orn: true },
    { id: 'noir', name: 'Noir and gold', group: LUX, hint: 'Black lacquer, Bodoni, a gold emblem', lay: 'left', bg: '#0D0C0B', ink: '#F4EEE3', muted: '#BDB3A3', accent: '#C9A66B', head: 'Bodoni Moda', hw: 400, ts: 0.95, body: 'Cormorant Garamond', bi: true, kick: 'Montserrat', tg: 'dots', emblem: 'ring' },
    { id: 'emerald', name: 'Emerald salon', group: LUX, hint: 'Deep green, gold corners, engraved capitals', lay: 'centre', bg: '#0E3A2D', ink: '#F3EEDF', muted: '#C9C1A8', accent: '#CDB27A', head: 'Cinzel', hw: 500, ts: 0.82, body: 'Cormorant Garamond', bi: true, kick: 'Montserrat', tg: 'dots', frame: 'corners', orn: true },
    { id: 'bordeaux', name: 'Bordeaux', group: LUX, hint: 'A photograph beside a wine-red panel', lay: 'split', bg: '#4A1420', ink: '#F6EEE6', muted: '#D9C3BC', accent: '#D2AE78', head: 'Playfair Display', hw: 400, hi: true, body: 'Jost', kick: 'Jost', tg: 'dots' },
    { id: 'private', name: 'Private bank', group: LUX, hint: 'Navy, a fine rule, Garamond', lay: 'left', bg: '#0F1C2E', ink: '#F1ECE2', muted: '#AEB6C4', accent: '#B89A62', head: 'EB Garamond', hw: 500, body: 'EB Garamond', bi: true, kick: 'Montserrat', tg: 'dots', emblem: 'square', rule: true },
    { id: 'champagne', name: 'Champagne', group: LUX, hint: 'A champagne gradient and a display serif', lay: 'centre', grad: ['#F6EBDA', '#E7D3B3'], bg: '#EEDFC6', ink: '#2E241A', muted: '#5E4E3C', accent: '#8F6E3E', head: 'Prata', hw: 400, ts: 0.95, body: 'Jost', kick: 'Jost', tg: 'dots', frame: 'single' },
    { id: 'atelier', name: 'Atelier photograph', group: LUX, hint: 'A full photograph inside a hairline frame', lay: 'overlay', bg: '#1A1714', ink: '#FFFFFF', muted: '#EDE6DA', accent: '#FFFFFF', head: 'Cormorant Garamond', hw: 500, hi: true, ts: 1.1, body: 'Jost', kick: 'Jost', tg: 'dots', frame: 'single' },
    { id: 'marble', name: 'Marble and ink', group: LUX, hint: 'A pale stone wash, a black serif and a fine rule', lay: 'left', grad: ['#F7F6F3', '#E6E3DD'], bg: '#EFEDE8', ink: '#121212', muted: '#4E4B46', accent: '#121212', head: 'Libre Caslon Text', hw: 400, ts: 0.95, body: 'Inter', kick: 'Inter', tg: 'dots', emblem: 'ring', rule: true },
    { id: 'gallery', name: 'Gallery', group: LUX, hint: 'A matted photograph and a museum caption', lay: 'gallery', bg: '#F4F2EE', ink: '#1B1B1B', muted: '#5C5A56', accent: '#1B1B1B', head: 'Libre Caslon Text', hw: 400, hi: true, ts: 0.85, body: 'Inter', kick: 'Inter', tg: 'dots' },
    { id: 'riviera', name: 'Riviera', group: LUX, hint: 'Sea blue on sand, Caslon italic', lay: 'centre', bg: '#EFE6D6', ink: '#16324F', muted: '#3E5770', accent: '#16324F', head: 'Libre Caslon Text', hw: 400, hi: true, ts: 0.95, body: 'Jost', kick: 'Jost', tg: 'dots', frame: 'single', orn: true },

    { id: 'saas', name: 'Product launch', hint: 'White, a soft colour glow, chips', lay: 'left', bg: '#FFFFFF', ink: '#0B1220', muted: '#475467', accent: '#4F46E5', head: 'Inter', hw: 800, ts: 1.05, track: -0.035, body: 'Inter', kick: 'Inter', tg: 'chips', glow: true, emblem: 'tile' },
    { id: 'docs', name: 'Documentation', hint: 'A side rule and a page path', lay: 'left', bg: '#F8FAFC', ink: '#0F172A', muted: '#475569', accent: '#0EA5E9', head: 'Inter Tight', hw: 700, body: 'Inter', kick: 'JetBrains Mono', tg: 'outline', sidebar: true, emblem: 'tile' },
    { id: 'swiss', name: 'Swiss grid', hint: 'Rules, a red square, grotesque type', lay: 'left', bg: '#FFFFFF', ink: '#111111', muted: '#4A4A4A', accent: '#E2231A', head: 'Inter Tight', hw: 700, ts: 1.1, track: -0.03, body: 'Inter Tight', kick: 'Inter Tight', tg: 'hash', swiss: true },
    { id: 'blueprint', name: 'Blueprint', hint: 'White lines on blueprint blue', lay: 'left', bg: '#1E4B8F', ink: '#FFFFFF', muted: '#D6E3F7', accent: '#FFFFFF', head: 'Space Grotesk', hw: 700, body: 'Space Grotesk', kick: 'Space Mono', tg: 'outline', grid: 'lines', emblem: 'outline' },
    { id: 'glass', name: 'Frosted glass', hint: 'A frosted card on a bright gradient', lay: 'glass', grad: ['#4F46E5', '#DB2777'], bg: '#9435A6', ink: '#FFFFFF', muted: '#F4ECFA', accent: '#FFFFFF', head: 'Outfit', hw: 700, body: 'Outfit', kick: 'Outfit', tg: 'chips' },
    { id: 'gradient', name: 'Vivid gradient', hint: 'A bright gradient and bold white type', lay: 'left', grad: ['#D93A1C', '#B0124F'], bg: '#C42636', ink: '#FFFFFF', muted: '#FFFFFF', accent: '#FFFFFF', head: 'Poppins', hw: 700, body: 'Poppins', kick: 'Poppins', tg: 'chips', emblem: 'outline', gradAccent: true },
    { id: 'block', name: 'Colour block', hint: 'A bold colour panel holding the icon', lay: 'band', bg: '#FFFFFF', ink: '#111111', muted: '#4A4A4A', accent: '#FF5A1F', head: 'Bricolage Grotesque', hw: 800, body: 'DM Sans', kick: 'DM Sans', tg: 'chips' },
    { id: 'brutal', name: 'Brutalist', hint: 'Thick borders, a hard shadow, mono', lay: 'left', bg: '#FFE14D', ink: '#0A0A0A', muted: '#0A0A0A', accent: '#0A0A0A', head: 'Archivo Black', hw: 400, ts: 0.95, body: 'Space Mono', kick: 'Space Mono', tg: 'outline', brutal: true, emblem: 'brutal' },
    { id: 'retro', name: 'Retro stripes', hint: 'Seventies stripes and a soft fat serif', lay: 'left', bg: '#F6E7CB', ink: '#3B1F12', muted: '#6B3A22', accent: '#E0612B', head: 'Shrikhand', hw: 400, ts: 0.85, body: 'DM Sans', kick: 'DM Sans', tg: 'outline', stripes: true },
    { id: 'magazine', name: 'Magazine', hint: 'A huge serif headline and a red kicker', lay: 'left', bg: '#FBFAF7', ink: '#141414', muted: '#545454', accent: '#D7261E', head: 'Instrument Serif', hw: 400, ts: 1.3, track: -0.01, body: 'Inter', kick: 'Inter', tg: 'hash', rule: true },
    { id: 'midnight', name: 'Midnight glow', hint: 'Dark, soft glows, a glowing icon', lay: 'left', bg: '#0B0D17', ink: '#F2F4FA', muted: '#AAB0C4', accent: '#8B9BFF', head: 'Sora', hw: 700, body: 'Sora', kick: 'JetBrains Mono', tg: 'chips', glow: true, emblem: 'glow' },
    { id: 'pastel', name: 'Pastel', hint: 'Soft pastel with a dotted grid', lay: 'left', bg: '#EFEAFE', ink: '#1F1640', muted: '#544B73', accent: '#7C5CFF', head: 'Plus Jakarta Sans', hw: 800, body: 'Plus Jakarta Sans', kick: 'Plus Jakarta Sans', tg: 'chips', grid: 'dots', emblem: 'tile', tintBg: true },
    { id: 'newsprint', name: 'Newsprint', hint: 'Thick and thin rules, an old-style serif', lay: 'left', bg: '#F0ECE2', ink: '#161512', muted: '#4D4A42', accent: '#161512', head: 'Libre Caslon Text', hw: 700, body: 'Libre Caslon Text', bi: true, kick: 'Libre Franklin', tg: 'hash', news: true },
    { id: 'neon', name: 'Neon terminal', hint: 'Black, mono type, an electric accent', lay: 'left', bg: '#050505', ink: '#EDEDED', muted: '#A3A3A3', accent: '#39FF88', head: 'Geist Mono', hw: 700, ts: 0.9, track: -0.02, body: 'Geist Mono', kick: 'Geist Mono', tg: 'hash', grid: 'dots', emblem: 'outline' },
    { id: 'playful', name: 'Playful', hint: 'Bright blobs and a rounded face', lay: 'left', bg: '#FFE7B8', ink: '#2B1838', muted: '#5B4868', accent: '#FF5C8A', head: 'Fredoka', hw: 700, body: 'Fredoka', kick: 'Fredoka', tg: 'chips', blobs: true, emblem: 'blob', tintBg: true }
  ];
  var BY = {};
  SET.forEach(function (s) { BY[s.id] = s; });

  function styled(v, env, T0) {
    var W = env.W, H = env.H, C = env.color;
    var T = Object.assign({}, T0);
    var header = env.size.id === 'header';
    var u = H / 100, lux = T.group === LUX;
    if (v.accent) {
      if (T.gradAccent) { T.grad = [C.shade(v.accent, 0.2), C.tint(v.accent, 0.12)]; T.bg = v.accent; }
      else if (T.tintBg) { T.bg = C.tint(v.accent, 0.84); T.accent = v.accent; }
      else T.accent = v.accent;
    }
    var bgBase = T.grad ? C.mix(T.grad[0], T.grad[1], 0.5) : T.bg;
    var page = env.page(T.grad ? { type: 'gradient', kind: 'linear', angle: 120, colors: T.grad.slice() } : T.bg), L = [];
    var icon = v.icon && v.icon !== 'none' ? v.icon : '';
    var tags = (v.tags || []).slice(0, 4);
    var M = (lux ? 11 : 9) * u;
    var under = bgBase;
    var box = { x: M, y: M, w: W - 2 * M, h: H - 2 * M };
    var align = 'left';

    /* Backgrounds and frames */
    if (T.glow) {
      L.push(env.ellipse({ id: 'glow', name: 'Glow', x: W * 0.55, y: -H * 0.7, w: W * 0.8, h: W * 0.8, fill: { type: 'radial', colors: [C.rgba(T.accent, T.bg === '#FFFFFF' ? 0.28 : 0.5), C.rgba(T.accent, 0.08), C.rgba(T.accent, 0)] } }));
      L.push(env.ellipse({ id: 'glow-2', name: 'Glow', x: W * 0.25, y: H * 0.35, w: W * 0.6, h: W * 0.6, fill: { type: 'radial', colors: [C.rgba('#22D3EE', T.bg === '#FFFFFF' ? 0.16 : 0.26), C.rgba('#22D3EE', 0.04), C.rgba('#22D3EE', 0)] } }));
    }
    if (T.grid) L.push(env.svg({ id: 'grid', name: T.grid === 'dots' ? 'Dot grid' : 'Grid', markup: gridSvg(W, H, (T.grid === 'dots' ? 4 : 6) * u, T.grid === 'dots' ? C.mix(T.bg, T.ink, 0.22) : C.rgba('#FFFFFF', 0.22), T.grid === 'dots' ? 0.32 * u : 1.2, T.grid === 'dots'), x: 0, y: 0, w: W, h: H }));
    if (T.blobs) {
      L.push(env.ellipse({ id: 'blob', name: 'Blob', x: W - 34 * u, y: -22 * u, w: 70 * u, h: 70 * u, fill: C.mix(T.bg, T.accent, 0.55) }));
      L.push(env.ellipse({ id: 'blob-2', name: 'Blob', x: W - 70 * u, y: H - 26 * u, w: 46 * u, h: 46 * u, fill: C.mix(T.bg, '#7BD3C4', 0.7) }));
    }
    if (T.stripes) {
      var sw = 26 * u;
      L.push(env.svg({ id: 'stripes', name: 'Stripes', markup: stripesSvg(sw, H, [C.mix(T.bg, T.accent, 0.35), C.mix(T.bg, T.accent, 0.65), T.accent, C.shade(T.accent, 0.3)]), x: W - sw - 8 * u, y: 0, w: sw, h: H, rotation: 0 }));
      box.w -= sw + 4 * u;
    }
    if (T.sidebar) { L.push(env.rect({ id: 'side-rule', name: 'Side rule', x: 0, y: 0, w: 1.6 * u, h: H, fill: T.accent })); }
    if (T.news) {
      L.push(env.rect({ id: 'rule-thick', name: 'Thick rule', x: M, y: 6 * u, w: W - 2 * M, h: 1.4 * u, fill: T.ink }));
      L.push(env.rect({ id: 'rule-thin', name: 'Thin rule', x: M, y: 8.6 * u, w: W - 2 * M, h: Math.max(2, 0.35 * u), fill: T.ink }));
      L.push(env.rect({ id: 'rule-foot', name: 'Rule', x: M, y: H - 7 * u, w: W - 2 * M, h: Math.max(2, 0.35 * u), fill: T.ink }));
      box = { x: M, y: 13 * u, w: W - 2 * M, h: H - 24 * u };
    }
    if (T.swiss) {
      L.push(env.rect({ id: 'rule-top', name: 'Rule', x: M, y: M * 0.6, w: W - 2 * M, h: 1 * u, fill: T.ink }));
      L.push(env.rect({ id: 'square', name: 'Red square', x: W - M - 12 * u, y: H - M - 12 * u, w: 12 * u, h: 12 * u, fill: T.accent }));
    }
    if (T.brutal) {
      L.push(env.rect({ id: 'card-shadow', name: 'Shadow', x: 6 * u, y: 6 * u, w: W - 10 * u, h: H - 10 * u, fill: '#0A0A0A' }));
      L.push(env.rect({ id: 'card', name: 'Card', x: 4 * u, y: 4 * u, w: W - 10 * u, h: H - 10 * u, fill: '#FFFFFF', stroke: { width: 1.2 * u, color: '#0A0A0A' } }));
      under = '#FFFFFF';
      box = { x: 11 * u, y: 11 * u, w: W - 24 * u, h: H - 24 * u };
    }
    if (T.frame) {
      var fi = 4.4 * u, fc = T.accent, fsw = Math.max(2, 0.3 * u);
      if (T.frame === 'corners') {
        L.push(env.svg({ id: 'frame', name: 'Corner frame', markup: cornersSvg(W - 2 * fi, H - 2 * fi, 9 * u, fc, fsw * 1.4), x: fi, y: fi, w: W - 2 * fi, h: H - 2 * fi }));
        L.push(env.rect({ id: 'frame-inner', name: 'Inner frame', x: fi + 1.8 * u, y: fi + 1.8 * u, w: W - 2 * fi - 3.6 * u, h: H - 2 * fi - 3.6 * u, fill: { type: 'none' }, stroke: { width: Math.max(1.5, 0.2 * u), color: C.rgba(fc, 0.55) } }));
      } else {
        L.push(env.rect({ id: 'frame', name: 'Frame', x: fi, y: fi, w: W - 2 * fi, h: H - 2 * fi, fill: { type: 'none' }, stroke: { width: fsw, color: fc } }));
        if (T.frame === 'double') L.push(env.rect({ id: 'frame-inner', name: 'Inner frame', x: fi + 1.5 * u, y: fi + 1.5 * u, w: W - 2 * fi - 3 * u, h: H - 2 * fi - 3 * u, fill: { type: 'none' }, stroke: { width: Math.max(1.5, 0.2 * u), color: fc } }));
      }
    }

    /* Layout-specific panels */
    var lay = T.lay;
    if (lay === 'centre') { align = 'center'; box = { x: (header ? 18 : 13) * u, y: 13 * u, w: W - 2 * (header ? 18 : 13) * u, h: H - 26 * u }; }
    if (lay === 'split' || lay === 'gallery') {
      var pw = Math.round(W * (header ? 0.34 : 0.42));
      if (lay === 'split') L.push(env.photo({ id: 'photo', name: 'Logo or photo', src: v.photo, x: W - pw, y: 0, w: pw, h: H, label: 'Add a photo' }));
      else {
        var mp = 7 * u, ph = H - 2 * mp - 6 * u, pww = Math.min(pw - 4 * u, ph * 1.25);
        L.push(env.rect({ id: 'mat', name: 'Mat', x: W - M - pww - 3 * u, y: mp, w: pww + 6 * u, h: ph + 6 * u, fill: '#FFFFFF', shadow: { color: 'rgba(30,25,15,.16)', blur: 3 * u, x: 0, y: 1 * u } }));
        L.push(env.photo({ id: 'photo', name: 'Logo or photo', src: v.photo, x: W - M - pww, y: mp + 3 * u, w: pww, h: ph, label: 'Add a photo' }));
        pw = pww + M + 6 * u;
      }
      box = { x: M, y: M, w: W - pw - 2 * M + (lay === 'gallery' ? M : 0), h: H - 2 * M };
    }
    if (lay === 'overlay') {
      L.push(env.photo({ id: 'photo', name: 'Logo or photo', src: v.photo, x: 0, y: 0, w: W, h: H, label: 'Add a photo', adjust: { saturation: -12 } }));
      L.push(env.rect({ id: 'scrim', name: 'Shade', x: 0, y: 0, w: W, h: H, fill: { type: 'linear', angle: 0, colors: ['rgba(14,11,8,0.82)', 'rgba(14,11,8,0.6)', 'rgba(14,11,8,0.2)'] } }));
      var oi = 4.4 * u;
      L.push(env.rect({ id: 'frame', name: 'Frame', x: oi, y: oi, w: W - 2 * oi, h: H - 2 * oi, fill: { type: 'none' }, stroke: { width: Math.max(2, 0.3 * u), color: C.rgba('#FFFFFF', 0.8) } }));
      box = { x: 12 * u, y: 12 * u, w: W * 0.6, h: H - 24 * u };
      under = '#000000';
    }
    if (lay === 'band') {
      var bw = Math.round(W * (header ? 0.24 : 0.34));
      var bandC = T.accent;
      L.push(env.rect({ id: 'band', name: 'Colour panel', x: W - bw, y: 0, w: bw, h: H, fill: bandC }));
      if (v.photo) L.push(env.photo({ id: 'photo', name: 'Logo or photo', src: v.photo, x: W - bw / 2 - bw * 0.3, y: H / 2 - bw * 0.3, w: bw * 0.6, h: bw * 0.6, mask: 'ellipse', label: 'Add a logo' }));
      else if (icon) L.push(env.icon('lucide:' + icon, { id: 'icon', name: 'Icon', x: W - bw / 2 - bw * 0.26, y: H / 2 - bw * 0.26, w: bw * 0.52, h: bw * 0.52, color: C.readable(bandC, ['#FFFFFF', '#111111']), strokeWidth: 1.6 }));
      box = { x: M, y: M, w: W - bw - 2 * M, h: H - 2 * M };
    }
    if (lay === 'glass') {
      var gx = 6 * u, gy = 8 * u;
      L.push(env.ellipse({ id: 'blob', name: 'Colour blob', x: W * 0.62, y: -H * 0.4, w: H * 1.1, h: H * 1.1, fill: { type: 'radial', colors: ['rgba(255,214,102,0.75)', 'rgba(255,214,102,0)'] } }));
      L.push(env.rect({ id: 'glass', name: 'Frosted card', x: gx, y: gy, w: W - 2 * gx, h: H - 2 * gy, radius: 4 * u, fill: 'rgba(255,255,255,0.16)', stroke: { width: Math.max(2, 0.3 * u), color: 'rgba(255,255,255,0.45)' }, shadow: { color: 'rgba(30,10,60,.25)', blur: 6 * u, x: 0, y: 2 * u } }));
      box = { x: gx + 7 * u, y: gy + 7 * u, w: W - 2 * gx - 14 * u, h: H - 2 * gy - 14 * u };
    }
    var ink = C.readable(under, [T.ink, '#16131C', '#FFFFFF']), muted = C.readable(under, [T.muted, T.ink]);
    if (lay === 'glass' || lay === 'overlay' || T.gradAccent || (T.grad && C.isDark(bgBase))) { ink = '#FFFFFF'; muted = lay === 'overlay' ? '#F1EBE0' : '#FFFFFF'; }
    if (lay === 'glass' || T.gradAccent) { ink = C.readable(bgBase, ['#FFFFFF', '#16131C']); muted = ink; }
    var accText = C.ensure(T.accent, under, 4.5);

    /* Emblem on the right: the logo or photo, else the icon, in the look's frame. */
    var side = 0;
    if ((lay === 'left') && (v.photo || icon) && T.emblem) {
      side = Math.min(box.h * (header ? 0.9 : 0.62), W * (header ? 0.18 : 0.24));
      var sx = box.x + box.w - side, sy = box.y + (box.h - side) / 2;
      var em = T.emblem;
      if (em === 'ring') L.push(env.ellipse({ id: 'emblem', name: 'Emblem ring', x: sx - 1.4 * u, y: sy - 1.4 * u, w: side + 2.8 * u, h: side + 2.8 * u, fill: { type: 'none' }, stroke: { width: Math.max(2, 0.25 * u), color: T.accent } }));
      if (em === 'square') L.push(env.rect({ id: 'emblem', name: 'Emblem frame', x: sx - 1.4 * u, y: sy - 1.4 * u, w: side + 2.8 * u, h: side + 2.8 * u, fill: { type: 'none' }, stroke: { width: Math.max(2, 0.25 * u), color: T.accent } }));
      if (em === 'tile') L.push(env.rect({ id: 'emblem', name: 'Icon tile', x: sx, y: sy, w: side, h: side, radius: side * 0.24, fill: v.photo ? '#FFFFFF' : T.accent, shadow: { color: C.rgba(T.accent, 0.35), blur: 4 * u, x: 0, y: 1.6 * u } }));
      if (em === 'glow') L.push(env.ellipse({ id: 'emblem', name: 'Glow', x: sx - side * 0.3, y: sy - side * 0.3, w: side * 1.6, h: side * 1.6, fill: { type: 'radial', colors: [C.rgba(T.accent, 0.55), C.rgba(T.accent, 0)] } }));
      if (em === 'outline') L.push(env.rect({ id: 'emblem', name: 'Icon frame', x: sx, y: sy, w: side, h: side, radius: side * 0.18, fill: { type: 'none' }, stroke: { width: Math.max(2, 0.4 * u), color: T.grid === 'dots' ? T.accent : ink } }));
      if (em === 'brutal') { L.push(env.rect({ id: 'emblem-shadow', name: 'Shadow', x: sx + 1.6 * u, y: sy + 1.6 * u, w: side, h: side, fill: '#0A0A0A' })); L.push(env.rect({ id: 'emblem', name: 'Icon tile', x: sx, y: sy, w: side, h: side, fill: T.bg, stroke: { width: 1 * u, color: '#0A0A0A' } })); }
      if (em === 'blob') L.push(env.ellipse({ id: 'emblem', name: 'Icon blob', x: sx, y: sy, w: side, h: side, fill: '#FFFFFF' }));
      if (v.photo) {
        var spec = { id: 'photo', name: 'Logo or photo', src: v.photo, x: sx, y: sy, w: side, h: side, label: 'Add a logo or photo' };
        if (em === 'ring' || em === 'glow' || em === 'blob') spec.mask = 'ellipse'; else spec.radius = em === 'square' || em === 'brutal' ? 0 : side * 0.18;
        L.push(env.photo(spec));
      } else {
        var isz = side * (em === 'ring' || em === 'square' ? 0.42 : 0.56);
        var icC = em === 'tile' ? C.readable(T.accent, ['#FFFFFF', '#111111']) : em === 'blob' ? C.ensure(T.accent, '#FFFFFF', 3) : em === 'outline' ? (T.grid === 'dots' ? T.accent : ink) : em === 'brutal' ? '#0A0A0A' : T.accent;
        L.push(env.icon('lucide:' + icon, { id: 'icon', name: 'Icon', x: sx + (side - isz) / 2, y: sy + (side - isz) / 2, w: isz, h: isz, color: icC, strokeWidth: lux ? 1.1 : 1.6 }));
      }
      box.w -= side + 7 * u;
    }

    function words(s) {
      var out = [], y = 0, x = box.x, w = box.w;
      function push(l, gap) { l.y = y; out.push(l); y += l.h + (gap || 0); return l; }
      if (T.rule || T.swiss) push(env.rect({ id: 'rule', name: 'Rule', x: align === 'center' ? x + (w - 8 * u) / 2 : x, y: 0, w: T.swiss ? 5 * u : 8 * u, h: T.swiss ? 5 * u : Math.max(2, 0.3 * u), fill: T.accent }), 3.4 * u * s);
      if (v.site) push(env.text({ id: 'site', name: 'Site', text: v.site, x: x, y: 0, w: w, font: T.kick, weight: lux ? 500 : 600, size: (lux ? 2.9 : 3.6) * u * s, min: 1.8 * u, maxLines: 1, uppercase: lux || T.news || T.swiss, tracking: lux ? 0.3 : T.news ? 0.14 : 0.02, align: align, color: lux || T.news || T.swiss ? accText : muted }), 3 * u * s);
      var ts = (T.ts || 1) * (lux ? 16 : 14) * u * s * (header ? 1.05 : 1);
      push(env.text({ id: 'title', name: 'Title', text: v.title, x: x, y: 0, w: w, font: T.head, weight: T.hw, italic: !!T.hi, size: ts, min: 4.2 * u, maxLines: 3, lineHeight: lux ? 1.06 : 1.02, tracking: T.track || (lux ? 0 : -0.02), align: align, color: ink, balance: align === 'center' }), 3 * u * s);
      if (T.orn) push(env.svg({ id: 'ornament', name: 'Ornament', markup: diamondRule(18 * u, 2.4 * u, T.accent), x: x + (w - 18 * u) / 2, y: 0, w: 18 * u, h: 2.4 * u }), 3 * u * s);
      if (v.subline) push(env.text({ id: 'subline', name: 'Sub-line', text: v.subline, x: x, y: 0, w: w, font: T.body, italic: !!T.bi, weight: 400, size: (T.bi ? 6 : 5.2) * u * s, min: 2.4 * u, maxLines: 3, lineHeight: 1.3, align: align, color: muted, balance: align === 'center' }), 4 * u * s);
      if (tags.length) {
        if (T.tg === 'dots' || T.tg === 'hash') {
          var txt = T.tg === 'hash' ? tags.map(function (t) { return '#' + t.replace(/\s+/g, ''); }).join('   ') : tags.join('   ·   ');
          push(env.text({ id: 'tags', name: 'Tags', text: txt, x: x, y: 0, w: w, font: T.kick, weight: 500, size: (lux ? 2.6 : 3.4) * u * s, min: 1.8 * u, maxLines: 2, uppercase: lux, tracking: lux ? 0.26 : 0, align: align, color: lux ? muted : accText }));
        } else {
          var cx = x, cy = y, ch = 0, fs = 3.6 * u * s, padX = 2.2 * u * s, gap = 1.6 * u;
          var outline = T.tg === 'outline';
          var chipBg = outline ? under : (lay === 'glass' || T.gradAccent ? 'rgba(255,255,255,0.2)' : C.mix(under, T.accent, C.isDark(under) ? 0.22 : 0.1));
          var chipSolid = outline ? under : (lay === 'glass' || T.gradAccent ? bgBase : chipBg);
          var chipInk = C.readable(chipSolid, [lay === 'glass' || T.gradAccent ? '#FFFFFF' : C.ensure(T.accent, chipSolid, 4.5), ink]);
          tags.forEach(function (t, i) {
            var f = env.fit({ text: t, font: T.kick, weight: 600, size: fs, min: fs, w: 100000 });
            var cw = Math.min(w, f.textWidth + 2 * padX + 2);
            if (cx + cw > x + w && cx > x) { cx = x; cy += ch + gap; }
            var tl = env.text({ id: 'tag-' + (i + 1), name: 'Tag ' + (i + 1), text: t, x: cx + padX, y: 0, w: cw - 2 * padX, font: T.kick, weight: 600, size: fs, min: fs * 0.7, maxLines: 1, color: chipInk });
            var chH = tl.h + 1.6 * u * s;
            out.push(env.rect({ id: 'chip-' + (i + 1), name: 'Tag chip ' + (i + 1), x: cx, y: cy, w: cw, h: chH, radius: T.brutal ? 0 : chH / 2, fill: outline ? { type: 'none' } : chipBg, stroke: outline ? { width: Math.max(2, 0.3 * u), color: ink } : null }));
            tl.y = cy + (chH - tl.h) / 2;
            out.push(tl);
            ch = chH; cx += cw + gap;
          });
          y = cy + ch;
        }
      }
      return { layers: out, h: y };
    }
    var res, s = header ? 1.2 : 1;
    for (var i = 0; i < 18; i++) { res = words(s); if (res.h <= box.h) break; s *= 0.92; }
    var oy = box.y + (box.h - res.h) / 2;
    res.layers.forEach(function (l) { l.y += oy; });
    L = L.concat(res.layers);
    page.layers = L;
    return { name: 'Card — ' + v.title, pages: [page] };
  }

  LE.makers.register({
    id: 'linkcard',
    name: 'Link card and banner',
    category: 'Business',
    summary: 'A social preview card or a README and profile banner for your project or post.',
    keywords: ['og image', 'open graph', 'social card', 'link preview', 'social preview', 'readme', 'banner', 'repository banner', 'repository', 'header', 'blog', 'developer', 'project'],
    sizes: [
      { id: 'og', name: 'Card', w: 1200, h: 630 },
      { id: 'repo', name: 'Repo', w: 1280, h: 640 },
      { id: 'header', name: 'Header', w: 1500, h: 500 }
    ],
    inputs: [
      { key: 'title', label: 'Title', type: 'text', required: true, max: 70, placeholder: 'tinyqueue' },
      { key: 'subline', label: 'One line about it', type: 'text', max: 120, placeholder: 'A fast, dependency-free job queue for small servers' },
      { key: 'site', label: 'Site or author', type: 'text', max: 40, placeholder: 'yourname.dev' },
      { key: 'tags', label: 'Tags', type: 'list', max: 4, cellMax: 18, placeholder: 'TypeScript' },
      { key: 'icon', label: 'Icon', type: 'choice', options: [{ id: 'none', name: 'None' }].concat(ICONS.map(function (i) { return { id: i, name: i.replace('-', ' ').replace(/^./, function (c) { return c.toUpperCase(); }) }; })), default: 'braces' },
      { key: 'photo', label: 'Logo or photo', type: 'photo' },
      { key: 'accent', label: 'Colour', type: 'color' }
    ],
    styles: [
      { id: 'dark', name: 'Minimal dark', hint: 'Near-black with a colour edge' },
      { id: 'mesh', name: 'Gradient mesh', hint: 'Soft colour blobs on violet' },
      { id: 'grid', name: 'Grid paper', hint: 'Graph paper and outlined chips' },
      { id: 'terminal', name: 'Terminal', hint: 'A shell window' },
      { id: 'editorial', name: 'Big type', hint: 'A huge serif title on paper' }
    ].concat(SET.map(function (s) { var o = { id: s.id, name: s.name, hint: s.hint }; if (s.group) o.group = s.group; return o; })),
    sample: { values: { title: 'tinyqueue', subline: 'A fast, dependency-free job queue for small servers', site: 'yourname.dev/tinyqueue', tags: ['TypeScript', 'MIT', 'v2.1'], icon: 'braces' } },
    build: function (v, env) {
      if (BY[env.style]) return styled(v, env, BY[env.style]);
      return classic(v, env);
    }
  });

  /* ---------- The five original looks (unchanged) ---------- */
  function classic(v, env) {
      var W = env.W, H = env.H, C = env.color, style = env.style;
      var T = Object.assign({}, S[style] || S.dark);
      if (v.accent) T.accent = v.accent;
      var header = env.size.id === 'header';
      var u = H / 100;
      var M = (header ? 9 : 9) * u;
      var page = env.page(T.bg), L = [];
      var under = style === 'terminal' ? T.win : T.bg;
      var ink = C.readable(under, [T.ink]), muted = C.readable(under, [T.muted, T.ink]);
      var acc = C.ensure(T.accent, under, 3), accText = C.ensure(T.accent, under, 4.5);
      var icon = v.icon && v.icon !== 'none' ? v.icon : '';
      var tags = (v.tags || []).slice(0, 4);

      /* Area for the words, and an optional square on the right for the logo or a big icon. */
      var box = { x: M, y: M, w: W - 2 * M, h: H - 2 * M };
      if (style === 'terminal') {
        var wx = 5 * u, wy = 6 * u, ww = W - 10 * u, wh = H - 12 * u, bar = header ? 9 * u : 8 * u;
        L.push(env.rect({ id: 'window', name: 'Window', x: wx, y: wy, w: ww, h: wh, radius: 2.4 * u, fill: T.win, shadow: { color: 'rgba(0,0,0,.25)', blur: 4 * u, x: 0, y: 1.4 * u } }));
        L.push(env.rect({ id: 'title-bar', name: 'Title bar', x: wx, y: wy, w: ww, h: bar, radius: 2.4 * u, fill: '#23272D' }));
        L.push(env.rect({ id: 'title-bar-base', name: 'Title bar', x: wx, y: wy + bar / 2, w: ww, h: bar / 2, fill: '#23272D' }));
        for (var d = 0; d < 3; d++) L.push(env.ellipse({ id: 'dot', name: 'Window dot', x: wx + 3 * u + d * 3.4 * u, y: wy + bar / 2 - 1.1 * u, w: 2.2 * u, h: 2.2 * u, fill: '#5A6068' }));
        if (v.site) L.push(env.text({ id: 'site', name: 'Site', text: v.site, x: wx + 16 * u, y: wy, w: ww - 32 * u, h: bar, valign: 'middle', font: T.mono, weight: 400, size: 3.2 * u, min: 2 * u, maxLines: 1, align: 'center', color: C.readable('#23272D', ['#A9B0B8']) }));
        box = { x: wx + 5 * u, y: wy + bar + 5 * u, w: ww - 10 * u, h: wh - bar - 10 * u };
      }
      var side = 0;
      if (v.photo || (icon && style !== 'terminal')) side = Math.min(box.h, W * (header ? 0.2 : 0.26));
      if (v.photo) {
        var sx = box.x + box.w - side, sy = box.y + (box.h - side) / 2;
        var spec = { id: 'photo', name: 'Logo or photo', src: v.photo, x: sx, y: sy, w: side, h: side, label: 'Add a logo or photo' };
        if (style === 'mesh') spec.mask = 'ellipse';
        else spec.radius = style === 'editorial' ? 0 : side * 0.18;
        if (style === 'grid') spec.border = { width: Math.max(2, 0.5 * u), color: T.ink };
        L.push(env.photo(spec));
      }
      if (side) box.w -= side + 6 * u;

      /* Background details */
      if (style === 'mesh') {
        var blobs = [[T.accent, -0.15, -0.5, 1.1], ['#EC4899', 0.45, 0.25, 0.9], ['#06B6D4', 0.75, -0.55, 0.8]];
        blobs.forEach(function (b, i) {
          var d2 = W * b[3] * (header ? 0.7 : 1);
          L.unshift(env.ellipse({ id: 'blob', name: 'Colour blob', x: W * b[1], y: H * b[2], w: d2, h: d2, fill: { type: 'radial', colors: [C.rgba(b[0], 0.55), C.rgba(b[0], 0.2), C.rgba(b[0], 0)] } }));
        });
        page.background = { type: 'gradient', kind: 'linear', angle: 135, colors: ['#1C1238', '#0F0A22'] };
      } else if (style === 'grid') {
        var step = 5 * u, g = '';
        for (var gx = 0; gx <= W; gx += step) g += 'M' + gx.toFixed(1) + ' 0V' + H;
        for (var gy = 0; gy <= H; gy += step) g += 'M0 ' + gy.toFixed(1) + 'H' + W;
        L.unshift(env.svg({ id: 'grid', name: 'Grid paper', markup: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + W + ' ' + H + '"><path d="' + g + '" stroke="#D9DEE8" stroke-width="1.2" fill="none"/></svg>', x: 0, y: 0, w: W, h: H }));
      } else if (style === 'dark') {
        L.unshift(env.rect({ id: 'accent-bar', name: 'Accent bar', x: 0, y: H - 1.4 * u, w: W, h: 1.4 * u, fill: acc }));
      } else if (style === 'editorial') {
        L.push(env.rect({ id: 'rule', name: 'Rule', x: M, y: M - 3 * u, w: W - 2 * M, h: Math.max(2, 0.5 * u), fill: T.ink }));
      }
      if (icon && !v.photo && style !== 'terminal') {
        var isz = side * 0.62;
        var ix = box.x + box.w + 6 * u + (side - isz) / 2, iy = box.y + (box.h - isz) / 2;
        if (style === 'grid' || style === 'editorial') L.push(env.rect({ id: 'icon-tile', name: 'Icon tile', x: box.x + box.w + 6 * u, y: box.y + (box.h - side) / 2, w: side, h: side, radius: style === 'grid' ? side * 0.16 : 0, fill: style === 'grid' ? '#FFFFFF' : T.accent, stroke: style === 'grid' ? { width: Math.max(2, 0.5 * u), color: T.ink } : null }));
        L.push(env.icon('lucide:' + icon, { id: 'icon', name: 'Icon', x: ix, y: iy, w: isz, h: isz, color: style === 'editorial' ? C.readable(T.accent, ['#FFFFFF', '#14161A']) : style === 'grid' ? T.ink : acc, strokeWidth: 1.6 }));
      }

      /* Words: kicker (site), title, sub-line, tags. Fitted together. */
      function words(s) {
        var out = [], y = 0, x = box.x, w = box.w;
        function push(l, gap) { l.y = y; out.push(l); y += l.h + (gap || 0); return l; }
        if (style === 'terminal') {
          push(env.text({ id: 'title', name: 'Title', text: '$ ' + v.title, x: x, y: 0, w: w, font: T.mono, weight: 700, size: (header ? 14 : 13) * u * s, min: 3.6 * u, maxLines: 3, lineHeight: 1.2, color: C.readable(T.win, [T.accent]) }), 3 * u * s);
          if (v.subline) push(env.text({ id: 'subline', name: 'Sub-line', text: '# ' + v.subline, x: x, y: 0, w: w, font: T.mono, weight: 400, size: 5.4 * u * s, min: 2.4 * u, maxLines: 3, lineHeight: 1.35, color: muted }), 3 * u * s);
          if (tags.length) push(env.text({ id: 'tags', name: 'Tags', text: tags.map(function (t) { return '--' + t.toLowerCase().replace(/\s+/g, '-'); }).join('  '), x: x, y: 0, w: w, font: T.mono, weight: 400, size: 5 * u * s, min: 2.2 * u, maxLines: 2, lineHeight: 1.3, color: ink }));
          return { layers: out, h: y };
        }
        if (v.site && style !== 'editorial') push(env.text({ id: 'site', name: 'Site', text: v.site, x: x, y: 0, w: w, font: T.mono, weight: 400, size: 4.2 * u * s, min: 2.2 * u, maxLines: 1, color: style === 'mesh' ? muted : accText }), 3 * u * s);
        if (style === 'editorial' && v.site) push(env.text({ id: 'site', name: 'Site', text: v.site, x: x, y: 0, w: w, font: T.body, weight: 700, size: 3.2 * u * s, min: 2 * u, maxLines: 1, uppercase: true, tracking: 0.14, color: accText }), 2.4 * u * s);
        var big = style === 'editorial' ? 20 : style === 'mesh' ? 16 : 15;
        push(env.text({ id: 'title', name: 'Title', text: v.title, x: x, y: 0, w: w, font: T.head, weight: style === 'editorial' ? 700 : 700, size: big * u * s * (header ? 1.05 : 1), min: 4.4 * u, maxLines: 3, lineHeight: style === 'editorial' ? 0.98 : 1.05, tracking: style === 'editorial' ? -0.03 : -0.025, color: ink }), 3 * u * s);
        if (v.subline) push(env.text({ id: 'subline', name: 'Sub-line', text: v.subline, x: x, y: 0, w: w, font: style === 'editorial' ? 'Fraunces' : T.body, weight: 400, italic: style === 'editorial', size: 5.6 * u * s, min: 2.4 * u, maxLines: 3, lineHeight: 1.3, color: muted }), 4 * u * s);
        if (tags.length) {
          var cx = x, cy = y, ch = 0, fs = 4 * u * s, padX = 2 * u * s, gap = 1.6 * u;
          var chipBg = style === 'grid' ? '#FFFFFF' : style === 'editorial' ? T.bg : C.mix(under, ink, 0.1);
          tags.forEach(function (t, i) {
            var f = env.fit({ text: t, font: T.mono, weight: 700, size: fs, min: fs, w: 100000 });
            var cw = Math.min(w, f.textWidth + 2 * padX + 2);
            if (cx + cw > x + w && cx > x) { cx = x; cy += ch + gap; }
            var tl = env.text({ id: 'tag-' + (i + 1), name: 'Tag ' + (i + 1), text: t, x: cx + padX, y: 0, w: cw - 2 * padX, font: T.mono, weight: 700, size: fs, min: fs * 0.7, maxLines: 1, color: C.readable(chipBg, [style === 'editorial' ? T.ink : ink]) });
            var chH = tl.h + 1.6 * u * s;
            out.push(env.rect({ id: 'chip-' + (i + 1), name: 'Tag chip ' + (i + 1), x: cx, y: cy, w: cw, h: chH, radius: style === 'editorial' ? 0 : chH / 2, fill: chipBg, stroke: style === 'grid' || style === 'editorial' ? { width: Math.max(2, 0.35 * u), color: T.ink } : null }));
            tl.y = cy + (chH - tl.h) / 2;
            out.push(tl);
            ch = chH; cx += cw + gap;
          });
          y = cy + ch;
        }
        return { layers: out, h: y };
      }
      var res, s = header ? 1.25 : 1;
      for (var i = 0; i < 16; i++) { res = words(s); if (res.h <= box.h) break; s *= 0.92; }
      var oy = box.y + (box.h - res.h) / 2;
      if (style === 'terminal') oy = box.y;
      res.layers.forEach(function (l) { l.y += oy; });
      L = L.concat(res.layers);
      if (style === 'dark' && icon && v.photo) L.push(env.icon('lucide:' + icon, { id: 'icon-small', name: 'Icon', x: W - M - 6 * u, y: M - 4 * u, w: 6 * u, h: 6 * u, color: acc, strokeWidth: 2 }));
      page.layers = L;
      return { name: 'Card — ' + v.title, pages: [page] };
  }
})();
