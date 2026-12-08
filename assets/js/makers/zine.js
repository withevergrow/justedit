/* Quick maker: 8-page mini-zine on one sheet (V13). Pages are placed and turned for the classic fold-and-cut:
   fold in half lengthwise, cut the middle of the fold, fold into a little book. Imposition: LE.makers.print.zine. */
(function () {
  'use strict';
  var LE = window.LE;
  if (!LE || !LE.makers) return;

  var LOOKS = {
    classic: { bg: '#FBF8F2', ink: '#25211C', muted: '#5F574C', accent: '#B5452B', head: 'Fraunces', body: 'Lora', headW: 700 },
    bold: { bg: '#FFE14D', ink: '#111111', muted: '#2E2E2E', accent: '#111111', head: 'Anton', body: 'Work Sans', bleed: true, upper: true, align: 'left', titleSize: 13, wordsW: 700, guide: '#5A5A5A' },
    journal: { bg: '#F3EBDD', ink: '#2E2620', muted: '#5C4E42', accent: '#8A5A2B', head: 'Caveat', body: 'Kalam', headW: 700, border: '#FFFFFF', wordsHead: true, wordsSize: 5.4 },
    ink: { bg: '#FFFFFF', ink: '#000000', muted: '#333333', accent: '#000000', head: 'Archivo Black', body: 'Inter', adjust: { saturation: -100, contrast: 10, brightness: 12 } },

    /* Luxury: lookbooks, gallery booklets and house journals in miniature */
    lookbook: { name: 'Lookbook', group: 'luxury', bg: '#FFFFFF', ink: '#111111', muted: '#55524D', accent: '#111111', head: 'Bodoni Moda', body: 'Inter', italic: true, bleed: true, coverH: 0.74, titleSize: 9, track: 0, rule: true, adjust: { saturation: -12, contrast: 6 } },
    atelier: { name: 'Atelier', group: 'luxury', bg: '#F4EFE6', ink: '#221E19', muted: '#6A5C49', accent: '#8C6E43', head: 'Cormorant Garamond', headW: 600, body: 'Cormorant Garamond', upper: true, track: 0.16, titleSize: 7, rule: true, wordsItalic: true, wordsSize: 4.6, adjust: { saturation: -18, warmth: 6, fade: 6 } },
    noir: { name: 'Noir', group: 'luxury', bg: '#0D0D0D', ink: '#F0EBE1', muted: '#B3AB9E', accent: '#C9A96A', head: 'Italiana', body: 'Inter', upper: true, track: 0.14, titleSize: 8, rule: true, wordsSize: 3.6, adjust: { saturation: -100, contrast: 16, grain: 6 }, guide: '#6E6A64' },
    gallery: { name: 'Gallery notes', group: 'luxury', bg: '#F2F1EE', ink: '#151515', muted: '#5B5A57', accent: '#151515', head: 'Inter', headW: 700, body: 'Inter', align: 'left', titleSize: 6.4, wordsSize: 3.4, frame: true },
    maison: { name: 'Maison', group: 'luxury', bg: '#E9E0D0', ink: '#231D16', muted: '#5F513E', accent: '#7C5E36', head: 'Cinzel', headW: 600, body: 'Lora', upper: true, track: 0.14, titleSize: 7, rule: true, wordsItalic: true, adjust: { warmth: 8, saturation: -14, fade: 4 } },
    velvet: { name: 'Velvet', group: 'luxury', bg: '#3A0E14', ink: '#F5E8DA', muted: '#DDBFA4', accent: '#DDB592', head: 'Playfair Display', body: 'Playfair Display', italic: true, titleSize: 10, wordsItalic: true, adjust: { warmth: 10, saturation: -10, contrast: 6 }, guide: '#7A5A5E' },
    monograph: { name: 'Monograph', group: 'luxury', bg: '#EFEBE3', ink: '#171512', muted: '#5D564C', accent: '#171512', head: 'Gloock', body: 'Source Serif 4', align: 'left', titleSize: 11, coverH: 0.56, wordsSize: 4, adjust: { saturation: -100, contrast: 8 } },
    riviera: { name: 'Riviera', group: 'luxury', bg: '#E6EDEF', ink: '#14262E', muted: '#3F5560', accent: '#1F5A70', head: 'DM Serif Display', body: 'DM Sans', italic: true, titleSize: 10, bleed: true, coverH: 0.66, adjust: { warmth: 6, saturation: -6, fade: 6 } },
    obsidian: { name: 'Obsidian', group: 'luxury', bg: '#171717', ink: '#ECE6DA', muted: '#ABA393', accent: '#C2AE88', head: 'Cormorant Garamond', headW: 500, body: 'Cormorant Garamond', italic: true, titleSize: 10, wordsItalic: true, wordsSize: 4.8, frame: true, adjust: { saturation: -40, contrast: 10, exposure: -0.04 }, guide: '#5E5A55' },
    champagne: { name: 'Champagne', group: 'luxury', bg: '#EFE5D2', ink: '#271D12', muted: '#5E4A31', accent: '#7D6033', head: 'Marcellus', body: 'Marcellus', upper: true, track: 0.12, titleSize: 7, rule: true, adjust: { warmth: 12, fade: 10, saturation: -20 } },

    /* Established zine looks */
    punk: { name: 'Punk xerox', bg: '#F1EFEA', ink: '#0E0E0E', muted: '#2A2A2A', accent: '#D7261E', head: 'Permanent Marker', body: 'Special Elite', titleSize: 12, align: 'left', bleed: true, adjust: { saturation: -100, contrast: 50, grain: 30 } },
    riso: { name: 'Riso print', bg: '#F7F2E8', ink: '#1F2B8F', muted: '#2F3A99', accent: '#E8447A', head: 'Bricolage Grotesque', headW: 800, body: 'Bricolage Grotesque', align: 'left', titleSize: 12, track: -0.03, adjust: { saturation: -100, contrast: 18 }, tone: '#FF6FA8' },
    comic: { name: 'Comic', bg: '#FFE66D', ink: '#111111', muted: '#2B2B2B', accent: '#E63946', head: 'Bangers', body: 'Comic Neue', bodyW: 700, upper: true, titleSize: 14, track: 0.04, wordsW: 700, border: '#111111' },
    kids: { name: 'Kids club', bg: '#FFF4D6', ink: '#1B1B3A', muted: '#3A3A66', accent: '#E8541E', head: 'Fredoka', headW: 700, body: 'Nunito', titleSize: 12, radius: 3, wordsSize: 4.8 },
    seventies: { name: 'Seventies', bg: '#F4E3C1', ink: '#5A2A12', muted: '#7A3B1E', accent: '#C8501F', head: 'Shrikhand', body: 'Righteous', titleSize: 10, radius: 4, adjust: { warmth: 18, fade: 12, grain: 10 } },
    swiss: { name: 'Swiss', bg: '#FFFFFF', ink: '#111111', muted: '#444444', accent: '#E2231A', head: 'Inter Tight', headW: 800, body: 'Inter Tight', align: 'left', titleSize: 12, track: -0.045, lh: 0.92, adjust: { saturation: -100, contrast: 16 } },
    travel: { name: 'Travel notes', bg: '#FAF7F0', ink: '#1F2A2E', muted: '#4F5B60', accent: '#B5452B', head: 'DM Serif Display', body: 'DM Sans', titleSize: 11, align: 'left', bleed: true, coverH: 0.62 },
    poetry: { name: 'Poetry', bg: '#FFFEFA', ink: '#1E1C19', muted: '#5D5850', accent: '#7A2E2E', head: 'EB Garamond', body: 'EB Garamond', italic: true, wordsItalic: true, titleSize: 9, wordsSize: 5, rule: true, adjust: { saturation: -60, fade: 8 } },
    scrapbook: { name: 'Scrapbook', bg: '#D9C4A0', ink: '#22180F', muted: '#3F2F1E', accent: '#7A3B1E', head: 'Caveat Brush', body: 'Patrick Hand', titleSize: 12, border: '#FBF8F2', wordsHead: true, wordsSize: 5.2, adjust: { warmth: 12, fade: 10 } },
    neon: { name: 'Neon', bg: '#0B0912', ink: '#FF5AD9', muted: '#8AF4FF', accent: '#8AF4FF', head: 'Syne', headW: 800, body: 'Syne', upper: true, titleSize: 11, adjust: { contrast: 18, saturation: 16, exposure: -0.06 }, guide: '#5E5A70' },
    nature: { name: 'Field notes', bg: '#EEF0E6', ink: '#1E2A1E', muted: '#3F4F3B', accent: '#3C6E47', head: 'Fraunces', headW: 600, body: 'Literata', italic: true, titleSize: 10, adjust: { saturation: -10, warmth: 4 } },
    tech: { name: 'Terminal', bg: '#101214', ink: '#E6E8EA', muted: '#A7ADB3', accent: '#3DDC97', head: 'Space Grotesk', headW: 700, body: 'Space Mono', align: 'left', titleSize: 10, track: -0.03, wordsSize: 3.6, adjust: { saturation: -40, contrast: 12 }, guide: '#5C6066' },
    botanical: { name: 'Botanical', bg: '#F2EEE3', ink: '#1F2B20', muted: '#4A5844', accent: '#5A7A48', head: 'Cormorant Garamond', headW: 700, body: 'Cormorant Garamond', italic: true, titleSize: 11, wordsSize: 5, frame: true, adjust: { saturation: -14, fade: 6 } },
    bauhaus: { name: 'Bauhaus', bg: '#EFE6D2', ink: '#161412', muted: '#3A342C', accent: '#D2372B', head: 'Josefin Sans', headW: 700, body: 'Josefin Sans', upper: true, align: 'left', titleSize: 11, adjust: { saturation: -100, contrast: 20 }, tone: '#F2B631' },
    y2k: { name: 'Y2K', bg: '#E9F1FF', ink: '#1C1442', muted: '#3F3A7A', accent: '#7B3FE4', head: 'Unbounded', headW: 800, body: 'Unbounded', titleSize: 8.4, radius: 5, wordsSize: 3.6 },
    typewriter: { name: 'Typewriter', bg: '#F6F3EC', ink: '#1A1A1A', muted: '#444444', accent: '#B3261E', head: 'Courier Prime', headW: 700, body: 'Courier Prime', align: 'left', titleSize: 9, wordsSize: 4, adjust: { saturation: -100, contrast: 14, grain: 14 } }
  };
  var LUX = ['lookbook', 'atelier', 'noir', 'gallery', 'maison', 'velvet', 'monograph', 'riviera', 'obsidian', 'champagne'];
  var MORE = ['punk', 'riso', 'comic', 'kids', 'seventies', 'swiss', 'travel', 'poetry', 'scrapbook', 'neon', 'nature', 'tech', 'botanical', 'bauhaus', 'y2k', 'typewriter'];

  LE.makers.register({
    id: 'zine',
    name: 'Mini zine',
    category: 'Print',
    summary: 'Eight little pages on one sheet: print, fold, make one cut, and it is a book.',
    keywords: ['zine', 'mini zine', 'booklet', 'one page zine', 'fold', 'pocket book', 'kids', 'class project', 'print', 'printable'],
    sizes: ['a4-landscape', 'letter-landscape'],
    inputs: [
      { key: 'title', label: 'Title', type: 'text', required: true, max: 40, placeholder: 'Our street' },
      { key: 'subtitle', label: 'Subtitle', type: 'text', max: 48, placeholder: 'A tiny guide by Class 4' },
      { key: 'photos', label: 'Photos', type: 'photos', max: 7, hint: 'Photo 1 is the cover; the others fill pages 2 to 7.' },
      { key: 'pages', label: 'Page words', type: 'list', max: 6, cellMax: 120, placeholder: 'The bakery opens at six.', hint: 'Words for pages 2 to 7, one line each.' },
      { key: 'back', label: 'Back cover', type: 'text', max: 60, placeholder: 'Made by Ada, Ben and Chloe' },
      { key: 'guides', label: 'Fold and cut guides', type: 'toggle', default: true }
    ],
    styles: [
      { id: 'classic', name: 'Classic' },
      { id: 'bold', name: 'Bold' },
      { id: 'journal', name: 'Journal' },
      { id: 'ink', name: 'Ink saver' }
    ].concat(LUX.concat(MORE).map(function (id) { var o = { id: id, name: LOOKS[id].name }; if (LOOKS[id].group) o.group = LOOKS[id].group; return o; })),
    sample: { values: {
      title: 'Our street', subtitle: 'A tiny guide by Class 4', back: 'Made by Ada, Ben and Chloe', guides: true,
      photos: ['sample:street-01', 'sample:still-02', 'sample:arch-01', 'sample:garden-02', 'sample:people-07', 'sample:books-01', 'sample:travel-06'],
      pages: ['The bakery opens at six. Follow your nose.', 'Look up: the oldest house has a sundial.', 'The park has a secret garden behind the gate.', 'Saturday is market day.', 'The library lends seeds as well as books.', 'Wave at the ferry on the way home.']
    } },
    build: function (v, env) {
      var W = env.W, H = env.H, C = env.color, P = env.print, mm = P.mm;
      var look = LOOKS[env.style] || LOOKS.classic, style = env.style;
      var photos = v.photos || [], words = v.pages || [];
      var page = env.page(look.bg), L = [];
      var panels = P.zine(W, H);
      var m = mm(6);
      var ink = look.ink, muted = C.ensure(look.muted, look.bg, 4.5), accent = C.ensure(look.accent, look.bg, 4.5);
      var adjust = look.adjust || null;
      var headW = look.headW || 400, align = look.align || 'center';
      panels.forEach(function (pn) {
        var n = pn.page, out = [], w = pn.w, h = pn.h;
        var inner = { x: m, y: m, w: w - 2 * m, h: h - 2 * m };
        function pic(i, b) {
          return env.photo({ id: 'photo-' + (i + 1), name: 'Photo ' + (i + 1), src: photos[i] || '', x: b.x, y: b.y, w: b.w, h: b.h, label: 'Add a photo', adjust: adjust, radius: look.radius ? mm(look.radius) : 0, border: look.border ? { width: mm(1.6), color: look.border } : null });
        }
        if (n === 1) {
          var ph = { x: inner.x, y: inner.y, w: inner.w, h: inner.h * 0.6 };
          if (look.coverH && !look.bleed) ph.h = inner.h * look.coverH;
          if (look.bleed) ph = { x: 0, y: 0, w: w, h: h * (look.coverH || 0.6) };
          out.push(pic(0, ph));
          if (look.tone && photos[0]) out.push(env.rect({ id: 'tone', name: 'Colour tone', x: ph.x, y: ph.y, w: ph.w, h: ph.h, fill: look.tone, blend: 'multiply' }));
          var area = { x: inner.x, y: ph.y + ph.h + mm(3), w: inner.w, h: inner.y + inner.h - (ph.y + ph.h + mm(3)) };
          var t = env.text({ id: 'title', name: 'Title', text: v.title, x: area.x, y: 0, w: area.w, font: look.head, weight: headW, italic: !!look.italic, size: mm(look.titleSize || 10), min: mm(4.5), maxLines: 2, lineHeight: look.lh || 1.02, uppercase: !!look.upper, tracking: look.track || 0, align: align, color: ink, balance: true });
          var blk = [t], sy = t.y + t.h + mm(1.5);
          if (look.rule) { var rw = mm(10); blk.push(env.rect({ id: 'rule', name: 'Rule', x: align === 'center' ? area.x + (area.w - rw) / 2 : area.x, y: sy + mm(1), w: rw, h: Math.max(2, mm(0.3)), fill: accent })); sy += mm(4); }
          if (v.subtitle) blk.push(env.text({ id: 'subtitle', name: 'Subtitle', text: v.subtitle, x: area.x, y: sy, w: area.w, font: look.body, weight: look.bodyW || 400, italic: !!look.wordsItalic, size: mm(3.4), min: mm(2.4), maxLines: 2, align: align, color: muted }));
          env.place(blk, area, 'middle');
          out = out.concat(blk);
        } else if (n === 8) {
          var b = [];
          b.push(env.text({ id: 'back-title', name: 'Back title', text: v.title, x: inner.x, y: 0, w: inner.w, font: look.head, weight: headW, italic: !!look.italic, size: mm(6), min: mm(3.5), maxLines: 2, align: 'center', uppercase: !!look.upper, tracking: look.track || 0, color: ink }));
          if (v.back) b.push(env.text({ id: 'back', name: 'Back cover words', text: v.back, x: inner.x, y: b[0].y + b[0].h + mm(2), w: inner.w, font: look.body, weight: look.bodyW || 400, italic: !!look.wordsItalic, size: mm(3.4), min: mm(2.4), maxLines: 3, align: 'center', color: muted }));
          env.place(b, inner, 'middle');
          out = out.concat(b);
        } else {
          var i = n - 1, txt = words[n - 2] || '';
          var photoFirst = n % 2 === 0;
          var tb = null;
          if (txt) {
            tb = env.text({ id: 'words-' + n, name: 'Page ' + n + ' words', text: txt, x: inner.x, y: 0, w: inner.w, font: look.wordsHead ? look.head : look.body, weight: look.wordsW || look.bodyW || 400, italic: !!look.wordsItalic, size: mm(look.wordsSize || 4.2), min: mm(2.6), maxLines: 5, lineHeight: 1.2, color: ink });
          }
          var room = inner.h - (tb ? tb.h + mm(3) : 0) - mm(5);
          var pb = { x: inner.x, y: photoFirst ? inner.y : inner.y + (tb ? tb.h + mm(3) : 0), w: inner.w, h: room };
          out.push(pic(i, pb));
          if (tb) { tb.y = photoFirst ? pb.y + pb.h + mm(3) : inner.y; out.push(tb); }
          out.push(env.text({ id: 'folio-' + n, name: 'Page number', text: String(n), x: n % 2 ? inner.x + inner.w - mm(10) : inner.x, y: inner.y + inner.h - mm(4), w: mm(10), font: look.body, weight: 700, size: mm(3), min: mm(2.4), maxLines: 1, align: n % 2 ? 'right' : 'left', color: accent }));
          if (look.frame) out.unshift(env.rect({ id: 'frame-' + n, name: 'Frame', x: mm(3), y: mm(3), w: w - mm(6), h: h - mm(6), fill: { type: 'none' }, stroke: { width: Math.max(2, mm(0.25)), color: accent } }));
        }
        L = L.concat(P.placeIn(out, pn));
      });
      if (v.guides !== false) {
        var folds = [[W / 4, 0, W / 4, H], [W / 2, 0, W / 2, H / 2 - 1], [W / 2, H / 2 + 1, W / 2, H], [3 * W / 4, 0, 3 * W / 4, H], [0, H / 2, W / 4, H / 2], [3 * W / 4, H / 2, W, H / 2]];
        L = P.cutMarks({ folds: folds, cuts: [[W / 4, H / 2, 3 * W / 4, H / 2]], name: 'Fold and cut guides', id: 'fold-guides', color: look.guide || '#9A96A2' }).concat(L);
      }
      page.layers = L;
      return { name: 'Mini zine — ' + v.title, pages: [page] };
    }
  });
})();
