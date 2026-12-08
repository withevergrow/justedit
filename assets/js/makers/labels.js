/* Quick maker: labels and gift tags, a sheet of them with cut guides (V12). Generic label grids, no brands. */
(function () {
  'use strict';
  var LE = window.LE;
  if (!LE || !LE.makers) return;

  var ICONS = [
    { id: 'none', name: 'No icon' }, { id: 'heart', name: 'Heart' }, { id: 'star', name: 'Star' }, { id: 'leaf', name: 'Leaf' },
    { id: 'gift', name: 'Gift' }, { id: 'flower-2', name: 'Flower' }, { id: 'cookie', name: 'Cookie' }, { id: 'cherry', name: 'Fruit' },
    { id: 'book', name: 'Book' }, { id: 'pencil', name: 'Pencil' }, { id: 'snowflake', name: 'Snowflake' }, { id: 'sparkles', name: 'Sparkles' }
  ];
  /* A gift-tag outline: clipped top corners. */
  function tagPath(w, h, cut) {
    return 'M' + cut + ' 0H' + (w - cut) + 'L' + w + ' ' + cut + 'V' + h + 'H0V' + cut + 'Z';
  }
  function tagSvg(w, h, cut, fill, stroke, sw) {
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + w.toFixed(1) + ' ' + h.toFixed(1) + '" preserveAspectRatio="none"><path d="' + tagPath(w, h, cut) + '" fill="' + fill + '"' + (stroke ? ' stroke="' + stroke + '" stroke-width="' + sw + '"' : '') + '/></svg>';
  }


  /* The pack looks (LE.makers.lux, defined with the flyer): each label or tag is a small piece of stationery in the
     theme's paper, frame and type, like an apothecary jar label or a boutique swing tag. */
  function buildPack(v, env, t) {
    var X = LE.makers.lux, C = env.color, P = env.print, mm = P.mm;
    var tags = v.kind === 'tags';
    var lines = v.lines && v.lines.length ? v.lines : [tags ? 'For you' : 'Label'];
    var page = env.page('#FFFFFF'), L = [], holes = [];
    var cells = tags ? P.sheet(P.safe(12), { cols: 3, rows: 3, gx: mm(6), gy: mm(6) }) : (P.labels(v.grid || '21') || P.labels('21'));
    var small = Math.min(cells[0].w, cells[0].h) < mm(24), tiny = Math.min(cells[0].w, cells[0].h) < mm(16);
    var paper = t.bg2 ? C.mix(t.bg, t.bg2, 0.5) : t.bg, white = !t.lux && /^#F[0-9A-F]F[0-9A-F]F[0-9A-F]$/i.test(paper);
    var fill = t.bg2 ? { type: 'linear', angle: 160, colors: [t.bg, t.bg2] } : paper;
    var iconId = v.icon && v.icon !== 'none' ? 'lucide:' + v.icon : '';
    cells.forEach(function (c, i) {
      var n = i + 1, text = lines[i % lines.length], k = Math.min(c.w, c.h) / 100;
      var pad = Math.max(mm(2.2), Math.min(c.w, c.h) * 0.1);
      if (tags) {
        var cut = Math.min(c.w * 0.22, mm(12));
        L.push(env.svg({ id: 'tag-' + n, name: 'Tag ' + n, x: c.x, y: c.y, w: c.w, h: c.h, markup: tagSvg(c.w, c.h, cut, paper, white ? t.accC : null, Math.max(1, mm(0.25))) }));
        holes.push({ x: c.x + c.w / 2, y: c.y + mm(9), d: mm(5) });
      } else L.push(env.rect({ id: 'label-' + n, name: 'Label ' + n, x: c.x, y: c.y, w: c.w, h: c.h, radius: t.btn === 'pill' ? mm(small ? 1.5 : 2.5) : 0, fill: fill, stroke: white ? { width: Math.max(1, mm(0.2)), color: t.accC } : null }));
      if (!tiny && t.frame !== 'none' && !tags) {
        var fi = Math.max(mm(1.2), Math.min(c.w, c.h) * 0.06);
        var fr = X.frame(env, t.frame === 'engraved' && small ? 'double' : t.frame, { x: c.x + fi, y: c.y + fi, w: c.w - 2 * fi, h: c.h - 2 * fi }, t.accC, Math.max(mm(0.35), k * 0.9));
        if (fr) L.push(fr);
        pad += fi * 0.6;
      } else if (tags && t.frame !== 'none') {
        var cut2 = Math.min(c.w * 0.22, mm(12)), g = mm(2.4);
        L.push(env.svg({ id: 'tag-rule-' + n, name: 'Tag border ' + n, x: c.x + g, y: c.y + g, w: c.w - 2 * g, h: c.h - 2 * g, markup: tagSvg(c.w - 2 * g, c.h - 2 * g, Math.max(1, cut2 - g * 0.6), 'none', t.accC, Math.max(1, mm(0.18))) }));
      } else if (t.pattern === 'swissbar' || t.pattern === 'band') L.push(env.rect({ id: 'bar-' + n, name: 'Accent bar ' + n, x: c.x, y: c.y, w: Math.max(mm(1.2), c.w * 0.035), h: c.h, fill: t.accC }));
      var top = tags ? mm(15) : 0;
      var inner = { x: c.x + pad, y: c.y + pad + top, w: c.w - 2 * pad, h: c.h - 2 * pad - top };
      var block = [], wide = inner.w / inner.h > 2.3, tx = inner.x, tw = inner.w, al = wide && iconId ? 'left' : 'center';
      var iconSize = iconId ? Math.min(inner.h * (wide ? 0.62 : 0.26), inner.w * 0.3, mm(tags ? 14 : 12)) : 0;
      if (iconId && wide) { L.push(env.icon(iconId, { id: 'icon-' + n, name: 'Icon ' + n, x: inner.x, y: inner.y + (inner.h - iconSize) / 2, w: iconSize, h: iconSize, color: t.accC, strokeWidth: t.lux ? 1.3 : 1.8 })); tx += iconSize + pad * 0.8; tw -= iconSize + pad * 0.8; }
      else if (iconId) block.push(env.icon(iconId, { id: 'icon-' + n, name: 'Icon ' + n, x: inner.x + (inner.w - iconSize) / 2, y: 0, w: iconSize, h: iconSize, color: t.accC, strokeWidth: t.lux ? 1.3 : 1.8 }));
      var hasSecond = !!v.second && inner.h > mm(9);
      var divOk = !tiny && t.divider !== 'none' && hasSecond && inner.h > mm(16);
      var mainH = inner.h * (hasSecond ? 0.58 : 1) - (block.length ? iconSize + mm(1.2) : 0) - (divOk ? mm(3.5) : 0);
      var hsz = Math.min(mm(t.script ? 12 : 9.5), inner.h * (t.script ? 0.5 : 0.42)) * (t.caps ? 0.85 : 1);
      var t1 = env.text(X.headSpec(t, { id: 'text-' + n, name: 'Label text ' + n, text: text, x: tx, y: 0, w: tw, h: Math.max(mm(3), mainH), size: hsz, min: mm(2.4), maxLines: 3, lineHeight: t.script ? 1.1 : 1.06, align: al }));
      if (block.length) t1.y = block[0].y + iconSize + mm(1.2);
      block.push(t1);
      var yy = t1.y + t1.h + mm(0.8);
      if (divOk) { var dw = Math.min(tw * 0.6, mm(26)); var dv = X.divider(env, t.divider, al === 'center' ? tx + (tw - dw) / 2 : tx, yy, dw, t.accC, mm(0.8), al !== 'center'); if (dv) { block.push(dv); yy += dv.h + mm(0.4); } }
      if (hasSecond) block.push(env.text(X.labelSpec(t, { id: 'second-' + n, name: 'Second line ' + n, text: v.second, x: tx, y: yy, w: tw, h: inner.h * 0.3, size: Math.min(mm(3), inner.h * 0.16), min: mm(1.8), maxLines: 2, lineHeight: 1.15, tracking: Math.min(t.labelTrack, 0.2), align: al, color: t.accText })));
      env.place(block, inner, 'middle');
      L = L.concat(block);
    });
    if (v.guides !== false) L = P.cutMarks({ cells: cells, lines: !tags, color: '#9A96A2' }).concat(L);
    if (tags) L = L.concat(P.cutMarks({ holes: holes, name: 'Punch holes', id: 'punch-holes', color: '#9A96A2' }));
    page.layers = L;
    return { name: (tags ? 'Gift tags' : 'Labels') + ' — ' + lines[0], pages: [page] };
  }

  function register() {
  LE.makers.register({
    id: 'labels',
    name: 'Labels and gift tags',
    category: 'Print',
    summary: 'A sheet of labels for jars, books and school things, or gift tags with a punch hole.',
    keywords: ['labels', 'label sheet', 'gift tags', 'tags', 'jar labels', 'name labels', 'school labels', 'stickers', 'print', 'printable', 'pantry', 'jam'],
    sizes: ['a4', 'letter'],
    inputs: [
      { key: 'kind', label: 'Make', type: 'choice', default: 'labels', options: [{ id: 'labels', name: 'Labels' }, { id: 'tags', name: 'Gift tags' }] },
      { key: 'lines', label: 'Label text', type: 'list', max: 30, cellMax: 40, placeholder: 'Strawberry jam', hint: 'One label per line; the sheet repeats them to fill every space.' },
      { key: 'second', label: 'Second line', type: 'text', max: 48, placeholder: 'Homemade · June 2026' },
      { key: 'grid', label: 'Labels per sheet', type: 'choice', default: '21', options: [{ id: '8', name: '8 (2 × 4)' }, { id: '14', name: '14 (2 × 7)' }, { id: '21', name: '21 (3 × 7)' }, { id: '24', name: '24 (3 × 8)' }, { id: '30', name: '30 (3 × 10)' }, { id: '65', name: '65 (5 × 13)' }], hint: 'For labels. Gift tags come 9 to a sheet.' },
      { key: 'icon', label: 'Icon', type: 'choice', default: 'none', options: ICONS },
      { key: 'guides', label: 'Cut guides', type: 'toggle', default: true, hint: 'Crop marks and cut lines. Turn off for pre-cut label sheets.' },
      { key: 'accent', label: 'Colour', type: 'color' }
    ],
    styles: LE.makers.lux.styles([
      { id: 'clean', name: 'Clean' },
      { id: 'kraft', name: 'Kraft' },
      { id: 'pastel', name: 'Pastel' },
      { id: 'bold', name: 'Bold' },
      { id: 'ink', name: 'Ink saver' }
    ], ['botanical', 'classic', 'deco', 'scandi', 'swiss', 'retro', 'letterpress', 'natural', 'japandi', 'terracotta', 'candy', 'nocturne', 'mono', 'coastal', 'bauhaus', 'magazine', 'varsity', 'brutalist', 'aurora', 'neon'], { maison: 'Parfumerie', members: 'Cellar', degustation: 'Épicerie', heritage: 'Apothecary' }),
    sample: { values: { kind: 'labels', lines: ['Strawberry jam', 'Apricot jam', 'Lemon curd'], second: 'Homemade · June 2026', grid: '21', icon: 'cherry', guides: true } },
    build: function (v, env) {
      var W = env.W, H = env.H, C = env.color, P = env.print, mm = P.mm;
      if (!/^(clean|kraft|pastel|bold|ink)$/.test(env.style) && LE.makers.lux.THEMES[env.style]) return buildPack(v, env, LE.makers.lux.theme(env.style, C, v.accent));
      var style = env.style, th = P.theme(style === 'kraft' ? 'clean' : style, v.accent);
      if (style === 'kraft') { th.faint = '#D8B98E'; th.ink = '#3A2716'; th.muted = '#5A3F25'; th.accent = v.accent || '#7A4A22'; th.head = 'Libre Baskerville'; th.headWeight = 700; th.body = 'Kalam'; th.line = '#8A6440'; }
      var tags = v.kind === 'tags';
      var lines = v.lines && v.lines.length ? v.lines : [tags ? 'For you' : 'Label'];
      var page = env.page(th.bg), L = [], guides = [];
      var cells;
      if (tags) {
        cells = P.sheet(P.safe(12), { cols: 3, rows: 3, gx: mm(6), gy: mm(6) });
      } else {
        cells = P.labels(v.grid || '21') || P.labels('21');
      }
      var ink = th.ink;
      var small = Math.min(cells[0].w, cells[0].h) < mm(24);
      cells.forEach(function (c, i) {
        var text = lines[i % lines.length];
        var n = i + 1, pad = Math.max(mm(2.2), Math.min(c.w, c.h) * 0.09);
        var fill = style === 'ink' ? null : style === 'bold' ? (i % 3 === 0 ? th.accent : i % 3 === 1 ? th.accent3 : th.accent2) : style === 'pastel' ? [th.faint, '#FDF0F3', '#EEF8F5'][i % 3] : style === 'kraft' ? th.faint : null;
        var hole = null;
        if (tags) {
          var cut = Math.min(c.w * 0.22, mm(12));
          L.push(env.svg({ id: 'tag-' + n, name: 'Tag ' + n, x: c.x, y: c.y, w: c.w, h: c.h, markup: tagSvg(c.w, c.h, cut, fill || '#FFFFFF', fill ? null : (style === 'clean' ? th.accent : th.line), th.hair * 1.2) }));
          hole = { x: c.x + c.w / 2, y: c.y + mm(9), d: mm(5) };
          guides.push({ hole: hole });
        } else if (fill) {
          L.push(env.rect({ id: 'label-' + n, name: 'Label ' + n, x: c.x, y: c.y, w: c.w, h: c.h, radius: mm(small ? 1.5 : 2.5), fill: fill }));
        }
        var bg = fill || th.bg;
        var tInk = C.readable(bg, [ink, '#FFFFFF']);
        var inner = { x: c.x + pad, y: c.y + pad + (tags ? mm(14) : 0), w: c.w - 2 * pad, h: c.h - 2 * pad - (tags ? mm(14) : 0) };
        if (style === 'clean' && !tags) L.push(env.rect({ id: 'frame-' + n, name: 'Frame ' + n, x: c.x + pad * 0.45, y: c.y + pad * 0.45, w: c.w - pad * 0.9, h: c.h - pad * 0.9, radius: mm(1.5), fill: { type: 'none' }, stroke: { width: th.hair, color: C.ensure(th.accent, th.bg, 3) } }));
        if (style === 'ink' && !v.guides) L.push(env.rect({ id: 'frame-' + n, name: 'Outline ' + n, x: c.x, y: c.y, w: c.w, h: c.h, radius: mm(2), fill: { type: 'none' }, stroke: { width: th.hair, color: '#8C8C8C', dash: [mm(1), mm(1)] } }));
        var wide = inner.w / inner.h > 2.3;
        var iconId = v.icon && v.icon !== 'none' ? 'lucide:' + v.icon : '';
        var block = [];
        var iconSize = iconId ? Math.min(inner.h * (wide ? 0.62 : 0.3), inner.w * 0.3, mm(tags ? 16 : 14)) : 0;
        var tx = inner.x, tw = inner.w;
        var iconInk = style === 'bold' || style === 'ink' ? tInk : C.ensure(th.accent, bg, 3);
        if (iconId && wide) {
          L.push(env.icon(iconId, { id: 'icon-' + n, name: 'Icon ' + n, x: inner.x, y: inner.y + (inner.h - iconSize) / 2, w: iconSize, h: iconSize, color: iconInk, strokeWidth: 1.8 }));
          tx += iconSize + pad * 0.8; tw -= iconSize + pad * 0.8;
        } else if (iconId) {
          block.push(env.icon(iconId, { id: 'icon-' + n, name: 'Icon ' + n, x: inner.x + (inner.w - iconSize) / 2, y: 0, w: iconSize, h: iconSize, color: iconInk, strokeWidth: 1.8 }));
        }
        var align = wide && iconId ? 'left' : 'center';
        var hasSecond = !!v.second && inner.h > mm(9);
        var mainH = inner.h * (hasSecond ? 0.62 : 1) - (block.length ? iconSize + mm(1.5) : 0);
        var t1 = env.text({ id: 'text-' + n, name: 'Label text ' + n, text: text, x: tx, y: 0, w: tw, h: Math.max(mm(3), mainH), font: th.head, weight: th.headWeight, size: Math.min(mm(9), inner.h * 0.42), min: mm(2.4), maxLines: 3, lineHeight: 1.08, align: align, color: tInk });
        if (block.length) t1.y = block[0].y + iconSize + mm(1.5);
        block.push(t1);
        if (hasSecond) {
          var t2 = env.text({ id: 'second-' + n, name: 'Second line ' + n, text: v.second, x: tx, y: t1.y + t1.h + mm(0.8), w: tw, h: inner.h * 0.34, font: th.body, weight: style === 'kraft' ? 400 : 700, size: Math.min(mm(4), inner.h * 0.2), min: mm(1.9), maxLines: 2, lineHeight: 1.1, align: align, uppercase: style !== 'kraft', tracking: style !== 'kraft' ? 0.06 : 0, color: style === 'bold' ? tInk : C.ensure(th.muted, bg, 4.5) });
          block.push(t2);
        }
        env.place(block, inner, 'middle');
        L = L.concat(block);
      });
      if (v.guides !== false) L = P.cutMarks({ cells: cells, lines: !tags, color: style === 'ink' ? '#8C8C8C' : '#9A96A2' }).concat(L);
      if (tags) L = L.concat(P.cutMarks({ holes: guides.map(function (x) { return x.hole; }), name: 'Punch holes', id: 'punch-holes', color: style === 'ink' ? '#8C8C8C' : '#9A96A2' }));
      page.layers = L;
      return { name: (tags ? 'Gift tags' : 'Labels') + ' — ' + lines[0], pages: [page] };
    }
  });
  }
  /* The style pack (LE.makers.lux) lives in flyer.js; maker files load in any order. */
  if (LE.makers.lux) register(); else (LE.makers.luxWait = LE.makers.luxWait || []).push(register);
})();
