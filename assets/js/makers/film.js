/* Quick maker: film-camera looks (V6). The look is data on the photo layer (adjust and filter), never baked. */
(function () {
  'use strict';
  var LE = window.LE;
  if (!LE || !LE.makers) return;

  var STAMP = '#FF9A3D';
  var LOOKS = {
    film: { warmth: 12, contrast: 6, saturation: -8, vignette: 0.24, grain: 16, fade: 14, highlights: -6 },
    instant: { warmth: 16, contrast: -6, saturation: -12, vignette: 0.16, grain: 8, fade: 22, exposure: 0.04 },
    flash: { exposure: 0.1, contrast: 24, saturation: 14, vignette: 0.46, grain: 22, highlights: 8, shadows: -10 },
    strip: { warmth: 8, contrast: 10, saturation: -14, vignette: 0.2, grain: 18, fade: 10 }
  };

  /* More looks. base picks the layout: the four first ones, or mat (a gallery print in a bevelled mat), slide (a slide
     mount), square (a 6 x 6 medium-format frame), darkroom (a fibre print with the filed negative-carrier edge),
     half (two half-frame shots side by side), contact (a contact sheet of up to four frames), wide (a wide instant print). */
  var MORE = {
    /* Luxury */
    platinum: { name: 'Platinum print', group: 'luxury', base: 'mat', bg: '#D9D3C8', mat: '#F7F4EE', ink: '#3B352D', adjust: { saturation: -100, contrast: 6, warmth: 18, fade: 10, grain: 4, splitHighlightHue: 38, splitHighlightAmount: 10 }, serif: 'Cormorant Garamond', edition: 'Platinum-palladium print' },
    museum: { name: 'Museum frame', group: 'luxury', base: 'mat', bg: '#2B2A28', mat: '#F5F2EC', moulding: '#111111', ink: '#E8E2D6', adjust: { contrast: 6, saturation: -10, fade: 4 }, serif: 'Cormorant Garamond', edition: 'Archival pigment print' },
    gallerywhite: { name: 'Gallery white', group: 'luxury', base: 'mat', bg: '#EFEDE8', mat: '#FFFFFF', ink: '#2A2825', adjust: { contrast: 4, saturation: -4 }, serif: 'Inter', edition: 'Edition of one' },
    darkroom: { name: 'Darkroom fibre', group: 'luxury', base: 'darkroom', bg: '#151413', paper: '#F3F0E8', ink: '#E9E4DA', adjust: { saturation: -100, contrast: 24, grain: 14, black: 8 }, serif: 'Cormorant Garamond' },
    cyanotype: { name: 'Cyanotype', group: 'luxury', base: 'mat', bg: '#E6E2D8', mat: '#F4F1E8', ink: '#1E3550', adjust: { saturation: -100, contrast: 10, fade: 8, splitShadowHue: 212, splitShadowAmount: 70, splitHighlightHue: 205, splitHighlightAmount: 40 }, serif: 'Cormorant Garamond', edition: 'Cyanotype on cotton rag' },
    silver: { name: 'Silver 6 x 6', group: 'luxury', base: 'square', bg: '#E9E6E0', ink: '#24221F', adjust: { saturation: -100, contrast: 16, grain: 10 }, serif: 'Cormorant Garamond' },
    noir: { name: 'Noir', group: 'luxury', base: 'square', bg: '#0C0C0C', ink: '#EDE8DE', adjust: { saturation: -100, contrast: 30, grain: 12, vignette: 0.3 }, serif: 'Italiana' },
    sepia: { name: 'Sepia salon', group: 'luxury', base: 'mat', bg: '#CDBBA0', mat: '#F3EBDD', ink: '#3E2C1A', adjust: { saturation: -100, warmth: 40, fade: 12, grain: 8, vignette: 0.2 }, serif: 'Playfair Display', edition: 'Toned silver gelatin print' },
    riviera: { name: 'Riviera instant', group: 'luxury', base: 'instant', bg: '#D7E3E6', adjust: { warmth: 10, fade: 16, saturation: -6, exposure: 0.04 }, capFont: 'Cormorant Garamond', capItalic: true },
    atelier: { name: 'Atelier strip', group: 'luxury', base: '35mm', bg: '#EFE8DC', adjust: { saturation: -100, contrast: 14, grain: 10 }, capFont: 'Cormorant Garamond', capItalic: true, noLeak: true },

    /* Film stocks and formats */
    warm: { name: 'Warm portrait 400', base: '35mm', bg: '#EFE3D2', adjust: { warmth: 20, contrast: 2, saturation: -4, fade: 10, grain: 12, highlights: -8 } },
    tungsten: { name: 'Tungsten 800', base: '35mm', bg: '#1C1E24', adjust: { temperature: -18, contrast: 12, saturation: 6, grain: 20, splitHighlightHue: 8, splitHighlightAmount: 30, vignette: 0.3 }, edgeColor: '#E85A3A' },
    bw: { name: 'Black and white 400', base: '35mm', bg: '#E4E1DB', adjust: { saturation: -100, contrast: 26, grain: 22 }, noLeak: true },
    slidefilm: { name: 'Slide film', base: 'slide', bg: '#2A2C30', adjust: { saturation: 26, contrast: 18, vignette: 0.15, black: 6 } },
    expired: { name: 'Expired film', base: 'disposable', bg: '#2A2420', adjust: { fade: 24, saturation: -10, warmth: 8, tint: 14, grain: 26, vignette: 0.35 } },
    cross: { name: 'Cross-process', base: 'disposable', bg: '#171A15', adjust: { contrast: 26, saturation: 30, tint: -18, splitShadowHue: 180, splitShadowAmount: 30, splitHighlightHue: 60, splitHighlightAmount: 30 } },
    lomo: { name: 'Toy camera', base: 'square', bg: '#F0ECE4', ink: '#2A2622', adjust: { saturation: 30, contrast: 24, vignette: 0.75, grain: 14 }, serif: 'Caveat', colour: true },
    square: { name: 'Square instant', base: 'instant', bg: '#EAE4F0', adjust: { fade: 18, warmth: 8, saturation: -8 } },
    wide: { name: 'Wide instant', base: 'wide', bg: '#E7E1D6', adjust: { fade: 16, warmth: 12, saturation: -6 } },
    half: { name: 'Half frame', base: 'half', bg: '#EAE6DE', adjust: { warmth: 10, fade: 10, grain: 16, saturation: -6 } },
    slide: { name: 'Slide mount', base: 'slide', bg: '#E5E2DC', adjust: { saturation: 14, contrast: 10 } },
    contact: { name: 'Contact sheet', base: 'contact', bg: '#111110', adjust: { saturation: -100, contrast: 18, grain: 14 } },
    negative: { name: 'Colour negative', base: 'strip', bg: '#E9E1D2', strip: '#8A4A1E', adjust: { warmth: 14, contrast: 8, saturation: -4, grain: 18, fade: 6 }, edgeColor: '#F0B060' },
    night: { name: 'Night flash', base: 'disposable', bg: '#0B0B0C', adjust: { exposure: 0.06, contrast: 34, saturation: 10, vignette: 0.6, grain: 24, shadows: -20 } },
    summer: { name: 'Summer instant', base: 'instant', bg: '#F2E2B8', adjust: { warmth: 26, fade: 22, saturation: -10, exposure: 0.06 } },
    medium: { name: 'Medium format colour', base: 'square', bg: '#ECE8E1', ink: '#24221F', adjust: { contrast: 6, saturation: -6, warmth: 6, grain: 6 }, serif: 'Inter', colour: true }
  };
  var LUX = ['platinum', 'museum', 'gallerywhite', 'darkroom', 'cyanotype', 'silver', 'noir', 'sepia', 'riviera', 'atelier'];
  var REST = ['warm', 'tungsten', 'bw', 'slidefilm', 'expired', 'cross', 'lomo', 'square', 'wide', 'half', 'slide', 'contact', 'negative', 'night', 'summer', 'medium'];

  function holes(env, x, y, w, h, horizontal, color, pitch) {
    var out = [], hw = horizontal ? pitch * 0.5 : h, hh = horizontal ? w : pitch * 0.5;
    var n = Math.floor((horizontal ? w : h) / pitch);
    var off = ((horizontal ? w : h) - n * pitch) / 2 + pitch * 0.25;
    var d = '';
    for (var i = 0; i < n; i++) {
      var a = off + i * pitch;
      var rx = horizontal ? a : 0, ry = horizontal ? 0 : a, ww = horizontal ? pitch * 0.5 : w, hh2 = horizontal ? h : pitch * 0.5;
      d += '<rect x="' + rx.toFixed(1) + '" y="' + ry.toFixed(1) + '" width="' + ww.toFixed(1) + '" height="' + hh2.toFixed(1) + '" rx="' + (Math.min(ww, hh2) * 0.22).toFixed(1) + '" fill="' + color + '"/>';
    }
    return env.svg({ id: 'sprockets', name: 'Sprocket holes', markup: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + Math.round(w) + ' ' + Math.round(h) + '">' + d + '</svg>', x: x, y: y, w: Math.round(w), h: Math.round(h) });
  }

  LE.makers.register({
    id: 'film',
    name: 'Film camera',
    category: 'Photo',
    summary: 'Your photo on 35mm, an instant print or a disposable, with a date stamp.',
    keywords: ['film', '35mm', 'analog', 'polaroid', 'instant', 'disposable', 'date stamp', 'vintage', 'retro', 'contact sheet', 'strip'],
    inputs: [
      { key: 'photos', label: 'Photos', type: 'photos', required: true, max: 4, hint: 'One photo, or up to four for the strip' },
      { key: 'stamp', label: 'Date stamp', type: 'toggle', default: true },
      { key: 'date', label: 'Date', type: 'date', hint: 'Taken from the photo when it knows' },
      { key: 'caption', label: 'Caption', type: 'text', max: 48, placeholder: 'summer, finally' },
      { key: 'backdrop', label: 'Backdrop', type: 'color' }
    ],
    styles: [
      { id: '35mm', name: '35mm' },
      { id: 'instant', name: 'Instant print' },
      { id: 'disposable', name: 'Disposable flash' },
      { id: 'strip', name: 'Contact strip' }
    ].concat(LUX.concat(REST).map(function (id) { var o = { id: id, name: MORE[id].name }; if (MORE[id].group) o.group = MORE[id].group; return o; })),
    sample: { values: { photos: ['sample:people-08', 'sample:travel-06', 'sample:street-01', 'sample:travel-05'], stamp: true, date: '1998-08-14', caption: 'summer, finally' } },
    build: function (v, env) {
      var W = env.W, H = env.H, C = env.color;
      var photos = v.photos || [];
      var date = v.date || env.today;
      var stampText = env.date.format(date, "'YY MM DD");
      var top = env.tall ? 200 : 72, bottom = env.tall ? 260 : 72;
      var L = [], page;
      var X = MORE[env.style] || {}, base = X.base || env.style;
      var LK = X.adjust ? { film: X.adjust, instant: X.adjust, flash: X.adjust, strip: X.adjust } : LOOKS;
      if (/^(mat|slide|square|darkroom|half|contact|wide)$/.test(base)) return more(v, env, X, base, stampText);
      function stamp(ph, size) {
        if (v.stamp === false) return [];
        var t = env.text({ id: 'date-stamp', name: 'Date stamp', text: stampText, x: ph.x + ph.w * 0.4, y: 0, w: ph.w * 0.6 - size * 0.9, font: 'Space Mono', weight: 700, size: size, min: size * 0.6, maxLines: 1, align: 'right', tracking: 0.06, color: STAMP, opacity: 0.92, shadow: { color: 'rgba(255,110,20,.75)', blur: size * 0.45, x: 0, y: 0 } });
        t.y = Math.round(ph.y + ph.h - t.h - size * 0.7);
        if (ph.rotation) t.rotation = ph.rotation;
        return [t];
      }
      function leak(ph, side) {
        var s = Math.max(ph.w, ph.h) * 0.7;
        return env.ellipse({ id: 'light-leak', name: 'Light leak', x: side ? ph.x + ph.w - s * 0.55 : ph.x - s * 0.45, y: ph.y + ph.h * 0.1 - s * 0.3, w: s, h: s, fill: { type: 'radial', colors: ['rgba(255,140,60,0.65)', 'rgba(255,90,40,0.18)', 'rgba(255,90,40,0)'] }, blend: 'screen', opacity: 0.85 });
      }
      function caption(x, y, w, ink, size, align) {
        if (!v.caption) return [];
        return [env.text({ id: 'caption', name: 'Caption', text: v.caption, x: x, y: y, w: w, font: X.capFont || 'Caveat', weight: X.capFont ? 500 : 700, italic: !!X.capItalic, size: size, min: size * 0.5, maxLines: 2, align: align || 'center', color: ink, balance: true })];
      }

      if (base === '35mm') {
        var bg = v.backdrop || X.bg || '#ECE6DA';
        page = env.page(bg);
        var landscape = env.square;
        var stripC = '#171513', band = landscape ? 70 : 64;
        var fw, fh, sx, sy, sw, sh;
        if (landscape) {
          sw = W; fw = W - 2 * 56; fh = Math.round(fw * 2 / 3); sh = fh + 2 * band;
        } else {
          fh = Math.round(Math.min((H - top - bottom) * 0.8, (W - 2 * band - 120) * 1.5)); fw = Math.round(fh * 2 / 3); sw = fw + 2 * band; sh = H;
        }
        var cap = caption(80, 0, W - 160, C.readable(bg, ['#1F1B16']), 76);
        var capH = cap.length ? cap[0].h + 40 : 0;
        if (landscape) { sx = 0; sy = Math.round(top + (H - top - bottom - sh - capH) / 2); } else { sx = Math.round((W - sw) / 2); sy = 0; }
        L.push(env.rect({ id: 'film', name: 'Film strip', x: sx, y: sy, w: sw, h: sh, fill: stripC }));
        if (landscape) {
          L.push(holes(env, sx, sy + band * 0.3, sw, band * 0.4, true, bg, 46));
          L.push(holes(env, sx, sy + sh - band * 0.7, sw, band * 0.4, true, bg, 46));
        } else {
          L.push(holes(env, sx + band * 0.3, sy, band * 0.4, sh, false, bg, 46));
          L.push(holes(env, sx + sw - band * 0.7, sy, band * 0.4, sh, false, bg, 46));
        }
        var fx = landscape ? 56 : sx + band, fy = landscape ? sy + band : Math.round(top + (H - top - bottom - fh - capH) / 2);
        var ph = env.photo({ id: 'photo', name: 'Photo', src: photos[0], x: fx, y: fy, w: fw, h: fh, adjust: LK.film, label: 'Add a photo' });
        L.push(ph);
        if (!X.noLeak) L.push(leak(ph, 0));
        var edge = 'LE 400   ▸ 12   12A';
        var et = landscape
          ? env.text({ id: 'edge', name: 'Edge marking', text: edge, x: fx + 20, y: sy + 6, w: fw * 0.6, font: 'Space Mono', weight: 700, size: 18, maxLines: 1, tracking: 0.1, color: X.edgeColor || '#E8902E' })
          : env.text({ id: 'edge', name: 'Edge marking', text: edge, x: 0, y: 0, w: 300, font: 'Space Mono', weight: 700, size: 14, maxLines: 1, tracking: 0.1, color: X.edgeColor || '#E8902E' });
        if (!landscape) { et.rotation = 90; et.x = sx + sw - band * 0.14 - et.w / 2; et.y = fy + 60 + et.w / 2 - et.h / 2; }
        L.push(et);
        L = L.concat(stamp(ph, 40));
        if (cap.length) { cap[0].y = (landscape ? sy + sh : fy + fh) + 40; if (!landscape) { cap[0].y = fy + fh + band + 24; } }
        if (!landscape && cap.length) {
          /* Caption sits on a label strip across the film, so it never lands on the sprockets. */
          var lbl = env.rect({ id: 'label', name: 'Caption label', x: 0, y: 0, w: Math.min(W - 120, cap[0].w + 80), h: cap[0].h + 30, fill: bg, rotation: -2 });
          lbl.x = (W - lbl.w) / 2; lbl.y = Math.min(H - bottom - lbl.h, fy + fh + 40);
          cap[0].y = lbl.y + 15; cap[0].rotation = -2;
          L.push(lbl);
        }
        L = L.concat(cap);
      } else if (base === 'instant') {
        var bd = v.backdrop || X.bg || '#E4D8C6';
        page = env.page(bd);
        var iw = Math.round(W * (env.square ? 0.66 : env.tall ? 0.82 : 0.78));
        var pad = Math.round(iw * 0.06), pw = iw - 2 * pad, foot = Math.round(iw * 0.24);
        var ih = pad + pw + foot;
        var ix = (W - iw) / 2, iy = Math.round(top + (H - top - bottom - ih) / 2);
        L.push(env.rect({ id: 'print', name: 'Instant print', x: ix, y: iy, w: iw, h: ih, fill: '#FFFDF8', rotation: 2, shadow: { color: 'rgba(40,28,10,.25)', blur: 44, x: 0, y: 18 } }));
        var ph2 = env.photo({ id: 'photo', name: 'Photo', src: photos[0], x: ix + pad, y: iy + pad, w: pw, h: pw, rotation: 2, adjust: LK.instant, label: 'Add a photo' });
        L.push(ph2);
        L = L.concat(stamp(ph2, 34));
        var c2 = caption(ix + pad, 0, pw, '#2B2620', 80);
        if (c2.length) { c2[0].rotation = 2; c2[0].y = Math.round(iy + pad + pw + (foot - c2[0].h) / 2); }
        L = L.concat(c2);
      } else if (base === 'disposable') {
        var dk = v.backdrop || X.bg || '#1A1918';
        page = env.page(dk);
        var bw = 22;
        var c3 = caption(80, 0, W - 160, C.readable(dk, ['#F4EFE6']), 70);
        var c3h = c3.length ? c3[0].h + 36 : 0;
        var dw = W - 2 * (env.tall ? 70 : 90), dh = Math.min(Math.round(dw * (env.square ? 0.72 : 1.32)), H - top - bottom - c3h - 2 * bw);
        var dx = (W - dw) / 2, dy = Math.round(top + (H - top - bottom - dh - c3h) / 2);
        L.push(env.rect({ id: 'print', name: 'Print border', x: dx - bw, y: dy - bw, w: dw + 2 * bw, h: dh + 2 * bw, fill: '#F7F4EE' }));
        var ph3 = env.photo({ id: 'photo', name: 'Photo', src: photos[0], x: dx, y: dy, w: dw, h: dh, adjust: LK.flash, label: 'Add a photo' });
        L.push(ph3);
        L = L.concat(stamp(ph3, 48));
        if (c3.length) { c3[0].y = dy + dh + bw + 30; }
        L = L.concat(c3);
      } else {
        var bs = v.backdrop || X.bg || '#E9E4DA';
        page = env.page(bs);
        var n = Math.max(3, Math.min(4, photos.length || 3));
        if (env.square) n = 3;
        var vertical = !env.square;
        var strip = X.strip || '#161412', gap = 18, band2 = 58;
        var c4 = caption(80, 0, W - 160, C.readable(bs, ['#1F1B16']), 64);
        var c4h = c4.length ? c4[0].h + 36 : 0;
        var frames = [], fwv, fhv, stx, sty, stw, sth;
        if (vertical) {
          sth = H - top - bottom - c4h;
          fhv = Math.floor((sth - 2 * 30 - gap * (n - 1)) / n);
          fwv = Math.min(Math.round(fhv * 1.42), W - 2 * band2 - 160);
          fhv = Math.min(fhv, Math.round(fwv / 1.42));
          sth = fhv * n + gap * (n - 1) + 60;
          stw = fwv + 2 * band2; stx = (W - stw) / 2; sty = Math.round(top + (H - top - bottom - sth - c4h) / 2);
          for (var i = 0; i < n; i++) frames.push({ x: stx + band2, y: sty + 30 + i * (fhv + gap), w: fwv, h: fhv });
        } else {
          stw = W; fwv = Math.floor((W - 60 - gap * (n - 1)) / n); fhv = Math.round(fwv * 1.3);
          sth = fhv + 2 * band2; stx = 0; sty = Math.round(top + (H - top - bottom - sth - c4h) / 2);
          for (var j = 0; j < n; j++) frames.push({ x: 30 + j * (fwv + gap), y: sty + band2, w: fwv, h: fhv });
        }
        L.push(env.rect({ id: 'film', name: 'Film strip', x: stx, y: sty, w: stw, h: sth, fill: strip }));
        if (vertical) {
          L.push(holes(env, stx + band2 * 0.28, sty, band2 * 0.4, sth, false, bs, 40));
          L.push(holes(env, stx + stw - band2 * 0.68, sty, band2 * 0.4, sth, false, bs, 40));
        } else {
          L.push(holes(env, stx, sty + band2 * 0.28, stw, band2 * 0.4, true, bs, 40));
          L.push(holes(env, stx, sty + sth - band2 * 0.68, stw, band2 * 0.4, true, bs, 40));
        }
        frames.forEach(function (f, k) {
          L.push(env.photo({ id: 'photo-' + (k + 1), name: 'Photo ' + (k + 1), src: photos[k], x: f.x, y: f.y, w: f.w, h: f.h, adjust: LK.strip, label: 'Photo ' + (k + 1), slot: 'frame' + (k + 1) }));
        });
        if (v.stamp !== false) L = L.concat(stamp(frames[n - 1], 30));
        if (c4.length) c4[0].y = sty + sth + 32;
        L = L.concat(c4);
      }
      page.layers = L;
      return { name: 'Film — ' + (v.caption || stampText), pages: [page] };
    }
  });

  /* The added formats. */
  function more(v, env, X, base, stampText) {
    var W = env.W, H = env.H, C = env.color, u = W / 100;
    var photos = v.photos || [];
    var top = env.tall ? 200 : 72, bottom = env.tall ? 260 : 72;
    var bg = v.backdrop || X.bg, page = env.page(bg), L = [];
    var onBg = C.readable(bg, [X.ink || '#1F1B16', '#1F1B16', '#F4EFE6']);
    var area = { x: 0, y: top, w: W, h: H - top - bottom };
    function stamp(ph, size) {
      if (v.stamp === false) return [];
      var t = env.text({ id: 'date-stamp', name: 'Date stamp', text: stampText, x: ph.x + ph.w * 0.4, y: 0, w: ph.w * 0.6 - size * 0.9, font: 'Space Mono', weight: 700, size: size, min: size * 0.6, maxLines: 1, align: 'right', tracking: 0.06, color: STAMP, opacity: 0.92, shadow: { color: 'rgba(255,110,20,.75)', blur: size * 0.45, x: 0, y: 0 } });
      t.y = Math.round(ph.y + ph.h - t.h - size * 0.7);
      return [t];
    }
    function cap(x, y, w, color, o) {
      if (!v.caption) return null;
      o = o || {};
      return env.text(Object.assign({ id: 'caption', name: 'Caption', text: v.caption, x: x, y: y, w: w, font: X.serif || 'Caveat', weight: X.serif === 'Inter' ? 500 : X.serif === 'Caveat' ? 700 : 400, italic: X.serif === 'Cormorant Garamond' || X.serif === 'Playfair Display', size: 48, min: 24, maxLines: 2, align: 'center', color: color, balance: true }, o));
    }
    function pic(i, b, extra) { return env.photo(Object.assign({ id: i ? 'photo-' + (i + 1) : 'photo', name: 'Photo' + (i ? ' ' + (i + 1) : ''), src: photos[i], x: b.x, y: b.y, w: b.w, h: b.h, adjust: X.adjust, label: 'Add a photo' }, extra || {})); }
    function fitBox(ar, maxW, maxH) { var w = maxW, h = w / ar; if (h > maxH) { h = maxH; w = h * ar; } return { w: Math.round(w), h: Math.round(h) }; }
    var c, ph;

    if (base === 'mat') {
      /* A print in a bevelled mat, with the museum label under it. */
      var lab = v.caption ? 120 : 60;
      var outerMax = fitBox(env.square ? 1 : 0.8, W - (env.square ? 180 : 140), area.h - lab - 40);
      var fx = (W - outerMax.w) / 2, fy = area.y + (area.h - lab - outerMax.h) / 2;
      if (X.moulding) { var mw = Math.round(outerMax.w * 0.04); L.push(env.rect({ id: 'moulding', name: 'Frame', x: fx - mw, y: fy - mw, w: outerMax.w + 2 * mw, h: outerMax.h + 2 * mw, fill: X.moulding, shadow: { color: 'rgba(0,0,0,.45)', blur: 40, x: 0, y: 18 } })); }
      L.push(env.rect({ id: 'mat', name: 'Mat', x: fx, y: fy, w: outerMax.w, h: outerMax.h, fill: X.mat, shadow: X.moulding ? null : { color: 'rgba(40,30,20,.22)', blur: 36, x: 0, y: 14 } }));
      var mx = Math.round(outerMax.w * 0.15), mtop = Math.round(outerMax.h * 0.14), mbot = Math.round(outerMax.h * 0.19);
      var win = { x: fx + mx, y: fy + mtop, w: outerMax.w - 2 * mx, h: outerMax.h - mtop - mbot };
      L.push(env.rect({ id: 'bevel', name: 'Bevel', x: win.x - 6, y: win.y - 6, w: win.w + 12, h: win.h + 12, fill: C.shade(X.mat, 0.06) }));
      ph = pic(0, win); L.push(ph);
      var ed = env.text({ id: 'edition', name: 'Edition', text: X.edition || 'Print', x: win.x, y: win.y + win.h + 22, w: win.w * 0.62, font: 'Inter', weight: 500, size: 15, min: 11, maxLines: 1, uppercase: true, tracking: 0.24, color: C.ensure(C.mix(X.mat, '#000000', 0.55), X.mat, 4.5) });
      L.push(ed);
      var no = env.text({ id: 'number', name: 'Number', text: '1/1', x: win.x + win.w - 160, y: win.y + win.h + 18, w: 160, font: 'Cormorant Garamond', weight: 500, italic: true, size: 24, min: 14, maxLines: 1, align: 'right', color: C.ensure(C.mix(X.mat, '#000000', 0.6), X.mat, 4.5) });
      L.push(no);
      c = cap(80, fy + outerMax.h + (X.moulding ? 70 : 44), W - 160, onBg, { size: 40, min: 22 });
      if (c) L.push(c);
    } else if (base === 'darkroom') {
      /* A fibre print: white paper border, then the black filed edge of the negative carrier round the image. */
      var pp = fitBox(env.square ? 1 : 0.8, W - 160, area.h - (v.caption ? 140 : 40));
      var px0 = (W - pp.w) / 2, py0 = area.y + (area.h - (v.caption ? 120 : 0) - pp.h) / 2;
      L.push(env.rect({ id: 'paper', name: 'Paper', x: px0, y: py0, w: pp.w, h: pp.h, fill: X.paper, shadow: { color: 'rgba(0,0,0,.5)', blur: 40, x: 0, y: 16 } }));
      var bw = Math.round(pp.w * 0.07), blk = { x: px0 + bw, y: py0 + bw, w: pp.w - 2 * bw, h: pp.h - 2 * bw };
      L.push(env.svg({ id: 'filed-edge', name: 'Filed edge', markup: filed(blk.w, blk.h, env.random), x: blk.x, y: blk.y, w: blk.w, h: blk.h }));
      var e = Math.round(blk.w * 0.035);
      ph = pic(0, { x: blk.x + e, y: blk.y + e, w: blk.w - 2 * e, h: blk.h - 2 * e }); L.push(ph);
      c = cap(80, py0 + pp.h + 40, W - 160, onBg, { size: 44 });
      if (c) L.push(c);
    } else if (base === 'square') {
      /* 6 x 6 frame: a black film border with notches and edge print, on a light table or a dark ground. */
      var sq = Math.round(Math.min(W - 160, area.h - (v.caption ? 140 : 40)));
      var sx = (W - sq) / 2, sy = area.y + (area.h - (v.caption ? 120 : 0) - sq) / 2;
      L.push(env.rect({ id: 'film', name: 'Film', x: sx, y: sy, w: sq, h: sq, fill: '#0E0D0C', shadow: C.isDark(bg) ? null : { color: 'rgba(30,25,20,.25)', blur: 30, x: 0, y: 10 } }));
      var fb = Math.round(sq * 0.06);
      ph = pic(0, { x: sx + fb, y: sy + fb, w: sq - 2 * fb, h: sq - 2 * fb }); L.push(ph);
      L.push(env.rect({ id: 'notch', name: 'Notch', x: sx + sq - fb * 0.6, y: sy + sq * 0.3, w: fb * 0.6, h: fb * 0.5, fill: bg }));
      L.push(env.rect({ id: 'notch-2', name: 'Notch', x: sx + sq - fb * 0.6, y: sy + sq * 0.42, w: fb * 0.6, h: fb * 0.3, fill: bg }));
      L.push(env.text({ id: 'edge', name: 'Edge marking', text: X.colour ? 'COLOUR 160  ▸ 4' : 'PAN 100  ▸ 4', x: sx + fb, y: sy + fb * 0.22, w: sq * 0.6, font: 'Space Mono', weight: 700, size: Math.max(12, fb * 0.36), min: 10, maxLines: 1, tracking: 0.12, color: '#C9C4B8' }));
      L = L.concat(stamp(ph, 34));
      c = cap(80, sy + sq + 36, W - 160, onBg, { size: X.serif === 'Italiana' ? 46 : 48, uppercase: X.serif === 'Italiana', tracking: X.serif === 'Italiana' ? 0.12 : 0 });
      if (c) L.push(c);
    } else if (base === 'slide') {
      /* A slide mount: a square card with a rounded window and a stamped number. */
      var card = Math.round(Math.min(W - 200, area.h - (v.caption ? 140 : 40)));
      var cx0 = (W - card) / 2, cy0 = area.y + (area.h - (v.caption ? 120 : 0) - card) / 2;
      L.push(env.rect({ id: 'mount', name: 'Slide mount', x: cx0, y: cy0, w: card, h: card, radius: card * 0.05, fill: '#F4F1EA', shadow: { color: 'rgba(0,0,0,.35)', blur: 34, x: 0, y: 14 } }));
      var ww = Math.round(card * 0.78), wh = Math.round(ww / 1.5);
      ph = pic(0, { x: cx0 + (card - ww) / 2, y: cy0 + (card - wh) / 2, w: ww, h: wh }, { radius: card * 0.02 }); L.push(ph);
      var mono = env.text({ id: 'slide-label', name: 'Slide label', text: stampText.replace(/'/, '') + '   No. 12', x: cx0, y: cy0 + card * 0.05, w: card, font: 'Space Mono', weight: 700, size: Math.max(14, card * 0.032), min: 12, maxLines: 1, align: 'center', tracking: 0.14, color: '#3A3632' });
      L.push(mono);
      var cl = cap(cx0 + card * 0.08, cy0 + card - card * 0.13, card * 0.84, '#3A3632', { font: 'Caveat', weight: 700, italic: false, size: Math.max(28, card * 0.06), min: 18, maxLines: 1 });
      if (cl) L.push(cl);
    } else if (base === 'half') {
      /* Two half-frame shots side by side on one 35mm frame. */
      var hw = Math.round(Math.min(W - 120, (area.h - (v.caption ? 140 : 40)) * 1.5)), hh = Math.round(hw / 1.5);
      var hx = (W - hw) / 2, hy = area.y + (area.h - (v.caption ? 120 : 0) - hh) / 2;
      var band = Math.round(hh * 0.13);
      L.push(env.rect({ id: 'film', name: 'Film strip', x: 0, y: hy - band, w: W, h: hh + 2 * band, fill: '#171513' }));
      L.push(holes(env, 0, hy - band * 0.72, W, band * 0.42, true, bg, 46));
      L.push(holes(env, 0, hy + hh + band * 0.3, W, band * 0.42, true, bg, 46));
      var g = 12, half = (hw - g) / 2;
      var a = pic(0, { x: hx, y: hy, w: half, h: hh }), b2 = pic(1, { x: hx + half + g, y: hy, w: half, h: hh });
      L.push(a, b2);
      L = L.concat(stamp(b2, 30));
      c = cap(80, hy + hh + band + 36, W - 160, onBg, { size: 52 });
      if (c) L.push(c);
    } else if (base === 'contact') {
      /* Contact sheet: frames in rows with edge numbers and a grease-pencil pick. */
      var n = Math.max(2, Math.min(4, photos.length || 4));
      var cw = W - 120, fh = Math.round((cw - 40) / 1.5 / 2 * 1.0);
      var cols = n > 2 ? 2 : 1, rows = Math.ceil(n / cols);
      var fw = Math.round((cw - (cols - 1) * 24) / cols); fh = Math.round(fw / 1.5);
      var maxH = area.h - (v.caption ? 140 : 40);
      if (rows * (fh + 56) > maxH) { fh = Math.round(maxH / rows - 56); fw = Math.round(fh * 1.5); }
      var gw = cols * fw + (cols - 1) * 24, gh = rows * (fh + 56);
      var gx = (W - gw) / 2, gy = area.y + (area.h - (v.caption ? 120 : 0) - gh) / 2;
      L.push(env.rect({ id: 'sheet', name: 'Contact sheet', x: gx - 30, y: gy - 30, w: gw + 60, h: gh + 40, fill: '#1B1A18' }));
      for (var i = 0; i < n; i++) {
        var r = { x: gx + (i % cols) * (fw + 24), y: gy + Math.floor(i / cols) * (fh + 56), w: fw, h: fh };
        L.push(pic(i, r, { slot: 'frame' + (i + 1), label: 'Photo ' + (i + 1) }));
        L.push(env.text({ id: 'frame-number', name: 'Frame number', text: (i + 12) + '  ▸ ' + (i + 12) + 'A', x: r.x, y: r.y + fh + 8, w: fw, font: 'Space Mono', weight: 700, size: 20, min: 12, maxLines: 1, tracking: 0.1, color: '#E8A04A' }));
        if (i === 0) L.push(env.rect({ id: 'pick', name: 'Grease pencil', x: r.x - 10, y: r.y - 10, w: fw + 20, h: fh + 20, fill: { type: 'none' }, stroke: { width: 6, color: '#E5322D' }, radius: 18 }));
      }
      c = cap(80, gy + gh + 30, W - 160, onBg, { size: 48 });
      if (c) L.push(c);
    } else {
      /* Wide instant print. */
      var iw = Math.round(W * (env.square ? 0.86 : 0.88)), pad = Math.round(iw * 0.045), pw = iw - 2 * pad, phh = Math.round(pw * 0.72), foot = Math.round(iw * 0.16);
      var ih = pad + phh + foot, ix = (W - iw) / 2, iy = Math.round(top + (H - top - bottom - ih) / 2);
      L.push(env.rect({ id: 'print', name: 'Instant print', x: ix, y: iy, w: iw, h: ih, fill: '#FFFDF8', rotation: -1.5, shadow: { color: 'rgba(40,28,10,.25)', blur: 44, x: 0, y: 18 } }));
      ph = pic(0, { x: ix + pad, y: iy + pad, w: pw, h: phh }, { rotation: -1.5 }); L.push(ph);
      L = L.concat(stamp(ph, 32));
      c = cap(ix + pad, 0, pw, '#2B2620', { font: 'Caveat', weight: 700, italic: false, size: 70, min: 30, rotation: -1.5 });
      if (c) { c.y = Math.round(iy + pad + phh + (foot - c.h) / 2); L.push(c); }
    }
    page.layers = L;
    return { name: 'Film — ' + (v.caption || stampText), pages: [page] };
  }

  /* The ragged black edge of a filed negative carrier, as one SVG. */
  function filed(w, h, rnd) {
    var e = w * 0.035, d = 'M0 0H' + w + 'V' + h + 'H0Z ', pts = [];
    function jag(x0, y0, x1, y1, n) { var out = []; for (var i = 0; i <= n; i++) { var t = i / n, j = (rnd() - 0.5) * e * 0.5; out.push([x0 + (x1 - x0) * t + (y0 === y1 ? 0 : j), y0 + (y1 - y0) * t + (y0 === y1 ? j : 0)]); } return out; }
    pts = pts.concat(jag(e, e, w - e, e, 24), jag(w - e, e, w - e, h - e, 24), jag(w - e, h - e, e, h - e, 24), jag(e, h - e, e, e, 24));
    d += 'M' + pts.map(function (p) { return p[0].toFixed(1) + ' ' + p[1].toFixed(1); }).join('L') + 'Z';
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + Math.round(w) + ' ' + Math.round(h) + '"><path fill-rule="evenodd" fill="#0B0A09" d="' + d + '"/></svg>';
  }
})();
