/* Quick maker: flyers. A headline, a line under it, up to three points, when and where, a call to action, a photo and
   an optional QR code. A5, A4 and US Letter for print, and a 4:5 size for social. A flyer is one design, not a run. */
(function () {
  'use strict';
  var LE = window.LE;
  if (!LE || !LE.makers) return;
  var M = LE.makers;

  var S = {
    clean: { bg: '#FFFFFF', ink: '#15171C', muted: '#555B66', accent: '#2450D8', head: 'Plus Jakarta Sans', headW: 800, body: 'Inter', photo: 'top' },
    bold: { bg: '#C93A27', ink: '#FFFFFF', muted: '#FFE7E0', accent: '#16131C', head: 'Anton', headW: 400, caps: 1, headK: 1.3, body: 'Work Sans', photo: 'mid' },
    poster: { bg: '#15171D', ink: '#FFFFFF', muted: '#D4D0C8', accent: '#F2C46D', head: 'Bebas Neue', headW: 400, caps: 1, headK: 1.45, body: 'Inter', photo: 'full' },
    editorial: { bg: '#F6F1E8', ink: '#22201C', muted: '#5F5A52', accent: '#9B2C2C', head: 'Playfair Display', headW: 800, body: 'Lora', photo: 'mid', centre: 1 },
    minimal: { bg: '#FFFFFF', ink: '#111111', muted: '#555555', accent: '#111111', head: 'Inter Tight', headW: 800, headK: 1.1, body: 'Inter', photo: 'none' },
    bright: { bg: '#FFD23F', ink: '#1F1A2E', muted: '#3D3650', accent: '#1F1A2E', head: 'Fredoka', headW: 700, body: 'Nunito', photo: 'circle' }
  };

  /* ---------- Style pack shared by the flyer, CV, greeting card, event kit, invitation, Wi-Fi sign, labels and
     calendar (M.lux). Maker files load in any order (LE.makers.ready([id]) brings this file with each of them: DEPS), so the
     other makers read M.lux at build time. Each look is plain data: palette, type pairing, frame, divider, pattern and
     photo treatment; every maker draws them with its own layout. Ten are luxury looks (group 'luxury'), the rest the
     established styles people ask for by name. Names are invented; no brand is imitated. ---------- */
  var LUXPACK = (function () {
    function r1(n) { return Math.round(n * 10) / 10; }
    var THEMES = {
      /* Luxury: five-star hotel, couture house, members' club, watchmaker, fine dining. */
      maison: { name: 'Maison', lux: 1, bg: '#F7F3EC', ink: '#14110F', muted: '#5B544C', accent: '#14110F', head: 'Bodoni Moda', headW: 400, caps: 1, track: 0.1, headK: 0.86, body: 'Cormorant Garamond', bodyW: 500, bodyK: 1.18, label: 'Montserrat', labelW: 500, labelTrack: 0.34, frame: 'hair', divider: 'rule', pattern: 'none', align: 'center', photo: 'inset', btn: 'text', m: 1.25 },
      grandhotel: { name: 'Grand hotel', lux: 1, bg: '#0F1B2D', ink: '#F3EBDD', muted: '#CFC6B4', accent: '#C9AC6E', head: 'Cinzel', headW: 500, caps: 1, track: 0.12, headK: 0.82, body: 'Cormorant Garamond', bodyW: 500, bodyK: 1.18, label: 'Cinzel', labelW: 600, labelTrack: 0.26, frame: 'deco', divider: 'diamond', pattern: 'none', align: 'center', photo: 'arch', btn: 'outline', m: 1.3 },
      members: { name: 'Members’ club', lux: 1, bg: '#3A1016', ink: '#F4E8D2', muted: '#DCCAAA', accent: '#C29A5E', head: 'Libre Caslon Text', headW: 400, italic: 1, track: 0, headK: 0.92, body: 'EB Garamond', bodyW: 400, bodyK: 1.12, label: 'Libre Caslon Text', labelW: 400, labelTrack: 0.24, frame: 'engraved', divider: 'flourish', pattern: 'pinstripe', align: 'center', photo: 'inset', btn: 'outline', monogram: 1, m: 1.3 },
      horloger: { name: 'Horloger', lux: 1, bg: '#0D1117', ink: '#EEF0F2', muted: '#AEB5BE', accent: '#BAC3CD', head: 'Marcellus', headW: 400, caps: 1, track: 0.16, headK: 0.8, body: 'Jost', bodyW: 300, bodyK: 1, label: 'Jost', labelW: 500, labelTrack: 0.36, frame: 'hair', divider: 'dots', pattern: 'guilloche', align: 'center', photo: 'circle', btn: 'outline', m: 1.2 },
      degustation: { name: 'Dégustation', lux: 1, bg: '#161514', ink: '#EFE7DA', muted: '#BFB5A5', accent: '#B39566', head: 'Italiana', headW: 400, caps: 1, track: 0.14, headK: 0.92, body: 'Cormorant Garamond', bodyW: 400, bodyK: 1.2, subItalic: 1, label: 'Josefin Sans', labelW: 400, labelTrack: 0.34, frame: 'none', divider: 'star', pattern: 'none', align: 'center', photo: 'full', btn: 'text', m: 1.3 },
      emerald: { name: 'Emerald', lux: 1, bg: '#0F2A22', ink: '#F2EBD9', muted: '#D2C9B1', accent: '#C6A661', head: 'Playfair Display', headW: 400, italic: 1, track: 0, headK: 1, body: 'Lora', bodyW: 400, bodyK: 1, label: 'Montserrat', labelW: 600, labelTrack: 0.3, frame: 'double', divider: 'diamond', pattern: 'none', crest: 'laurel', align: 'center', photo: 'oval', btn: 'outline', m: 1.25 },
      atelier: { name: 'Atelier', lux: 1, bg: '#F4EAE5', ink: '#2B2422', muted: '#6B5F5A', accent: '#9A765F', head: 'Pinyon Script', headW: 400, track: 0, headK: 1.15, script: 1, body: 'Cormorant Garamond', bodyW: 500, bodyK: 1.18, label: 'Cinzel', labelW: 400, labelTrack: 0.26, frame: 'notch', divider: 'flourish', pattern: 'none', align: 'center', photo: 'arch', btn: 'text', m: 1.3 },
      noir: { name: 'Noir', lux: 1, bg: '#0B0B0B', ink: '#F5F1E8', muted: '#BDB6A8', accent: '#CBAB66', head: 'Bodoni Moda', headW: 500, caps: 1, track: 0.06, headK: 0.86, body: 'Montserrat', bodyW: 300, bodyK: 0.92, label: 'Montserrat', labelW: 500, labelTrack: 0.42, frame: 'deco', divider: 'fan', pattern: 'rays', align: 'center', photo: 'full', btn: 'outline', m: 1.25 },
      riviera: { name: 'Riviera', lux: 1, bg: '#F4EEE3', ink: '#12304A', muted: '#4A5E70', accent: '#12304A', accent2: '#B8935A', head: 'Prata', headW: 400, track: 0, headK: 0.9, body: 'Josefin Sans', bodyW: 300, bodyK: 0.96, label: 'Josefin Sans', labelW: 600, labelTrack: 0.32, frame: 'corners', divider: 'waves', pattern: 'awning', align: 'center', photo: 'inset', btn: 'solid', m: 1.2 },
      heritage: { name: 'Heritage', lux: 1, bg: '#EFE6D2', ink: '#2A2016', muted: '#5C4F3D', accent: '#7A5A2E', head: 'EB Garamond', headW: 500, caps: 1, track: 0.1, headK: 0.86, body: 'EB Garamond', bodyW: 400, bodyK: 1.12, label: 'Cinzel', labelW: 500, labelTrack: 0.24, frame: 'engraved', divider: 'flourish', pattern: 'none', crest: 'laurel', align: 'center', photo: 'oval', btn: 'outline', m: 1.3 },
      /* The established styles. */
      swiss: { name: 'Swiss grid', bg: '#FFFFFF', ink: '#111111', muted: '#4A4A4A', accent: '#E2231A', head: 'Inter Tight', headW: 800, track: -0.035, headK: 1.05, body: 'Inter', bodyW: 400, label: 'Inter', labelW: 700, labelTrack: 0.08, frame: 'none', divider: 'bar', pattern: 'swissbar', align: 'left', photo: 'side', btn: 'square' },
      deco: { name: 'Art Deco', bg: '#F1E9DA', ink: '#1C2A29', muted: '#46524F', accent: '#1F5A53', accent2: '#B4873F', head: 'Poiret One', headW: 400, caps: 1, track: 0.1, headK: 0.9, body: 'Josefin Sans', bodyW: 400, label: 'Josefin Sans', labelW: 700, labelTrack: 0.3, frame: 'deco', divider: 'fan', pattern: 'rays', align: 'center', photo: 'arch', btn: 'solid' },
      scandi: { name: 'Scandinavian', bg: '#F3F0EA', ink: '#2A2A27', muted: '#64625C', accent: '#6E7F69', head: 'Jost', headW: 400, track: -0.01, headK: 0.95, body: 'Jost', bodyW: 400, label: 'Jost', labelW: 500, labelTrack: 0.2, frame: 'none', divider: 'rule', pattern: 'none', align: 'left', photo: 'inset', btn: 'square' },
      corporate: { name: 'Corporate', bg: '#FFFFFF', ink: '#0E2240', muted: '#475569', accent: '#1F4FD1', head: 'IBM Plex Sans', headW: 700, track: -0.015, headK: 0.95, body: 'IBM Plex Sans', bodyW: 400, label: 'IBM Plex Sans', labelW: 700, labelTrack: 0.12, frame: 'none', divider: 'bar', pattern: 'band', align: 'left', photo: 'top', btn: 'square' },
      botanical: { name: 'Botanical', bg: '#F5F1E5', ink: '#22311E', muted: '#536050', accent: '#4D6A39', head: 'Fraunces', headW: 400, italic: 1, track: -0.01, headK: 1, body: 'Lora', bodyW: 400, label: 'Lora', labelW: 700, labelTrack: 0.2, frame: 'none', divider: 'leaf', pattern: 'leaves', align: 'center', photo: 'arch', btn: 'pill' },
      retro: { name: 'Retro seventies', bg: '#F6E6C6', ink: '#3A2315', muted: '#674733', accent: '#D45F27', accent2: '#E7A53A', accent3: '#2E6A5C', head: 'Shrikhand', headW: 400, track: 0, headK: 0.9, body: 'DM Sans', bodyW: 400, label: 'DM Sans', labelW: 700, labelTrack: 0.14, frame: 'none', divider: 'none', pattern: 'sunstripes', align: 'left', photo: 'circle', btn: 'pill' },
      magazine: { name: 'Magazine', bg: '#FFFFFF', ink: '#111111', muted: '#545454', accent: '#C2185B', head: 'Gloock', headW: 400, track: -0.02, headK: 1.08, body: 'Newsreader', bodyW: 400, label: 'Inter', labelW: 700, labelTrack: 0.16, frame: 'none', divider: 'bar', pattern: 'none', align: 'left', photo: 'top', btn: 'square' },
      brutalist: { name: 'Brutalist', bg: '#E8E8E3', ink: '#0A0A0A', muted: '#2E2E2E', accent: '#0A0A0A', hi: '#C8F53A', head: 'Archivo Black', headW: 400, caps: 1, track: -0.02, headK: 0.92, body: 'Space Grotesk', bodyW: 500, label: 'Space Mono', labelW: 700, labelTrack: 0.06, frame: 'thick', divider: 'bar', pattern: 'none', align: 'left', photo: 'inset', btn: 'square' },
      candy: { name: 'Playful', bg: '#FFE4EC', ink: '#3A1D4B', muted: '#5E4470', accent: '#E8457A', accent2: '#4CB8F0', accent3: '#FFC23C', head: 'Baloo 2', headW: 800, track: -0.01, headK: 1.05, body: 'Nunito', bodyW: 400, label: 'Nunito', labelW: 800, labelTrack: 0.1, frame: 'none', divider: 'dots', pattern: 'blobs', align: 'center', photo: 'circle', btn: 'pill' },
      nocturne: { name: 'Dark elegant', bg: '#1D1B20', ink: '#F1EAE6', muted: '#BBB1B3', accent: '#D9A894', head: 'Cormorant Garamond', headW: 600, italic: 1, track: 0, headK: 1.05, body: 'Montserrat', bodyW: 300, bodyK: 0.92, label: 'Montserrat', labelW: 500, labelTrack: 0.36, frame: 'hair', divider: 'diamond', pattern: 'none', align: 'center', photo: 'oval', btn: 'outline' },
      mono: { name: 'Technical', bg: '#F1F1ED', ink: '#1A1A1A', muted: '#4D4D4D', accent: '#E04A00', head: 'Space Grotesk', headW: 700, track: -0.03, headK: 1, body: 'IBM Plex Mono', bodyW: 400, bodyK: 0.9, label: 'IBM Plex Mono', labelW: 700, labelTrack: 0.04, frame: 'none', divider: 'bar', pattern: 'dots', align: 'left', photo: 'inset', btn: 'square' },
      pastel: { name: 'Pastel', bg: '#EEF0FA', ink: '#2B2D42', muted: '#555873', accent: '#7360D6', accent2: '#F4A9B8', accent3: '#9ED9C7', head: 'Quicksand', headW: 700, track: -0.01, headK: 1, body: 'Quicksand', bodyW: 500, label: 'Quicksand', labelW: 700, labelTrack: 0.14, frame: 'none', divider: 'dots', pattern: 'softblobs', align: 'center', photo: 'circle', btn: 'pill' },
      letterpress: { name: 'Letterpress', bg: '#EDE3CF', ink: '#2B2118', muted: '#564736', accent: '#A13A28', head: 'Alfa Slab One', headW: 400, track: 0, headK: 0.86, body: 'Courier Prime', bodyW: 400, bodyK: 0.95, label: 'Courier Prime', labelW: 700, labelTrack: 0.14, frame: 'thickdouble', divider: 'star', pattern: 'none', align: 'center', photo: 'inset', btn: 'square' },
      bauhaus: { name: 'Bauhaus', bg: '#F1ECE0', ink: '#141414', muted: '#3C3C3C', accent: '#D2362D', accent2: '#1E4C9A', accent3: '#F0B22E', head: 'Jost', headW: 700, caps: 1, track: 0.01, headK: 0.92, body: 'Jost', bodyW: 400, label: 'Jost', labelW: 700, labelTrack: 0.2, frame: 'none', divider: 'bar', pattern: 'geo', align: 'left', photo: 'circle', btn: 'square' },
      aurora: { name: 'Gradient', bg: '#1B1446', bg2: '#0B5C78', ink: '#FFFFFF', muted: '#D9E2F2', accent: '#7DE3D6', head: 'Sora', headW: 700, track: -0.03, headK: 1, body: 'Outfit', bodyW: 400, label: 'Outfit', labelW: 600, labelTrack: 0.18, frame: 'none', divider: 'none', pattern: 'glow', align: 'left', photo: 'inset', btn: 'pill' },
      terracotta: { name: 'Terracotta', bg: '#F2E5D7', ink: '#3B2119', muted: '#6A4B3F', accent: '#B0532D', accent2: '#D9A07A', head: 'Young Serif', headW: 400, track: -0.01, headK: 0.96, body: 'Karla', bodyW: 400, label: 'Karla', labelW: 700, labelTrack: 0.2, frame: 'none', divider: 'rule', pattern: 'arches', align: 'left', photo: 'arch', btn: 'pill' },
      coastal: { name: 'Coastal', bg: '#EAF2F6', ink: '#0F2E45', muted: '#3F5A6E', accent: '#1B6A96', head: 'Bricolage Grotesque', headW: 700, track: -0.03, headK: 1, body: 'Figtree', bodyW: 400, label: 'Figtree', labelW: 700, labelTrack: 0.16, frame: 'none', divider: 'waves', pattern: 'wavelines', align: 'left', photo: 'top', btn: 'pill' },
      neon: { name: 'Neon night', bg: '#0D0A1C', ink: '#FFFFFF', muted: '#CFC8E8', accent: '#FF4FAE', accent2: '#35E0E8', head: 'Unbounded', headW: 700, track: -0.02, headK: 0.86, body: 'Outfit', bodyW: 400, label: 'Outfit', labelW: 700, labelTrack: 0.2, frame: 'none', divider: 'none', pattern: 'neonglow', align: 'left', photo: 'inset', btn: 'pill' },
      japandi: { name: 'Japandi', bg: '#ECE6DB', ink: '#2E2A25', muted: '#655D53', accent: '#87573F', head: 'Newsreader', headW: 400, track: -0.01, headK: 1, body: 'Jost', bodyW: 300, label: 'Jost', labelW: 500, labelTrack: 0.3, frame: 'none', divider: 'rule', pattern: 'enso', align: 'left', photo: 'inset', btn: 'text' },
      varsity: { name: 'Varsity', bg: '#F7F3EB', ink: '#14213D', muted: '#3F4A63', accent: '#A51F2D', head: 'Roboto Slab', headW: 800, caps: 1, track: 0, headK: 0.9, body: 'Barlow', bodyW: 400, label: 'Barlow Condensed', labelW: 700, labelTrack: 0.16, frame: 'thickdouble', divider: 'star', pattern: 'none', align: 'center', photo: 'inset', btn: 'square' },
      retail: { name: 'Bold retail', bg: '#111111', ink: '#FFFFFF', muted: '#E2E2E2', accent: '#FFD400', head: 'Anton', headW: 400, caps: 1, track: 0.005, headK: 1.25, body: 'Roboto Condensed', bodyW: 400, label: 'Roboto Condensed', labelW: 700, labelTrack: 0.1, frame: 'none', divider: 'bar', pattern: 'none', align: 'left', photo: 'top', btn: 'square' },
      natural: { name: 'Natural kraft', bg: '#D8C3A0', ink: '#2D1F13', muted: '#4D3825', accent: '#2D1F13', head: 'Kalam', headW: 700, track: 0, headK: 1, body: 'Karla', bodyW: 400, label: 'Karla', labelW: 700, labelTrack: 0.2, frame: 'hair', divider: 'leaf', pattern: 'none', align: 'center', photo: 'circle', btn: 'outline' },
      classic: { name: 'Classic serif', bg: '#FFFFFF', ink: '#1B1B1B', muted: '#4F4F4F', accent: '#7A1F1F', head: 'Libre Baskerville', headW: 700, track: 0, headK: 0.86, body: 'Libre Baskerville', bodyW: 400, bodyK: 0.9, label: 'Libre Baskerville', labelW: 700, labelTrack: 0.16, frame: 'double', divider: 'diamond', pattern: 'none', align: 'center', photo: 'inset', btn: 'solid' }
    };
    var LUX = ['maison', 'grandhotel', 'members', 'horloger', 'degustation', 'emerald', 'atelier', 'noir', 'riviera', 'heritage'];

    /* The styles array: the maker's own first (the first stays the default), then the ten luxury looks, then the pack
       looks this maker wants (any id the maker already has is skipped, so existing ids keep their own drawing). */
    function styles(own, std, names) {
      var have = {}; own.forEach(function (s) { have[s.id] = 1; });
      names = names || {};
      return own.concat(LUX.filter(function (id) { return !have[id]; }).map(function (id) { return { id: id, name: names[id] || THEMES[id].name, group: 'luxury' }; }),
        std.filter(function (id) { return !have[id] && THEMES[id]; }).map(function (id) { return { id: id, name: names[id] || THEMES[id].name }; }));
    }
    function theme(id, C, accent) {
      var t = THEMES[id];
      if (!t) return null;
      t = Object.assign({ id: id, bodyK: 1, headK: 1, m: 1 }, t);
      /* "Your brand" (LE.makers.build sets M.activeBrand while a maker builds): the brand's palette and type roles. */
      if (M.activeBrand && M.brandTheme) { t = M.brandTheme(t, M.activeBrand); M.activeBrand.used = 1; }
      if (accent) t.accent = accent;
      var base = t.bg2 ? C.mix(t.bg, t.bg2, 0.5) : t.bg;
      t.dark = C.isDark(base);
      t.inkC = C.readable(base, [t.ink, t.dark ? '#FFFFFF' : '#16131C']);
      if (t.bg2) t.inkC = C.readable(t.bg, [C.readable(t.bg2, [t.ink])]);
      t.mutedC = C.readable(base, [t.muted, t.inkC]);
      if (t.bg2) t.mutedC = C.contrast(t.muted, t.bg) >= 4.5 && C.contrast(t.muted, t.bg2) >= 4.5 ? t.muted : t.inkC;
      t.accC = C.ensure(t.accent, base, 3);
      t.accText = C.ensure(t.accent, base, 4.5);
      if (t.bg2) t.accText = C.contrast(t.accent, t.bg) >= 4.5 && C.contrast(t.accent, t.bg2) >= 4.5 ? t.accent : t.inkC;
      return t;
    }
    function bgOf(t) { return t.bg2 ? { type: 'gradient', kind: 'linear', angle: 160, colors: [t.bg, t.bg2] } : t.bg; }
    function wrap(w, h, inner) { return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + r1(w) + ' ' + r1(h) + '">' + inner + '</svg>'; }
    function rectP(x, y, w, h) { return 'M' + r1(x) + ' ' + r1(y) + 'H' + r1(x + w) + 'V' + r1(y + h) + 'H' + r1(x) + 'Z'; }
    function st(c, sw, extra) { return ' fill="none" stroke="' + c + '" stroke-width="' + r1(Math.max(1, sw)) + '"' + (extra || ''); }
    /* Four mirrored copies of a corner drawn at the top left of a w × h box. */
    function corners(w, h, inner) {
      return '<g>' + inner + '</g><g transform="translate(' + r1(w) + ' 0) scale(-1 1)">' + inner + '</g><g transform="translate(0 ' + r1(h) + ') scale(1 -1)">' + inner + '</g><g transform="translate(' + r1(w) + ' ' + r1(h) + ') scale(-1 -1)">' + inner + '</g>';
    }
    function diamond(cx, cy, r, c) { return '<path d="M' + r1(cx) + ' ' + r1(cy - r) + 'L' + r1(cx + r) + ' ' + r1(cy) + 'L' + r1(cx) + ' ' + r1(cy + r) + 'L' + r1(cx - r) + ' ' + r1(cy) + 'Z" fill="' + c + '"/>'; }

    /* Frames inside a w × h box (the layer is the box). u: the maker's unit (about 1% of the short side). */
    function frameSvg(kind, w, h, c, u) {
      var s = '';
      if (kind === 'hair') s = '<path d="' + rectP(0.2 * u, 0.2 * u, w - 0.4 * u, h - 0.4 * u) + '"' + st(c, 0.16 * u) + '/>';
      else if (kind === 'double') s = '<path d="' + rectP(0.3 * u, 0.3 * u, w - 0.6 * u, h - 0.6 * u) + '"' + st(c, 0.5 * u) + '/><path d="' + rectP(1.4 * u, 1.4 * u, w - 2.8 * u, h - 2.8 * u) + '"' + st(c, 0.14 * u) + '/>';
      else if (kind === 'thick') s = '<path d="' + rectP(0.7 * u, 0.7 * u, w - 1.4 * u, h - 1.4 * u) + '"' + st(c, 1.4 * u) + '/>';
      else if (kind === 'thickdouble') s = '<path d="' + rectP(0.5 * u, 0.5 * u, w - u, h - u) + '"' + st(c, u) + '/><path d="' + rectP(1.9 * u, 1.9 * u, w - 3.8 * u, h - 3.8 * u) + '"' + st(c, 0.22 * u) + '/>';
      else if (kind === 'engraved') {
        var e = 2.6 * u;
        s = '<path d="' + rectP(0.25 * u, 0.25 * u, w - 0.5 * u, h - 0.5 * u) + '"' + st(c, 0.42 * u) + '/>' +
          '<path d="' + rectP(1.1 * u, 1.1 * u, w - 2.2 * u, h - 2.2 * u) + '"' + st(c, 0.13 * u) + '/>' +
          '<path d="' + rectP(e, e, w - 2 * e, h - 2 * e) + '"' + st(c, 0.13 * u, ' stroke-dasharray="' + r1(0.14 * u) + ' ' + r1(0.55 * u) + '" stroke-linecap="round"') + '/>' +
          corners(w, h, '<circle cx="' + r1(e) + '" cy="' + r1(e) + '" r="' + r1(0.9 * u) + '"' + st(c, 0.13 * u) + '/>' + diamond(e, e, 0.45 * u, c) +
            '<path d="M' + r1(e + 1.4 * u) + ' ' + r1(e) + 'H' + r1(e + 6 * u) + 'M' + r1(e) + ' ' + r1(e + 1.4 * u) + 'V' + r1(e + 6 * u) + '"' + st(c, 0.2 * u) + '/>');
      } else if (kind === 'deco') {
        var a = 1.6 * u, L1 = 9 * u;
        var step = '';
        for (var i = 0; i < 3; i++) { var o = a + i * 1.1 * u, len = L1 - i * 2.4 * u; step += '<path d="M' + r1(o) + ' ' + r1(o + len) + 'V' + r1(o) + 'H' + r1(o + len) + '"' + st(c, 0.16 * u) + '/>'; }
        s = '<path d="' + rectP(0.3 * u, 0.3 * u, w - 0.6 * u, h - 0.6 * u) + '"' + st(c, 0.3 * u) + '/>' +
          '<path d="' + rectP(a + 4.4 * u, a, w - 2 * a - 8.8 * u, 0) + 'M' + r1(a) + ' ' + r1(a + 4.4 * u) + 'V' + r1(h - a - 4.4 * u) + 'M' + r1(w - a) + ' ' + r1(a + 4.4 * u) + 'V' + r1(h - a - 4.4 * u) + 'M' + r1(a + 4.4 * u) + ' ' + r1(h - a) + 'H' + r1(w - a - 4.4 * u) + '"' + st(c, 0.12 * u) + '/>' +
          corners(w, h, step + diamond(a + 3.3 * u, a + 3.3 * u, 0.55 * u, c));
      } else if (kind === 'corners') {
        var b = 0.6 * u, l2 = 10 * u;
        s = corners(w, h, '<path d="M' + r1(b) + ' ' + r1(b + l2) + 'V' + r1(b) + 'H' + r1(b + l2) + '"' + st(c, 0.32 * u) + '/><path d="M' + r1(b + 1.2 * u) + ' ' + r1(b + l2 * 0.7) + 'V' + r1(b + 1.2 * u) + 'H' + r1(b + l2 * 0.7) + '"' + st(c, 0.13 * u) + '/>');
      } else if (kind === 'notch') {
        var n = 4.2 * u;
        var p = function (k) { return 'M' + r1(k + n) + ' ' + r1(k) + 'H' + r1(w - k - n) + 'A' + r1(n) + ' ' + r1(n) + ' 0 0 0 ' + r1(w - k) + ' ' + r1(k + n) + 'V' + r1(h - k - n) + 'A' + r1(n) + ' ' + r1(n) + ' 0 0 0 ' + r1(w - k - n) + ' ' + r1(h - k) + 'H' + r1(k + n) + 'A' + r1(n) + ' ' + r1(n) + ' 0 0 0 ' + r1(k) + ' ' + r1(h - k - n) + 'V' + r1(k + n) + 'A' + r1(n) + ' ' + r1(n) + ' 0 0 0 ' + r1(k + n) + ' ' + r1(k) + 'Z'; };
        s = '<path d="' + p(0.3 * u) + '"' + st(c, 0.3 * u) + '/><path d="' + p(1.3 * u) + '"' + st(c, 0.12 * u) + '/>';
      }
      return s ? wrap(w, h, s) : '';
    }
    function frame(env, kind, box, c, u) {
      var mk = frameSvg(kind, box.w, box.h, c, u);
      return mk ? env.svg({ id: 'frame', name: 'Border', x: box.x, y: box.y, w: box.w, h: box.h, markup: mk }) : null;
    }
    /* Dividers: { layer } centred in width w at y (or left-aligned when align is left). */
    function dividerSvg(kind, w, c, u, left) {
      var h = 3 * u, cy = h / 2, cx = left ? 0 : w / 2, s = '';
      var line = function (x1, x2, sw) { return '<path d="M' + r1(x1) + ' ' + r1(cy) + 'H' + r1(x2) + '"' + st(c, sw || 0.14 * u) + '/>'; };
      if (kind === 'rule') s = left ? line(0, w) : line(cx - w / 2, cx + w / 2);
      else if (kind === 'bar') { var bw = Math.min(w, 12 * u); s = '<rect x="' + r1(left ? 0 : cx - bw / 2) + '" y="' + r1(cy - 0.45 * u) + '" width="' + r1(bw) + '" height="' + r1(0.9 * u) + '" fill="' + c + '"/>'; }
      else if (kind === 'diamond') s = line(cx - w / 2, cx - 1.6 * u) + line(cx + 1.6 * u, cx + w / 2) + diamond(cx, cy, 0.8 * u, c) + '<circle cx="' + r1(cx) + '" cy="' + r1(cy) + '" r="' + r1(1.2 * u) + '"' + st(c, 0.1 * u) + '/>';
      else if (kind === 'dots') s = [-1.6, 0, 1.6].map(function (d) { return '<circle cx="' + r1(cx + d * u) + '" cy="' + r1(cy) + '" r="' + r1((d ? 0.3 : 0.45) * u) + '" fill="' + c + '"/>'; }).join('') + line(cx - w / 2, cx - 3 * u) + line(cx + 3 * u, cx + w / 2);
      else if (kind === 'star') { var R = 1.2 * u, r = 0.32 * u, d = ''; for (var i = 0; i < 8; i++) { var an = Math.PI * i / 4 - Math.PI / 2, q = i % 2 ? r : R; d += (i ? 'L' : 'M') + r1(cx + q * Math.cos(an)) + ' ' + r1(cy + q * Math.sin(an)); } s = line(cx - w / 2, cx - 2.4 * u) + line(cx + 2.4 * u, cx + w / 2) + '<path d="' + d + 'Z" fill="' + c + '"/>'; }
      else if (kind === 'fan') { var f = ''; for (var k = 0; k <= 6; k++) { var a2 = Math.PI + Math.PI * k / 6; f += 'M' + r1(cx) + ' ' + r1(cy + 1.1 * u) + 'L' + r1(cx + 2.4 * u * Math.cos(a2)) + ' ' + r1(cy + 1.1 * u + 2.4 * u * Math.sin(a2)); } s = '<path d="' + f + '"' + st(c, 0.12 * u) + '/>' + line(cx - w / 2, cx - 3.2 * u) + line(cx + 3.2 * u, cx + w / 2) + diamond(cx, cy + 1.1 * u, 0.4 * u, c); }
      else if (kind === 'flourish') {
        var sw = function (sg) { return 'M' + r1(cx + sg * 1.6 * u) + ' ' + r1(cy) + 'C' + r1(cx + sg * 4 * u) + ' ' + r1(cy - 1.3 * u) + ' ' + r1(cx + sg * 6 * u) + ' ' + r1(cy + 1.3 * u) + ' ' + r1(cx + sg * 8.5 * u) + ' ' + r1(cy) + 'S' + r1(cx + sg * 12 * u) + ' ' + r1(cy - 0.6 * u) + ' ' + r1(cx + sg * Math.min(w / 2, 16 * u)) + ' ' + r1(cy); };
        s = '<path d="' + sw(1) + sw(-1) + '"' + st(c, 0.16 * u, ' stroke-linecap="round"') + '/>' + diamond(cx, cy, 0.7 * u, c);
      } else if (kind === 'waves') { var wv = 'M' + r1(cx - Math.min(w / 2, 9 * u)) + ' ' + r1(cy); var x0 = cx - Math.min(w / 2, 9 * u), n2 = Math.round(Math.min(w, 18 * u) / (2 * u)); for (var j = 0; j < n2; j++) wv += 'q' + r1(0.5 * u) + ' ' + r1((j % 2 ? 1 : -1) * 1.1 * u) + ' ' + r1(u) + ' 0t' + r1(u) + ' 0'; s = '<path d="' + wv + '"' + st(c, 0.18 * u, ' stroke-linecap="round"') + '/>'; if (left) s = '<g transform="translate(' + r1(-x0) + ' 0)">' + s + '</g>'; }
      else if (kind === 'leaf') { var lf = leaf(cx, cy, 2.2 * u, 0.9 * u, 0, c) + leaf(cx - 2.2 * u, cy, 1.6 * u, 0.7 * u, 200, c) + leaf(cx + 2.2 * u, cy, 1.6 * u, 0.7 * u, -20, c); s = line(cx - w / 2, cx - 4.2 * u) + line(cx + 4.2 * u, cx + w / 2) + lf; }
      return s ? { markup: wrap(w, h, s), h: h } : null;
    }
    function leaf(x, y, l, wd, rot, c, op) { return '<path d="M0 0C' + r1(l * 0.3) + ' ' + r1(-wd) + ' ' + r1(l * 0.75) + ' ' + r1(-wd) + ' ' + r1(l) + ' 0C' + r1(l * 0.75) + ' ' + r1(wd) + ' ' + r1(l * 0.3) + ' ' + r1(wd) + ' 0 0Z" fill="' + c + '"' + (op ? ' opacity="' + op + '"' : '') + ' transform="translate(' + r1(x) + ' ' + r1(y) + ') rotate(' + r1(rot) + ')"/>'; }
    function divider(env, kind, x, y, w, c, u, left) {
      var d = dividerSvg(kind, w, c, u, left);
      return d ? env.svg({ id: 'divider', name: 'Divider', x: x, y: y, w: w, h: d.h, markup: d.markup }) : null;
    }
    /* A laurel wreath (open at the top) as one graphic, w × w. */
    function laurelSvg(w, c) {
      var R = w * 0.4, cx = w / 2, cy = w / 2, side = '', rad = Math.PI / 180;
      var p = function (deg) { return r1(cx + R * Math.cos(deg * rad)) + ' ' + r1(cy + R * Math.sin(deg * rad)); };
      side += '<path d="M' + p(96) + 'A' + r1(R) + ' ' + r1(R) + ' 0 0 1 ' + p(244) + '"' + st(c, w * 0.012) + '/>';
      for (var i = 0; i < 9; i++) {
        var f = 104 + i * 16, x = cx + R * Math.cos(f * rad), y = cy + R * Math.sin(f * rad), sc = 1 - i * 0.035;
        side += leaf(x, y, w * 0.12 * sc, w * 0.036 * sc, f + 90 - 38, c) + leaf(x, y, w * 0.11 * sc, w * 0.034 * sc, f + 90 + 32, c);
      }
      side += leaf(cx + R * Math.cos(246 * rad), cy + R * Math.sin(246 * rad), w * 0.1, w * 0.032, 246 + 90, c);
      return wrap(w, w, '<g>' + side + '</g><g transform="translate(' + r1(w) + ' 0) scale(-1 1)">' + side + '</g>');
    }
    /* Background patterns for a box, kept off nothing: they sit under everything at low strength. */
    function pattern(env, t, box, u, rnd, avoid) {
      var k = t.pattern, w = box.w, h = box.h, c = t.accC, s = '', L = [];
      var dark = t.dark;
      if (k === 'guilloche') {
        /* A rosette like an engine-turned dial, centred on the box. */
        var cx = w / 2, cy = h * 0.5, Rr = Math.min(w, h) * 0.46;
        for (var ring = 0; ring < 2; ring++) {
          var R = Rr * (1 - ring * 0.32), r = R * 0.22, d = R * 0.3, pts = '';
          for (var i = 0; i <= 720; i++) { var a = i / 720 * Math.PI * 2 * 11; var x = (R - r) * Math.cos(a) + d * Math.cos((R - r) / r * a), y = (R - r) * Math.sin(a) - d * Math.sin((R - r) / r * a); pts += (i ? 'L' : 'M') + r1(cx + x * 0.86) + ' ' + r1(cy + y * 0.86); }
          s += '<path d="' + pts + '"' + st(c, 0.08 * u) + ' opacity="0.22"/>';
        }
      } else if (k === 'rays') {
        var ox = w / 2, oy = h * 1.02, n = 36;
        for (var j = 0; j < n; j++) { var a1 = Math.PI + Math.PI * j / n, a2 = a1 + Math.PI / n / 2, RR = Math.max(w, h) * 1.4; s += '<path d="M' + r1(ox) + ' ' + r1(oy) + 'L' + r1(ox + RR * Math.cos(a1)) + ' ' + r1(oy + RR * Math.sin(a1)) + 'L' + r1(ox + RR * Math.cos(a2)) + ' ' + r1(oy + RR * Math.sin(a2)) + 'Z" fill="' + c + '" opacity="' + (dark ? 0.07 : 0.08) + '"/>'; }
      } else if (k === 'pinstripe') {
        for (var px = 1.4 * u; px < w; px += 1.4 * u) s += 'M' + r1(px) + ' 0V' + r1(h);
        s = '<path d="' + s + '"' + st(c, 0.06 * u) + ' opacity="0.16"/>';
      } else if (k === 'dots') {
        var g = 3 * u;
        for (var dx = g; dx < w; dx += g) for (var dy = g; dy < h; dy += g) s += '<circle cx="' + r1(dx) + '" cy="' + r1(dy) + '" r="' + r1(0.16 * u) + '"/>';
        s = '<g fill="' + t.inkC + '" opacity="0.28">' + s + '</g>';
      } else if (k === 'leaves') {
        var sprig = function (x, y, rot, sc) {
          var o = '<g transform="translate(' + r1(x) + ' ' + r1(y) + ') rotate(' + rot + ') scale(' + sc + ')"><path d="M0 0C' + r1(8 * u) + ' ' + r1(-4 * u) + ' ' + r1(16 * u) + ' ' + r1(-4 * u) + ' ' + r1(24 * u) + ' ' + r1(-12 * u) + '"' + st(c, 0.3 * u) + '/>';
          for (var q = 0; q < 6; q++) { var lx = 4 * u + q * 3.4 * u, ly = -q * 1.5 * u - 0.6 * u; o += leaf(lx, ly, 4.6 * u, 1.5 * u, -70 + q * 4, c) + leaf(lx, ly, 4.2 * u, 1.4 * u, 30 - q * 6, c); }
          return o + '</g>';
        };
        s = '<g opacity="0.55">' + sprig(-2 * u, h - 6 * u, -18, 1.1) + sprig(w + 2 * u, 8 * u, 160, 0.95) + '</g>';
      } else if (k === 'sunstripes') {
        /* Seventies rainbow arcs in the top right corner. */
        var cols = [t.accent3 || c, t.accent2 || c, t.accent];
        cols.forEach(function (col, i2) { var rr = (34 - i2 * 7) * u; s += '<path d="M' + r1(w) + ' ' + r1(rr) + 'A' + r1(rr) + ' ' + r1(rr) + ' 0 0 1 ' + r1(w - rr) + ' 0L' + r1(w) + ' 0Z" fill="' + col + '"/>'; });
        s += '<path d="M' + r1(w) + ' ' + r1(13 * u) + 'A' + r1(13 * u) + ' ' + r1(13 * u) + ' 0 0 1 ' + r1(w - 13 * u) + ' 0L' + r1(w) + ' 0Z" fill="' + t.bg + '"/>';
      } else if (k === 'geo') {
        var gs = Math.min(w, h);
        s = '<circle cx="' + r1(w - gs * 0.1) + '" cy="' + r1(gs * 0.1) + '" r="' + r1(gs * 0.2) + '" fill="' + t.accent3 + '"/>' +
          '<rect x="' + r1(w - gs * 0.3) + '" y="' + r1(gs * 0.22) + '" width="' + r1(gs * 0.12) + '" height="' + r1(gs * 0.12) + '" fill="' + t.accent2 + '"/>' +
          '<path d="M' + r1(w - gs * 0.06) + ' ' + r1(gs * 0.3) + 'A' + r1(gs * 0.06) + ' ' + r1(gs * 0.06) + ' 0 0 0 ' + r1(w - gs * 0.06) + ' ' + r1(gs * 0.42) + 'Z" fill="' + t.accent + '"/>';
      } else if (k === 'arches') {
        var aw = Math.min(w, h) * 0.22, ax = w - aw - 2 * u, base = aw * 1.15 + 2 * u;
        for (var m = 0; m < 4; m++) { var ww = aw - m * aw * 0.22, x1 = ax + (aw - ww) / 2, top = base - aw * 1.15 + (aw - ww) * 0.6; s += '<path d="M' + r1(x1) + ' ' + r1(base) + 'V' + r1(top + ww / 2) + 'A' + r1(ww / 2) + ' ' + r1(ww / 2) + ' 0 0 1 ' + r1(x1 + ww) + ' ' + r1(top + ww / 2) + 'V' + r1(base) + 'Z" fill="' + (m % 2 ? t.bg : (m ? (t.accent2 || c) : c)) + '"/>'; }
      } else if (k === 'wavelines') {
        for (var wl = 0; wl < 5; wl++) { var yy = h - (3 + wl * 2.2) * u, pth = 'M0 ' + r1(yy); for (var wx = 0; wx < w; wx += 6 * u) pth += 'q' + r1(1.5 * u) + ' ' + r1(-1.1 * u) + ' ' + r1(3 * u) + ' 0t' + r1(3 * u) + ' 0'; s += '<path d="' + pth + '"' + st(c, 0.22 * u) + ' opacity="' + (0.5 - wl * 0.08) + '"/>'; }
      } else if (k === 'enso') {
        var er = Math.min(w, h) * 0.32;
        s = '<circle cx="' + r1(w - er * 0.35) + '" cy="' + r1(er * 0.55) + '" r="' + r1(er) + '"' + st(c, 0.45 * u, ' stroke-dasharray="' + r1(er * 5.4) + ' ' + r1(er * 0.9) + '" stroke-linecap="round"') + ' opacity="0.35"/>';
      } else if (k === 'awning') {
        var sh = 4 * u;
        for (var ax2 = 0; ax2 < w; ax2 += 2 * 3 * u) s += '<rect x="' + r1(ax2) + '" y="0" width="' + r1(3 * u) + '" height="' + r1(sh) + '" fill="' + c + '"/>';
        s += '<rect x="0" y="' + r1(sh) + '" width="' + r1(w) + '" height="' + r1(0.3 * u) + '" fill="' + c + '"/>';
      } else if (k === 'swissbar') {
        s = '<rect x="0" y="0" width="' + r1(w) + '" height="' + r1(1.6 * u) + '" fill="' + t.accent + '"/>';
      } else if (k === 'band') {
        s = '<rect x="0" y="0" width="' + r1(w) + '" height="' + r1(2 * u) + '" fill="' + t.ink + '"/><rect x="0" y="' + r1(2 * u) + '" width="' + r1(w * 0.3) + '" height="' + r1(0.8 * u) + '" fill="' + t.accent + '"/>';
      } else if (k === 'blobs' || k === 'softblobs' || k === 'glow' || k === 'neonglow') {
        var cl = k === 'neonglow' ? [t.accent, t.accent2] : k === 'glow' ? [t.accent, '#7B5CFF'] : [t.accent, t.accent2, t.accent3];
        var spots = k === 'blobs' ? [[1.0, 0.0, 0.55], [-0.03, 0.56, 0.24], [1.02, 0.66, 0.2]] : [[0.92, 0.06, 0.42], [0.04, 0.96, 0.5], [0.96, 0.7, 0.26]];
        spots.forEach(function (sp, i3) {
          var dd = Math.min(w, h) * sp[2] * (k === 'blobs' ? 0.8 : 1.4), col = cl[i3 % cl.length];
          L.push(env.ellipse({ id: 'glow-' + (i3 + 1), name: 'Soft colour', x: box.x + w * sp[0] - dd / 2, y: box.y + h * sp[1] - dd / 2, w: dd, h: dd,
            fill: k === 'blobs' ? col : { type: 'radial', colors: [env.color.rgba(col, k === 'softblobs' ? 0.55 : 0.5), env.color.rgba(col, 0)] }, opacity: k === 'blobs' ? 0.9 : 1 }));
        });
        /* keep them on the page: a shape partly off the page is fine, wholly off is not */
        return L;
      }
      if (!s) return L;
      L.push(env.svg({ id: 'pattern', name: 'Pattern', x: box.x, y: box.y, w: w, h: h, markup: wrap(w, h, s) }));
      return L;
    }
    function crest(env, t, x, y, d) {
      return env.svg({ id: 'crest', name: 'Laurel', x: x, y: y, w: d, h: d, markup: laurelSvg(d, t.accC) });
    }
    /* A monogram roundel: hairline rings and the initials. */
    function monogram(env, t, text, x, y, d) {
      var mk = wrap(d, d, '<circle cx="' + r1(d / 2) + '" cy="' + r1(d / 2) + '" r="' + r1(d * 0.48) + '"' + st(t.accC, d * 0.012) + '/><circle cx="' + r1(d / 2) + '" cy="' + r1(d / 2) + '" r="' + r1(d * 0.43) + '"' + st(t.accC, d * 0.006) + '/>');
      var L = [env.svg({ id: 'monogram-ring', name: 'Monogram ring', x: x, y: y, w: d, h: d, markup: mk })];
      if (text) L.push(env.text({ id: 'monogram', name: 'Monogram', text: text, x: x + d * 0.14, y: y, w: d * 0.72, h: d, valign: 'middle', font: t.lux ? 'Cormorant Garamond' : t.head, weight: 600, italic: !!t.lux, size: d * 0.38, min: d * 0.2, maxLines: 1, align: 'center', color: t.accText }));
      return L;
    }
    /* A photo in the theme's treatment inside box. Returns layers (the photo, plus a hairline where it suits). */
    function photo(env, t, src, box, label, opts) {
      opts = opts || {};
      var mode = opts.mode || t.photo, L = [], u = opts.u || box.w / 60;
      var spec = { id: opts.id || 'photo', name: 'Photo', src: src, x: box.x, y: box.y, w: box.w, h: box.h, label: label || 'Add a photo' };
      if (mode === 'arch') { var w = box.w, h = box.h; spec.maskPath = 'M0 ' + r1(h) + 'L0 ' + r1(w / 2) + 'A' + r1(w / 2) + ' ' + r1(w / 2) + ' 0 0 1 ' + r1(w) + ' ' + r1(w / 2) + 'L' + r1(w) + ' ' + r1(h) + 'Z'; }
      else if (mode === 'oval' || mode === 'circle') spec.mask = 'ellipse';
      else if (t.btn === 'pill' && mode !== 'full' && mode !== 'top') spec.radius = 2 * u;
      L.push(env.photo(spec));
      if (t.lux && (mode === 'oval' || mode === 'circle' || mode === 'arch') && opts.ring !== false) {
        var g = 1.2 * u, bw = box.w + 2 * g, bh = box.h + 2 * g, ring;
        if (mode === 'arch') ring = 'M' + r1(0.5) + ' ' + r1(bh) + 'V' + r1(bw / 2) + 'A' + r1(bw / 2 - 0.5) + ' ' + r1(bw / 2 - 0.5) + ' 0 0 1 ' + r1(bw - 0.5) + ' ' + r1(bw / 2) + 'V' + r1(bh);
        var mk = mode === 'arch' ? wrap(bw, bh, '<path d="' + ring + '"' + st(t.accC, 0.16 * u) + '/>') : wrap(bw, bh, '<ellipse cx="' + r1(bw / 2) + '" cy="' + r1(bh / 2) + '" rx="' + r1(bw / 2 - 1) + '" ry="' + r1(bh / 2 - 1) + '"' + st(t.accC, 0.16 * u) + '/>');
        L.push(env.svg({ id: 'photo-ring', name: 'Photo hairline', x: box.x - g, y: box.y - g, w: bw, h: bh, markup: mk }));
      } else if (t.lux && mode === 'inset' && opts.ring !== false) {
        var g2 = 1.2 * u;
        L.push(env.rect({ id: 'photo-ring', name: 'Photo hairline', x: box.x - g2, y: box.y - g2, w: box.w + 2 * g2, h: box.h + 2 * g2, fill: { type: 'none' }, stroke: { width: Math.max(1, 0.14 * u), color: t.accC } }));
      }
      return L;
    }
    /* Text specs in the theme's voice. */
    function headSpec(t, o) {
      return Object.assign({ font: t.head, weight: t.headW, italic: !!t.italic, uppercase: !!t.caps, tracking: t.track || 0, lineHeight: t.script ? 1.12 : t.caps ? 1.04 : 1.06, color: t.inkC }, o || {});
    }
    function labelSpec(t, o) {
      return Object.assign({ font: t.label, weight: t.labelW, uppercase: true, tracking: t.labelTrack, color: t.accText, maxLines: 2 }, o || {});
    }
    function bodySpec(t, o) {
      return Object.assign({ font: t.body, weight: t.bodyW || 400, lineHeight: 1.4, color: t.inkC }, o || {});
    }
    /* A call to action in the theme's button style. Returns layers at (x, y) with width up to w; .h on the array. */
    function button(env, t, text, x, y, w, size, align, u) {
      var C = env.color, L = [], f = env.fit({ text: text, font: t.label, weight: t.labelW, size: size, min: size * 0.7, maxLines: 1, uppercase: true, tracking: t.labelTrack * 0.6, w: w - 6 * u });
      var bw = Math.min(w, f.textWidth + 9 * u), bh = size * 2.5, bx = align === 'center' ? x + (w - bw) / 2 : x;
      var fill = t.btn === 'solid' || t.btn === 'pill' || t.btn === 'square' ? t.accC : null;
      if (t.id === 'brutalist') fill = t.hi;
      var onFill = fill ? C.readable(fill, [t.dark ? t.bg : '#FFFFFF', '#16131C', '#FFFFFF']) : t.accText;
      if (fill && C.contrast(onFill, fill) < 4.5) fill = C.ensure(fill, onFill, 4.6);
      if (t.btn === 'text') {
        var tl = env.text({ id: 'cta', name: 'Call to action', text: text, x: bx, y: y, w: bw, font: t.label, weight: t.labelW, size: size, min: size * 0.7, maxLines: 1, uppercase: true, tracking: t.labelTrack * 0.6, align: 'center', color: t.accText });
        L.push(tl, env.line({ id: 'cta-rule', name: 'Underline', x: bx + bw * 0.3, y: tl.y + tl.h + 0.8 * u, w: bw * 0.4, width: Math.max(1, 0.14 * u), color: t.accC }));
        L.h = tl.h + 1.2 * u;
        return L;
      }
      L.push(env.rect({ id: 'cta-bg', name: 'Button', x: bx, y: y, w: bw, h: bh, radius: t.btn === 'pill' ? bh / 2 : 0, fill: fill || { type: 'none' }, stroke: fill ? null : { width: Math.max(1, 0.16 * u), color: t.accC } }));
      L.push(env.text({ id: 'cta', name: 'Call to action', text: text, x: bx + 3 * u, y: y, w: bw - 6 * u, h: bh, valign: 'middle', font: t.label, weight: t.labelW, size: size, min: size * 0.7, maxLines: 1, uppercase: true, tracking: t.labelTrack * 0.6, align: 'center', color: onFill }));
      L.h = bh;
      return L;
    }
    return { THEMES: THEMES, LUX: LUX, styles: styles, theme: theme, bgOf: bgOf, frame: frame, frameSvg: frameSvg, divider: divider, dividerSvg: dividerSvg,
      pattern: pattern, crest: crest, laurelSvg: laurelSvg, monogram: monogram, photo: photo, headSpec: headSpec, labelSpec: labelSpec, bodySpec: bodySpec, button: button, wrap: wrap };
  })();
  M.lux = M.lux || LUXPACK;
  /* Makers that use the pack register once it exists (see whenLux in those files). */
  (M.luxWait || []).splice(0).forEach(function (f) { f(); });

  /* The pack looks: one composition per photo treatment, centred (luxury) or on a left edge (grid styles). */
  function buildPack(v, env, K, t) {
    var X = M.lux, W = env.W, H = env.H, C = env.color, u = W / 100, L = [], page = env.page(X.bgOf(t));
    var centre = t.align === 'center', al = centre ? 'center' : 'left';
    var m = (centre ? 10.5 : 8) * u * (t.m || 1), fr = t.frame !== 'none' ? (t.lux ? 4 : 3.2) * u : 0;
    if (t.pattern === 'awning') { fr = 6.5 * u; m += 2 * u; }
    if (t.frame === 'thick' || t.frame === 'thickdouble') fr = 3 * u;
    L = L.concat(X.pattern(env, t, { x: 0, y: 0, w: W, h: H }, u, env.random));
    var top = m, mode = v.photo ? t.photo : 'none';
    if (mode === 'full' || mode === 'top') {
      var ph = Math.round(H * (mode === 'full' ? 0.4 : 0.36));
      L.push(env.photo({ id: 'photo', name: 'Photo', src: v.photo, x: 0, y: 0, w: W, h: ph, label: 'Your photo' }));
      if (mode === 'full') L.push(env.rect({ id: 'scrim', name: 'Shade', x: 0, y: ph * 0.55, w: W, h: ph * 0.45 + 1, fill: { type: 'linear', angle: 90, colors: [C.rgba(t.bg, 0), C.rgba(t.bg, 0.6), t.bg] } }));
      else if (t.pattern === 'band' || t.id === 'retail') L.push(env.rect({ id: 'photo-rule', name: 'Accent line', x: 0, y: ph, w: W, h: 1.2 * u, fill: t.accC }));
      top = ph + (mode === 'full' ? (fr ? 7 : 3) * u : 6 * u);
    } else if (mode === 'side') {
      var sw = Math.round(W * 0.42), sh = Math.round(H * 0.46);
      L.push(env.photo({ id: 'photo', name: 'Photo', src: v.photo, x: W - sw, y: 0, w: sw, h: sh, label: 'Your photo' }));
    }
    var frameLayer = fr ? X.frame(env, t.frame, { x: fr, y: fr, w: W - 2 * fr, h: H - 2 * fr }, t.accC, u) : null;
    if (frameLayer && mode !== 'full' && mode !== 'top') L.push(frameLayer);
    var box = { x: m, y: Math.max(top, m), w: W - 2 * m, h: H - Math.max(top, m) - m };
    var qr = v.link ? K.link(v.link) : '', q = qr ? (centre ? 17 : 21) * u : 0;
    if (qr.length > 160) env.warn('input', 'This link is long, so the code is dense and harder to scan from paper. A shorter link works better.', 'link');
    var bk = t.bodyK || 1;

    /* The footer, laid out from y = 0, moved to the bottom of the box afterwards. */
    function footer() {
      var out = [], yy = 0, cols = [['When', v.when, 'when'], ['Where', v.where, 'where']].filter(function (r) { return r[1]; });
      function col(r, x, w, a) {
        var lab = env.text(X.labelSpec(t, { id: r[2] + '-label', name: r[0] + ' label', text: r[0], x: x, y: 0, w: w, size: 2 * u, min: 1.6 * u, maxLines: 1, align: a }));
        var val = env.text(X.bodySpec(t, { id: r[2], name: r[0], text: r[1], x: x, y: lab.h + 0.8 * u, w: w, size: 3.4 * u * bk, min: 2.3 * u, maxLines: 3, lineHeight: 1.25, align: a, weight: t.lux ? (t.bodyW || 400) : 700, balance: a === 'center' }));
        return [lab, val];
      }
      var rowH = 0;
      if (centre) {
        /* When | Where in two columns with a hairline between, then a lockup: the code, and the call to action and
           contact line beside it, centred as one group (or centred alone without a code). */
        var n = cols.length, gap = 6 * u, cw = n === 2 ? (box.w - gap) / 2 : box.w;
        cols.forEach(function (r, i) { var c = col(r, box.x + i * (cw + gap), cw, 'center'); out = out.concat(c); rowH = Math.max(rowH, c[1].y + c[1].h); });
        if (n === 2) out.push(env.rect({ id: 'foot-rule', name: 'Column rule', x: box.x + box.w / 2 - Math.max(1, 0.07 * u), y: 0, w: Math.max(1, 0.14 * u), h: rowH, fill: t.accC }));
        yy = rowH + (rowH ? 5 * u : 0);
        if (qr) {
          var tw0 = Math.min(box.w - q - 4 * u, 52 * u), blk = [], by0 = 0;
          if (v.cta) { var bq = X.button(env, t, v.cta, 0, 0, tw0, 2.5 * u, 'left', u); blk = blk.concat(bq); by0 = bq.h + 2.4 * u; }
          if (v.contact) { var cq = env.text(X.bodySpec(t, { id: 'contact', name: 'Contact line', text: v.contact, x: 0, y: by0, w: tw0, size: 2.5 * u * bk, min: 1.8 * u, maxLines: 3, lineHeight: 1.3, color: t.mutedC })); blk.push(cq); by0 = cq.y + cq.h; }
          var cap = env.text(X.labelSpec(t, { id: 'qr-caption', name: 'Code caption', text: 'Scan for details', x: 0, y: by0 + (by0 ? 1.6 * u : 0), w: tw0, size: 1.7 * u, min: 1.4 * u, maxLines: 1, color: t.mutedC }));
          blk.push(cap); by0 = cap.y + cap.h;
          var bw0 = Math.max.apply(null, blk.map(function (l) { return l.x + l.w; })), gw = q + 4 * u + bw0, gx = box.x + (box.w - gw) / 2, rh = Math.max(q, by0), ty = yy + (rh - by0) / 2;
          out = out.concat(K.qrTile(env, qr, gx, yy + (rh - q) / 2, q, { stroke: C.contrast('#FFFFFF', t.bg) < 1.4 ? C.mix(t.bg, t.inkC, 0.25) : null }));
          blk.forEach(function (l) { l.x += gx + q + 4 * u; l.y += ty; out.push(l); });
          return { rows: out, h: yy + rh };
        }
        if (v.cta) { var b = X.button(env, t, v.cta, box.x, yy, box.w, 2.6 * u, 'center', u); out = out.concat(b); yy += b.h + 3.4 * u; }
        if (v.contact) { var cl = env.text(X.bodySpec(t, { id: 'contact', name: 'Contact line', text: v.contact, x: box.x, y: yy, w: box.w, size: 2.6 * u * bk, min: 1.9 * u, maxLines: 2, lineHeight: 1.3, align: 'center', color: t.mutedC })); out.push(cl); yy = cl.y + cl.h; }
        else if (v.cta) yy -= 3.4 * u;
        else yy -= rowH ? 5 * u : 0;
        return { rows: out, h: Math.max(0, yy) };
      }
      var tw = qr ? box.w - q - 5 * u : box.w;
      cols.forEach(function (r) { var c = col(r, box.x, tw, 'left'); c.forEach(function (l) { l.y += yy; }); out = out.concat(c); yy = c[1].y + c[1].h + 2.4 * u; });
      if (v.cta) { yy += 0.6 * u; var b2 = X.button(env, t, v.cta, box.x, yy, tw, 2.8 * u, 'left', u); out = out.concat(b2); yy += b2.h + 2.6 * u; }
      if (v.contact) { var cl2 = env.text(X.bodySpec(t, { id: 'contact', name: 'Contact line', text: v.contact, x: box.x, y: yy, w: tw, size: 2.6 * u * bk, min: 1.9 * u, maxLines: 2, lineHeight: 1.3, color: t.mutedC })); out.push(cl2); yy = cl2.y + cl2.h; }
      yy = Math.max(yy, qr ? q + 4 * u : 0);
      if (qr) {
        out = out.concat(K.qrTile(env, qr, box.x + box.w - q, yy - q - 3.6 * u, q, { stroke: C.contrast('#FFFFFF', t.bg) < 1.4 ? C.mix(t.bg, t.inkC, 0.25) : null }));
        out.push(env.text(X.labelSpec(t, { id: 'qr-caption', name: 'Code caption', text: 'Scan for details', x: box.x + box.w - q - 4 * u, y: yy - 2.4 * u, w: q + 4 * u, size: 1.8 * u, min: 1.5 * u, maxLines: 1, align: 'right', color: t.mutedC })));
      }
      return { rows: out, h: yy };
    }
    var F = footer(), by = box.y + box.h;
    F.rows.forEach(function (l) { l.y += by - F.h; });
    var points = (v.points || []).filter(Boolean).slice(0, 3);
    var shaped = mode === 'arch' || mode === 'oval' || mode === 'circle' || mode === 'inset';
    var hs = (t.script ? 14 : t.caps ? (t.lux ? 10 : centre ? 9 : 10.5) : centre ? 11 : 12.5) * u * (t.headK || 1);
    var items = [];
    if (shaped) {
      var pw = mode === 'inset' ? box.w * (centre ? 0.82 : 1) : box.w * (mode === 'circle' ? 0.46 : 0.5), phh = mode === 'inset' ? H * (points.length ? 0.22 : 0.27) : mode === 'circle' ? pw : pw * 1.22;
      items.push({ h: phh, gap: 6 * u, make: function (x, y, w, h, s) { var ww = mode === 'inset' ? pw : h / (mode === 'circle' ? 1 : 1.22); return X.photo(env, t, v.photo, { x: centre ? x + (w - ww) / 2 : x, y: y, w: ww, h: h }, 'Your photo', { u: u }); } });
    } else if (!v.photo || mode === 'none') {
      if (t.crest) items.push({ h: 15 * u, gap: 3 * u, make: function (x, y, w, h) { return X.crest(env, t, centre ? x + (w - h) / 2 : x, y, h); } });
      else if (t.monogram) items.push({ h: 13 * u, gap: 5 * u, make: function (x, y, w, h) { return X.monogram(env, t, K.initials(v.headline, 2), centre ? x + (w - h) / 2 : x, y, h); } });
    }
    items.push(X.headSpec(t, { id: 'headline', name: 'Headline', text: v.headline, size: hs, min: 4.5 * u, maxLines: mode === 'side' ? 4 : 3, gap: 3.4 * u, w: mode === 'side' ? box.w * 0.56 : box.w, balance: centre, input: 'headline' }));
    if (t.divider !== 'none') items.push({ h: 3 * u, fixed: false, gap: 3.4 * u, make: function (x, y, w, h) { var dw = centre ? Math.min(w, 34 * u) : Math.min(w, 26 * u); return X.divider(env, t.divider, centre ? x + (w - dw) / 2 : x, y, dw, t.accC, u * h / (3 * u), !centre); } });
    if (v.subline) items.push(X.bodySpec(t, { id: 'subline', name: 'Line under the headline', text: v.subline, italic: !!(t.lux && (t.subItalic || t.body === 'Cormorant Garamond' || t.body === 'EB Garamond' || t.body === 'Lora')), size: 4 * u * bk, min: 2.6 * u, maxLines: 3, lineHeight: 1.32, color: t.mutedC, gap: 5 * u, w: mode === 'side' ? box.w * 0.56 : Math.min(box.w, 76 * u), balance: centre, input: 'subline' }));
    points.forEach(function (p, i) {
      if (t.lux) items.push(X.labelSpec(t, { id: 'point-' + (i + 1), name: 'Point ' + (i + 1), text: p, size: 2.5 * u, min: 1.7 * u, maxLines: 2, lineHeight: 1.3, color: t.inkC, tracking: t.labelTrack * 0.55, gap: 2 * u, input: 'points', balance: centre }));
      else items.push(X.bodySpec(t, { id: 'point-' + (i + 1), name: 'Point ' + (i + 1), text: p, weight: 700, size: 3.4 * u * bk, min: 2.4 * u, maxLines: 2, lineHeight: 1.25, gap: 1.6 * u, dx: centre ? 0 : 4.6 * u, w: centre ? box.w : box.w - 4.6 * u, input: 'points' }));
    });
    var area = { x: box.x, y: box.y, w: box.w, h: box.h - F.h - (F.h ? 6 * u : 0) };
    if (mode === 'side') area.y = Math.max(area.y, H * 0.46 + 5 * u), area.h = box.y + box.h - F.h - 6 * u - area.y;
    var stk = K.stack(env, area, items, { align: al, valign: centre ? 'middle' : 'top', minScale: 0.4, clip: true });
    if (mode === 'side') {
      /* Swiss: the headline block sits low on the left; the photo holds the top right. */
      stk = K.stack(env, { x: box.x, y: box.y, w: box.w, h: box.h - F.h - 6 * u }, items, { align: 'left', valign: 'bottom', minScale: 0.45, clip: true });
    }
    var parts = stk.layers;
    if (!centre) parts.filter(function (l) { return /^point-\d+$/.test(l.id); }).forEach(function (l, i) { var d = 1.8 * u; L.push(env.rect({ id: 'bullet-' + (i + 1), name: 'Bullet ' + (i + 1), x: box.x, y: l.y + l.size * 0.45, w: d, h: d, radius: t.btn === 'pill' ? d / 2 : 0, fill: t.accC })); });
    if (frameLayer && (mode === 'full' || mode === 'top')) {
      /* The frame wraps the text panel under a full-width photo. */
      var fy = ph + (mode === 'full' ? 2 * u : 0);
      var f2 = X.frame(env, t.frame, { x: fr, y: Math.max(fr, fy), w: W - 2 * fr, h: H - fr - Math.max(fr, fy) }, t.accC, u);
      if (f2) L.push(f2);
    }
    page.layers = L.concat(parts, F.rows);
    return { name: 'Flyer — ' + v.headline, pages: [page] };
  }

  function go(K) {
    M.register({
      id: 'flyer',
      name: 'Flyer',
      category: 'Business',
      summary: 'A flyer with a headline, three points, when and where, and a QR code, for print or social.',
      keywords: ['flyer', 'leaflet', 'poster', 'handout', 'event flyer', 'sale', 'open day', 'class', 'notice', 'a5', 'print'],
      sizes: [K.paper('a5', 'A5'), K.paper('a4', 'A4'), K.paper('letter', 'Letter'), { id: 'portrait', name: 'Social 4:5', w: 1080, h: 1350 }],
      inputs: [
        { key: 'headline', label: 'Headline', type: 'text', required: true, max: 50, placeholder: 'Summer pottery classes' },
        { key: 'subline', label: 'Line under it', type: 'text', max: 90, placeholder: 'Six relaxed evenings for complete beginners' },
        { key: 'points', label: 'Up to three points', type: 'list', max: 3, cellMax: 56, placeholder: 'All clay and tools included' },
        { key: 'when', label: 'When', type: 'text', max: 60, placeholder: 'Tuesdays from 3 June, 6.30 pm' },
        { key: 'where', label: 'Where', type: 'text', max: 60, placeholder: 'The Kiln Room, 5 Mill Lane' },
        { key: 'cta', label: 'Call to action', type: 'text', max: 32, placeholder: 'Book your place' },
        { key: 'contact', label: 'Contact line', type: 'text', max: 60, placeholder: 'hello@kilnroom.example · 020 7946 0155' },
        { key: 'link', label: 'Link for a QR code', type: 'text', max: 300, placeholder: 'https://…', hint: 'Leave empty for no code. Nothing is looked up.' },
        { key: 'photo', label: 'Photo', type: 'photo' },
        { key: 'accent', label: 'Colour', type: 'color' }
      ],
      styles: M.lux.styles([{ id: 'clean', name: 'Clean' }, { id: 'bold', name: 'Bold' }, { id: 'poster', name: 'Photo poster' }, { id: 'editorial', name: 'Editorial' }, { id: 'minimal', name: 'Minimal' }, { id: 'bright', name: 'Bright' }],
        ['swiss', 'corporate', 'magazine', 'scandi', 'deco', 'botanical', 'retro', 'brutalist', 'candy', 'nocturne', 'mono', 'bauhaus', 'aurora', 'terracotta', 'coastal', 'neon', 'retail', 'japandi', 'letterpress']),
      sample: { values: { headline: 'Summer pottery classes', subline: 'Six relaxed evenings for complete beginners', points: ['All clay and tools included', 'Small groups of eight', 'Take home everything you make'],
        when: 'Tuesdays from 3 June, 6.30 pm', where: 'The Kiln Room, 5 Mill Lane', cta: 'Book your place', contact: 'hello@kilnroom.example · 020 7946 0155', link: 'https://kilnroom.example/classes', photo: 'sample:still-02' } },
      build: function (v, env) {
        var W = env.W, H = env.H, C = env.color, style = env.style;
        if (!S[style] && M.lux.THEMES[style]) return buildPack(v, env, K, M.lux.theme(style, C, v.accent));
        var T = Object.assign({}, S[style] || S.clean);
        if (v.accent) { if (style === 'bold' || style === 'bright') T.bg = v.accent; else T.accent = v.accent; }
        var u = W / 100, m = 8 * u, bg = T.bg, L = [], page = env.page(bg), hk = T.headK || 1, al = T.centre ? 'center' : 'left';
        var mode = T.photo, box = { x: m, y: m, w: W - 2 * m, h: H - 2 * m }, panel = bg;
        if (style === 'minimal' && v.photo) mode = 'top';
        if (mode === 'top') {
          var ph = H * 0.36;
          L.push(env.photo({ id: 'photo', name: 'Photo', src: v.photo, x: 0, y: 0, w: W, h: ph, label: 'Your photo' }));
          box = { x: m, y: ph + 6 * u, w: W - 2 * m, h: H - ph - 6 * u - m };
        } else if (mode === 'full') {
          var py = H * 0.42;
          L.push(env.photo({ id: 'photo', name: 'Photo', src: v.photo, x: 0, y: 0, w: W, h: py + 2, label: 'Your photo' }));
          L.push(env.rect({ id: 'panel', name: 'Panel', x: 0, y: py, w: W, h: H - py, fill: bg }));
          L.push(env.rect({ id: 'panel-line', name: 'Accent line', x: 0, y: py, w: W, h: 1 * u, fill: T.accent }));
          box = { x: m, y: py + 6.5 * u, w: W - 2 * m, h: H - py - 6.5 * u - m };
        } else if (mode === 'circle') {
          var d = 40 * u;
          L.push(env.ellipse({ id: 'blob', name: 'Circle', x: W - d * 0.86 - 2 * u, y: -d * 0.16 - 2 * u, w: d + 4 * u, h: d + 4 * u, fill: C.mix(bg, '#FFFFFF', 0.55) }));
          L.push(env.photo({ id: 'photo', name: 'Photo', src: v.photo, x: W - d * 0.86, y: -d * 0.16, w: d, h: d, mask: 'ellipse', label: 'Your photo' }));
        }
        var ink = C.readable(panel, [T.ink, '#16131C', '#FFFFFF']), muted = C.readable(panel, [T.muted, ink]), acc = C.ensure(T.accent, panel, 4.5), onAcc = C.readable(acc, ['#FFFFFF', '#16131C']);
        var headW = mode === 'circle' ? box.w * 0.6 : box.w, qr = v.link ? K.link(v.link) : '', q = qr ? 22 * u : 0;
        if (qr.length > 160) env.warn('input', 'This link is long, so the code is dense and harder to scan from paper. A shorter link works better.', 'link');
        var points = (v.points || []).filter(Boolean).slice(0, 3);
        var top = [
          { id: 'headline', name: 'Headline', text: v.headline, font: T.head, weight: T.headW, size: 11.5 * u * hk, min: 5 * u, maxLines: 3, lineHeight: T.caps ? 0.98 : 1.04, uppercase: !!T.caps, tracking: T.caps ? 0.01 : -0.015, color: ink, gap: 2.6 * u, w: headW, balance: !!T.centre, input: 'headline' },
          v.subline ? { id: 'subline', name: 'Line under the headline', text: v.subline, font: T.body, weight: 400, size: 4.1 * u, min: 2.8 * u, maxLines: 3, lineHeight: 1.3, color: muted, gap: 5 * u, w: mode === 'circle' ? box.w * 0.62 : Math.min(box.w, 78 * u), balance: !!T.centre, input: 'subline' } : null,
          mode === 'mid' ? { h: H * (points.length ? 0.24 : 0.3), gap: 5 * u, make: function (x, y, w, h) { return env.photo({ id: 'photo', name: 'Photo', src: v.photo, x: x, y: y, w: w, h: h, radius: style === 'bold' ? 0 : 1.2 * u, label: 'Your photo' }); } } : null
        ].concat(points.map(function (p, i) {
          return { id: 'point-' + (i + 1), name: 'Point ' + (i + 1), text: p, font: T.body, weight: 700, size: 3.5 * u, min: 2.6 * u, maxLines: 2, lineHeight: 1.25, color: ink, gap: 1.7 * u, dx: T.centre ? 0 : 5 * u, w: T.centre ? box.w : box.w - 5 * u, input: 'points' };
        }));
        function foot(x, w) {
          var tw = q ? w - q - 5 * u : w, tx = x, yy = 0, a = T.centre && !q ? 'center' : 'left', rows = [];
          [['When', v.when, 'when'], ['Where', v.where, 'where']].forEach(function (r) {
            if (!r[1]) return;
            var lab = env.text({ id: r[2] + '-label', name: r[0] + ' label', text: r[0], x: tx, y: yy, w: tw, font: T.body, weight: 700, size: 2.1 * u, min: 1.7 * u, maxLines: 1, uppercase: true, tracking: 0.16, align: a, color: acc });
            var val = env.text({ id: r[2], name: r[0], text: r[1], x: tx, y: yy + lab.h + 0.2 * u, w: tw, font: T.body, weight: 700, size: 3.5 * u, min: 2.4 * u, maxLines: 2, lineHeight: 1.2, align: a, color: ink });
            rows.push(lab, val); yy = val.y + val.h + 2.2 * u;
          });
          if (v.cta) {
            var ct = env.fit({ text: v.cta, font: T.body, weight: 700, size: 3.6 * u, min: 2.4 * u, maxLines: 1, w: tw - 8 * u });
            var bw = Math.min(tw, ct.textWidth + 8.5 * u), bh = 8.4 * u, bx = a === 'center' ? tx + (tw - bw) / 2 : tx;
            yy += 1 * u;
            rows.push(env.rect({ id: 'cta-bg', name: 'Button', x: bx, y: yy, w: bw, h: bh, radius: style === 'bold' || style === 'poster' || style === 'minimal' ? 0 : bh / 2, fill: acc }));
            rows.push(env.text({ id: 'cta', name: 'Call to action', text: v.cta, x: bx + 4 * u, y: yy, w: bw - 8 * u, h: bh, font: T.body, weight: 700, size: 3.6 * u, min: 2.4 * u, maxLines: 1, align: 'center', valign: 'middle', color: onAcc }));
            yy += bh + 2.4 * u;
          }
          if (v.contact) { var cl = env.text({ id: 'contact', name: 'Contact line', text: v.contact, x: tx, y: yy, w: tw, font: T.body, weight: 400, size: 2.7 * u, min: 2 * u, maxLines: 2, lineHeight: 1.3, align: a, color: muted }); rows.push(cl); yy = cl.y + cl.h; }
          return { rows: rows, h: yy };
        }
        var F = foot(box.x, box.w), footH = Math.max(F.h, q ? q + 4 * u : 0), by = box.y + box.h;
        F.rows.forEach(function (l) { l.y += by - F.h; });
        if (q) {
          F.rows = F.rows.concat(K.qrTile(env, qr, box.x + box.w - q, by - q - 3.4 * u, q, { stroke: C.contrast('#FFFFFF', panel) < 1.4 ? C.mix(panel, ink, 0.25) : null }));
          F.rows.push(env.text({ id: 'qr-caption', name: 'Code caption', text: 'Scan for details', x: box.x + box.w - q - 4 * u, y: by - 2.6 * u, w: q + 4 * u, font: T.body, weight: 700, size: 1.9 * u, min: 1.6 * u, maxLines: 1, uppercase: true, tracking: 0.12, align: 'right', color: muted }));
        }
        var parts = K.stack(env, { x: box.x, y: box.y, w: box.w, h: box.h - footH - (footH ? 5 * u : 0) }, top, { align: al, valign: 'top', minScale: 0.5, clip: true }).layers.concat(F.rows);
        if (!T.centre) parts.filter(function (l) { return /^point-\d+$/.test(l.id); }).forEach(function (l, i) { L.push(env.rect({ id: 'bullet-' + (i + 1), name: 'Bullet ' + (i + 1), x: box.x, y: l.y + l.size * 0.42, w: 2.2 * u, h: 2.2 * u, radius: style === 'bright' ? 1.1 * u : 0, fill: acc })); });
        page.layers = L.concat(parts);
        return { name: 'Flyer — ' + v.headline, pages: [page] };
      }
    });
  }
  if (M.kit) go(M.kit); else (M.kitWait = M.kitWait || []).push(go);
})();
