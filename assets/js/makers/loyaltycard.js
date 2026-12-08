/* Quick maker: loyalty stamp cards. Business-card size with bleed, a front with the business name and a back with
   5, 8 or 10 stamp slots and the reward. The holder's name and the card number are fields for Create many. */
(function () {
  'use strict';
  var LE = window.LE;
  if (!LE || !LE.makers) return;
  var M = LE.makers;

  var S = {
    cafe: { bg: '#F5EDE0', ink: '#3A2618', muted: '#6B5140', accent: '#B4532A', head: 'DM Serif Display', headW: 400, body: 'DM Sans', back: 'bg' },
    fresh: { bg: '#FFFFFF', ink: '#14301F', muted: '#4B6253', accent: '#177A4C', head: 'Plus Jakarta Sans', headW: 800, body: 'Plus Jakarta Sans', back: 'accent' },
    bold: { bg: '#16131C', ink: '#FFFFFF', muted: '#CFCBD8', accent: '#FFD23F', head: 'Archivo Black', headW: 400, caps: 1, headK: 0.86, body: 'Archivo', back: 'bg' },
    soft: { bg: '#FBEFF2', ink: '#3B2A38', muted: '#6C5767', accent: '#B8477A', head: 'Fraunces', headW: 700, body: 'Nunito', back: 'bg' }
  };
  var ICONS = [{ id: 'number', name: 'Numbers' }, { id: 'coffee', name: 'Cup' }, { id: 'star', name: 'Star' }, { id: 'heart', name: 'Heart' }, { id: 'scissors', name: 'Scissors' }, { id: 'paw-print', name: 'Paw' }, { id: 'pizza', name: 'Pizza' }];
  var LIST = [['name', 'no'], ['Amara Okafor', '0001'], ['Daniel Kim', '0002'], ['Fatima Al-Sayed', '0003'], ['George Papadopoulos', '0004'], ['Hye-jin Park', '0005'], ['Ibrahim Diallo', '0006'],
    ['Julia Nowak', '0007'], ['Kofi Boateng', '0008'], ['Lucía Hernández', '0009'], ['Mohammed Rahman', '0010'], ['Nadia Petrenko', '0011'], ['Oluwaseun Adeyemi-Williams', '0012']];

  /* ---------- Looks (docs/MAKERS.md, "Luxury looks"): a house mark on the front, the stamps on the back ---------- */
  function buildLook(v, env, K, X, lk) {
    var W = env.W, H = env.H, C = env.color, mm = env.print.mm;
    if (v.accent) lk.accent = v.accent;
    var b = mm(env.size.id === 'card-us' ? 3.175 : 3), tw = W - 2 * b, th = H - 2 * b, T = { x: b, y: b, w: tw, h: th }, u = Math.min(tw, th) / 100;
    var bg = X.under(C, lk), dark = C.isDark(bg), lux = lk.group === 'luxury', small = lk.small || lk.body;
    var ink = C.ensure(lk.ink, bg, 7), muted = C.readable(bg, [C.ensure(lk.muted, bg, 4.6), ink]);
    var acc = C.ensure(lk.accent, bg, 3), accText = C.ensure(lk.accent, bg, 4.6), P = lk.foil || acc, foil = lk.foil ? X.foilFill(C, lk.foil, bg, 14) : null;
    var safe = Math.max(mm(5), ((X.INNER[lk.orn] || 0) + 3) * u), inner = { x: b + safe, y: b + safe, w: tw - 2 * safe, h: th - 2 * safe };
    var n = Math.max(5, Math.min(10, parseInt(v.stamps, 10) || 10)), reward = v.reward || 'Collect ' + n + ' stamps for a reward';
    var col = { P: P, acc: acc, ink: ink, bg: bg, compact: true }, left = !!lk.left;

    function front() {
      var vals = {}, L = [X.ornament(env, lk, T, b, u, col)], al = left ? 'left' : 'center';
      var mid = [];
      if (v.logo) mid.push({ h: mm(11), fixed: true, gap: mm(2), make: function (x, y, w, h) { return K.logo(env, v.logo, { x: x, y: y, w: w, h: h }, { align: al }); } });
      else if (lux) mid.push({ h: mm(11), fixed: true, gap: mm(1.6), make: function (x, y, w, h) {
        var r = h / 2, cx = left ? x + r : x + w / 2, cy = y + r, A = X.art(env), crest = lk.orn === 'crest';
        if (crest) A.shield(cx, cy, h * 0.8, h, P, Math.max(1.2, mm(0.12)), lk.ink); else if (lk.orn === 'laurel') A.laurel(cx, cy, r, P, { leaves: 10, span: 2.2, leaf: r * 0.18 }); else A.ring(cx, cy, r, P, Math.max(1.2, mm(0.1)), true);
        return [X.layer(env, A, 'mark-ornament', 'Monogram ring'), env.text({ id: 'monogram', name: 'Monogram', text: K.initials(v.business, 2) || 'A', x: cx - r * 0.8, y: cy - r * 0.62, w: r * 1.6, h: r * 1.24, font: crest ? 'Cinzel' : lk.head, weight: lk.headW || 400, size: r * 0.7, min: r * 0.3, maxLines: 1, align: 'center', valign: 'middle',
          color: crest ? C.ensure(lk.accent, lk.ink, 4.6) : accText, fill: crest ? X.foilFill(C, lk.foil, lk.ink, 14) : foil })];
      } });
      mid.push({ id: 'business', name: 'Business', text: v.business, font: lk.head, weight: lk.headW || 400, size: mm(lux ? 4.4 : 5.6), min: mm(2.8), maxLines: 2, lineHeight: 1.08, uppercase: !!lk.caps || lux, tracking: lk.caps || lux ? Math.max(0.14, lk.track || 0) : -0.01,
        color: foil && dark ? accText : ink, fill: foil && dark ? foil : null, gap: mm(1.2), input: 'business' });
      if (v.tagline) mid.push({ id: 'tagline', name: 'Line under the name', text: v.tagline, font: lk.body, weight: lk.bodyW || 400, italic: lux, size: mm(2.4), min: mm(1.8), maxLines: 2, color: muted, gap: mm(2.2), input: 'tagline' });
      mid.push({ id: 'kind', name: 'Card type', text: lux ? 'Privilege card' : 'Loyalty card', font: small, weight: 500, size: mm(1.9), min: mm(1.6), maxLines: 1, uppercase: true, tracking: 0.32, color: accText });
      L = L.concat(K.column(env, inner, al, { mid: mid, bottom: v.contact ? [{ id: 'contact', name: 'Address or website', text: v.contact, font: small, weight: 400, size: mm(1.95), min: mm(1.6), maxLines: 1, uppercase: lux, tracking: lux ? 0.1 : 0, color: muted }] : null }, vals, mm(1.6)));
      return { layers: L.filter(Boolean), bg: X.background(lk), values: vals };
    }
    function back() {
      var vals = {}, L = [X.ornament(env, lk, T, b, u, col)];
      var head = env.text({ id: 'reward', name: 'Reward', text: reward, x: inner.x, y: inner.y, w: inner.w, font: lk.name || lk.head, weight: lk.nameW || 400, italic: !!lk.nameI, size: mm(3.4 * Math.min(1.2, lk.nameK || 1)), min: mm(2.2), maxLines: 2, lineHeight: 1.1, align: 'center',
        color: foil && dark ? accText : ink, fill: foil && dark ? foil : null });
      L.push(head);
      var cols = n === 8 ? 4 : 5, rows = Math.ceil(n / cols), gap = mm(2), footH = mm(5.8);
      var gy = head.y + head.h + mm(2.2), gh = inner.y + inner.h - footH - mm(1.8) - gy;
      var d = Math.min((inner.w - gap * (cols - 1)) / cols, (gh - gap * (rows - 1)) / rows), gw = d * cols + gap * (cols - 1), gx = inner.x + (inner.w - gw) / 2, oy = gy + (gh - (d * rows + gap * (rows - 1))) / 2;
      var A = X.art(env), sw = Math.max(1.6, mm(0.16));
      for (var i = 0; i < n; i++) {
        var x = gx + (i % cols) * (d + gap), y = oy + Math.floor(i / cols) * (d + gap), last = i === n - 1, cx = x + d / 2, cy = y + d / 2;
        if (last) A.circle(cx, cy, d / 2, P);
        else if (lux) { A.circle(cx, cy, d / 2, P, sw); A.circle(cx, cy, d / 2 - mm(0.6), P, sw * 0.45); }
        else A.circle(cx, cy, d / 2, acc, sw, { dash: (mm(0.8)) + ' ' + (mm(0.6)) });
        var on = last ? C.readable(lk.foil ? C.mix(X.foilTone(lk.foil), '#FFFFFF', 0.1) : acc, [bg, '#111111', '#FFFFFF']) : C.ensure(C.mix(bg, ink, 0.6), bg, 4.5);
        if (last) L.push(env.icon('lucide:gift', { id: 'slot-icon-' + (i + 1), name: 'Reward', x: x + d * 0.27, y: y + d * 0.27, w: d * 0.46, h: d * 0.46, color: on, strokeWidth: 2 }));
        else if (v.icon && v.icon !== 'number') L.push(env.icon('lucide:' + v.icon, { id: 'slot-icon-' + (i + 1), name: 'Stamp mark ' + (i + 1), x: x + d * 0.3, y: y + d * 0.3, w: d * 0.4, h: d * 0.4, color: on, strokeWidth: 1.6 }));
        else L.push(env.text({ id: 'slot-n-' + (i + 1), name: 'Stamp number ' + (i + 1), text: lux ? ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'][i] : String(i + 1), x: x, y: y, w: d, h: d, font: lux ? lk.head : lk.body, weight: lux ? (lk.headW || 400) : 700, size: d * (lux ? 0.3 : 0.36), min: d * 0.18, maxLines: 1, align: 'center', valign: 'middle', color: on }));
        L.push(env.rect({ id: 'slot-' + (i + 1), name: 'Stamp ' + (i + 1), x: x, y: y, w: d, h: d, fill: { type: 'none' } }));
      }
      L.splice(2, 0, X.layer(env, A, 'stamps', 'Stamp rings'));
      var fy = inner.y + inner.h - footH, nw = v.number ? inner.w * 0.28 : 0, lw = inner.w - nw - (nw ? mm(3) : 0);
      L.push(env.text({ id: 'name-label', name: 'Name label', text: 'Name', x: inner.x, y: fy + footH - mm(3.1), w: mm(11), font: small, weight: 500, size: mm(1.7), min: mm(1.5), maxLines: 1, uppercase: true, tracking: 0.18, color: muted }));
      if (v.holder) L.push(K.field(env.text({ id: 'holder', name: 'Holder', text: v.holder, x: inner.x + mm(11), y: fy, w: lw - mm(11), h: footH - mm(0.6), font: lk.body, weight: 600, size: mm(2.6), min: mm(1.8), maxLines: 1, valign: 'bottom', color: ink }), 'name', vals, { min: mm(1.6) }));
      L.push(env.line({ id: 'name-line', name: 'Name line', x: inner.x + mm(11), y: fy + footH, w: lw - mm(11), width: Math.max(2, mm(0.12)), color: C.mix(bg, ink, 0.5) }));
      if (v.number) L.push(K.field(env.text({ id: 'number', name: 'Card number', text: v.number, x: inner.x + inner.w - nw, y: fy, w: nw, h: footH, font: 'JetBrains Mono', weight: 600, size: mm(2.4), min: mm(1.7), maxLines: 1, align: 'right', valign: 'bottom', color: muted }), 'no', vals, { min: mm(1.6) }));
      return { layers: L.filter(Boolean), bg: X.background(lk), values: vals };
    }
    var F = front(), B = back(), mark = dark ? '#FFFFFF' : '#1A1A1A';
    var pages = [F, B].map(function (sd) { var p = env.page(sd.bg); p.layers = sd.layers.concat(K.trimMarks(env, b, { color: mark })); p.values = sd.values; return p; });
    var flat = function (sd) { return { layers: sd.layers, bg: lk.bg2 ? { type: 'linear', angle: 160, colors: [lk.bg, lk.bg2] } : lk.bg, values: sd.values }; };
    return { name: 'Loyalty card — ' + v.business, pages: pages.concat(K.sheets(env, { paper: v.paper, W: W, H: H, trim: { w: tw, h: th }, bleed: b, title: 'Loyalty cards', sides: [flat(F), flat(B)] })) };
  }

  function go(K, X) {
    M.register({
      id: 'loyaltycard',
      name: 'Loyalty card',
      category: 'Business',
      summary: 'A stamp card with 5, 8 or 10 stamps and a reward, front and back, with a print sheet.',
      keywords: ['loyalty card', 'stamp card', 'punch card', 'reward card', 'coffee card', 'cafe', 'salon', 'shop', 'buy 9 get 1 free', 'print'],
      sizes: [K.size('card-85x55', '85×55', 85, 55, 3), K.size('card-us', '3.5×2 in', 88.9, 50.8, 3.175)],
      maxPages: 4,
      inputs: [
        { key: 'business', label: 'Business', type: 'text', required: true, max: 36, placeholder: 'Harbour Coffee' },
        { key: 'tagline', label: 'Line under it', type: 'text', max: 50, placeholder: 'Roasted here every morning' },
        { key: 'stamps', label: 'Stamps', type: 'choice', default: '10', options: [{ id: '5', name: '5' }, { id: '8', name: '8' }, { id: '10', name: '10' }] },
        { key: 'reward', label: 'Reward', type: 'text', max: 60, placeholder: 'Your 10th coffee is free' },
        { key: 'icon', label: 'Stamp slots show', type: 'choice', default: 'number', options: ICONS },
        { key: 'contact', label: 'Address or website', type: 'text', max: 60, placeholder: '8 Quay Street · harbourcoffee.example' },
        { key: 'holder', label: 'Holder’s name', type: 'text', max: 40, hint: 'Leave empty for a line to write on. For named cards from a list, use the button below.' },
        { key: 'number', label: 'Card number', type: 'text', max: 12 },
        { key: 'logo', label: 'Logo', type: 'photo' },
        { key: 'paper', label: 'Print sheets', type: 'choice', default: 'none', options: [{ id: 'none', name: 'None' }, { id: 'a4', name: 'A4' }, { id: 'letter', name: 'US Letter' }] },
        { key: 'accent', label: 'Colour', type: 'color' }
      ],
      styles: X.styles([{ id: 'cafe', name: 'Café', hint: 'Warm paper, a serif name and terracotta stamps.' }, { id: 'fresh', name: 'Fresh', hint: 'White and green with a colour band.' },
        { id: 'bold', name: 'Bold', hint: 'Black card, yellow stamps, heavy capitals.' }, { id: 'soft', name: 'Soft', hint: 'Blush pink with a gentle serif.' }]),
      sample: { values: { business: 'Harbour Coffee', tagline: 'Roasted here every morning', stamps: '10', reward: 'Your 10th coffee is free', icon: 'coffee', contact: '8 Quay Street · harbourcoffee.example', paper: 'none' } },
      ui: K.many('loyaltycard', LIST, { holder: 0, number: 1 }, 1),
      build: function (v, env) {
        if (!S[env.style] && X.look(env.style)) return buildLook(v, env, K, X, X.look(env.style));
        var W = env.W, H = env.H, C = env.color, mm = env.print.mm, style = env.style;
        var T = Object.assign({}, S[style] || S.cafe);
        if (v.accent) T.accent = v.accent;
        var b = mm(env.size.id === 'card-us' ? 3.175 : 3), pad = mm(5), hk = T.headK || 1;
        var inner = { x: b + pad, y: b + pad, w: W - 2 * (b + pad), h: H - 2 * (b + pad) };
        var n = Math.max(5, Math.min(10, parseInt(v.stamps, 10) || 10));
        var reward = v.reward || 'Collect ' + n + ' stamps for a reward';

        function side(isBack) {
          var bg = isBack && T.back === 'accent' ? T.accent : T.bg, vals = {}, L = [];
          var ink = C.readable(bg, [T.ink, '#FFFFFF']), muted = C.readable(bg, [T.muted, ink]), acc = C.ensure(isBack && T.back === 'accent' ? ink : T.accent, bg, 4.5);
          if (!isBack) {
            if (style === 'fresh') L.push(env.rect({ id: 'band', name: 'Colour band', x: 0, y: H - b - mm(9), w: W, h: b + mm(9), fill: T.accent }));
            if (style === 'bold') L.push(env.rect({ id: 'band', name: 'Accent line', x: inner.x, y: inner.y, w: mm(12), h: mm(1.2), fill: acc }));
            var foot = style === 'fresh' ? C.readable(T.accent, ['#FFFFFF', T.ink]) : muted;
            L = L.concat(K.column(env, style === 'fresh' ? { x: inner.x, y: inner.y, w: inner.w, h: H - b - mm(9) - inner.y - mm(2) } : inner, style === 'bold' || style === 'fresh' ? 'left' : 'center', {
              mid: [
                v.logo ? { h: mm(12), fixed: true, gap: mm(2), make: function (x, y, w, h) { return K.logo(env, v.logo, { x: x, y: y, w: w, h: h }, { align: style === 'bold' || style === 'fresh' ? 'left' : 'center' }); } } : null,
                { id: 'business', name: 'Business', text: v.business, font: T.head, weight: T.headW, size: mm(7.4 * hk), min: mm(3.4), maxLines: 2, lineHeight: 1.05, uppercase: !!T.caps, color: ink, gap: mm(1.4), input: 'business' },
                v.tagline ? { id: 'tagline', name: 'Line under the name', text: v.tagline, font: T.body, weight: 400, size: mm(2.7), min: mm(2), maxLines: 2, color: muted, gap: mm(3), input: 'tagline' } : null,
                { id: 'kind', name: 'Card type', text: 'Loyalty card', font: T.body, weight: 700, size: mm(2.2), min: mm(1.8), maxLines: 1, uppercase: true, tracking: 0.2, color: acc }
              ]
            }, vals, mm(2)));
            if (v.contact) L.push(env.text({ id: 'contact', name: 'Address or website', text: v.contact, x: inner.x, y: H - b - mm(style === 'fresh' ? 7.6 : 8.4), w: inner.w, h: mm(4), font: T.body, weight: style === 'fresh' ? 700 : 400, size: mm(2.3), min: mm(1.8), maxLines: 1,
              align: style === 'bold' || style === 'fresh' ? 'left' : 'center', valign: 'middle', color: foot }));
            return { layers: L, bg: bg, values: vals };
          }
          /* The back: the reward, the slots, and who the card belongs to. */
          var cols = n === 8 ? 4 : 5, rows = Math.ceil(n / cols), gap = mm(2.2);
          var head = env.text({ id: 'reward', name: 'Reward', text: reward, x: inner.x, y: inner.y, w: inner.w, font: T.head, weight: T.headW, size: mm(3.6 * hk), min: mm(2.3), maxLines: 2, lineHeight: 1.1, uppercase: !!T.caps, align: 'center', color: ink });
          L.push(head);
          var footH = mm(6.2), gy = head.y + head.h + mm(2.6), gh = inner.y + inner.h - footH - mm(2) - gy;
          var d = Math.min((inner.w - gap * (cols - 1)) / cols, (gh - gap * (rows - 1)) / rows), gw = d * cols + gap * (cols - 1), gx = inner.x + (inner.w - gw) / 2, oy = gy + (gh - (d * rows + gap * (rows - 1))) / 2;
          for (var i = 0; i < n; i++) {
            var x = gx + (i % cols) * (d + gap), y = oy + Math.floor(i / cols) * (d + gap), last = i === n - 1;
            L.push(env.ellipse({ id: 'slot-' + (i + 1), name: 'Stamp ' + (i + 1), x: x, y: y, w: d, h: d, fill: last ? acc : { type: 'none' }, stroke: { width: Math.max(2, mm(0.25)), color: acc, dash: last ? null : [mm(0.9), mm(0.7)] } }));
            var on = last ? C.readable(acc, [bg, '#FFFFFF', '#111111']) : C.mix(bg, ink, 0.55);
            if (last) L.push(env.icon('lucide:gift', { id: 'slot-icon-' + (i + 1), name: 'Reward', x: x + d * 0.26, y: y + d * 0.26, w: d * 0.48, h: d * 0.48, color: on, strokeWidth: 2 }));
            else if (v.icon && v.icon !== 'number') L.push(env.icon('lucide:' + v.icon, { id: 'slot-icon-' + (i + 1), name: 'Stamp mark ' + (i + 1), x: x + d * 0.29, y: y + d * 0.29, w: d * 0.42, h: d * 0.42, color: on, strokeWidth: 1.8 }));
            else L.push(env.text({ id: 'slot-n-' + (i + 1), name: 'Stamp number ' + (i + 1), text: String(i + 1), x: x, y: y, w: d, h: d, font: T.body, weight: 700, size: d * 0.36, min: d * 0.2, maxLines: 1, align: 'center', valign: 'middle', color: C.ensure(on, bg, 4.5) }));
          }
          var fy = inner.y + inner.h - footH, nw = v.number ? inner.w * 0.28 : 0, lw = inner.w - nw - (nw ? mm(3) : 0);
          var lab = env.text({ id: 'name-label', name: 'Name label', text: 'Name', x: inner.x, y: fy + footH - mm(3.2), w: mm(11), font: T.body, weight: 700, size: mm(1.9), min: mm(1.6), maxLines: 1, uppercase: true, tracking: 0.14, color: muted });
          L.push(lab);
          if (v.holder) L.push(K.field(env.text({ id: 'holder', name: 'Holder', text: v.holder, x: inner.x + mm(11), y: fy, w: lw - mm(11), h: footH - mm(0.6), font: T.body, weight: 700, size: mm(2.8), min: mm(1.9), maxLines: 1, valign: 'bottom', color: ink }), 'name', vals, { min: mm(1.7) }));
          L.push(env.line({ id: 'name-line', name: 'Name line', x: inner.x + mm(11), y: fy + footH, w: lw - mm(11), width: Math.max(2, mm(0.15)), color: C.mix(bg, ink, 0.5) }));
          if (v.number) L.push(K.field(env.text({ id: 'number', name: 'Card number', text: v.number, x: inner.x + inner.w - nw, y: fy, w: nw, h: footH, font: 'JetBrains Mono', weight: 700, size: mm(2.6), min: mm(1.8), maxLines: 1, align: 'right', valign: 'bottom', color: muted }), 'no', vals, { min: mm(1.7) }));
          return { layers: L, bg: bg, values: vals };
        }

        var F = side(false), B = side(true), pages = [F, B].map(function (sd) {
          var p = env.page(sd.bg);
          p.layers = sd.layers.concat(K.trimMarks(env, b, { color: C.isDark(sd.bg) ? '#FFFFFF' : style === 'fresh' ? '#8A8A8A' : '#1A1A1A' }));
          p.values = sd.values;
          return p;
        });
        return { name: 'Loyalty card — ' + v.business, pages: pages.concat(K.sheets(env, { paper: v.paper, W: W, H: H, trim: { w: W - 2 * b, h: H - 2 * b }, bleed: b, title: 'Loyalty cards', sides: [F, B] })) };
      }
    });
  }
  /* Needs the print kit and the look library; both load in any order. */
  var started = false;
  function boot() { if (started || !M.kit || !M.luxe) return; started = true; go(M.kit, M.luxe); }
  (M.kitWait = M.kitWait || []).push(boot); (M.luxeWait = M.luxeWait || []).push(boot); boot();
})();
