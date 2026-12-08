/* JustEdit: Word art style "cutout" (Photo in text). Heavy letters work as a window onto a photo: one photo across
   all the words, a fresh crop in each line or in each letter, or the words knocked out of a photo panel. Lines are fitted to
   a common width like a stacked headline. Finishing: outline, inner shadow (letters cut out of card), drop shadow, a tint or
   duotone, and a soft copy of the photo as a backdrop. Contract: docs/WORDART.md. Our own code. */
(function () {
  'use strict';
  var W = window.LE && window.LE.wordart;
  if (!W) return;

  /* ---------- What the style offers ---------- */
  /* family → the weight to ask for (the heaviest cut each family has) */
  var FONTS = { 'Anton': 400, 'Archivo Black': 400, 'Alfa Slab One': 400, 'Bungee': 400, 'Titan One': 400, 'Loudline': 700, 'Headbrick': 700, 'Polestack': 700 };
  var FONT_LIST = ['Anton', 'Archivo Black', 'Alfa Slab One', 'Bungee', 'Titan One', 'Loudline', 'Headbrick', 'Polestack'];
  /* Sample photos that read well through letters: strong colour and texture all over, no faces.
     tone: how bright the photo is (it decides the outline and backdrop a shuffle gives it); lift: the brightness a dark photo needs
     before it shows through letters; zoom, fy: where its best part is; deep / pale / pop: colours picked from it. */
  var PICS = [
    { s: 'nature-01', tone: 'mid', deep: '#143321', pale: '#F2F6E4', pop: '#F2B84B' },
    { s: 'travel-07', tone: 'light', deep: '#2B2440', pale: '#FFF1E6', pop: '#FF7A59' },
    { s: 'sky-03', tone: 'mid', deep: '#3A1E12', pale: '#FFF3DF', pop: '#F29F3D' },
    { s: 'travel-03', tone: 'light', deep: '#0E3550', pale: '#EEF8FB', pop: '#F6C453' },
    { s: 'travel-01', tone: 'mid', deep: '#16324A', pale: '#F4F3E6', pop: '#F2C230' },
    { s: 'garden-02', tone: 'mid', deep: '#1F2A1A', pale: '#F3F1FA', pop: '#8E7CF0' },
    { s: 'arch-03', tone: 'mid', deep: '#1E3B1A', pale: '#FFF8DC', pop: '#FF6B4A' },
    { s: 'garden-05', tone: 'light', deep: '#3A2416', pale: '#FBF1E4', pop: '#E7A15A' },
    { s: 'sky-04', tone: 'dark', lift: 6, deep: '#1B1038', pale: '#FFF0DA', pop: '#FF8A2A' },
    { s: 'street-04', tone: 'dark', lift: 20, deep: '#0B1026', pale: '#EEF1FF', pop: '#8FB4FF' },
    { s: 'travel-02', tone: 'dark', lift: 30, zoom: 130, fy: 70, deep: '#10131F', pale: '#FFF4E0', pop: '#FFC857' },
    { s: 'travel-08', tone: 'dark', lift: 8, deep: '#2A1420', pale: '#FFEFE6', pop: '#FF9770' }
  ];
  var SAMPLES = PICS.map(function (p) { return p.s; });
  var DUOS = [['#1B1F5E', '#FF9DBB'], ['#0F3D3E', '#F6E27F'], ['#3B0A45', '#FFB86B'], ['#0B2A4A', '#8BE8D8'], ['#4A1220', '#FFD3B0'], ['#1E1B4B', '#A5F3FC']];
  var GRADS = [['#FF7E5F', '#FEB47B', '#FFE29A'], ['#3A1C71', '#D76D77', '#FFAF7B'], ['#0F766E', '#34D399', '#FDE68A'], ['#1D4ED8', '#38BDF8', '#C4F1F9'], ['#BE185D', '#F472B6', '#FDE68A']];

  var DEFAULTS = {
    text: 'INTO THE\nWILD', seed: 7,
    font: 'Anton', upper: true, spacing: 0, lineGap: 16,
    photo: 'sample:nature-01', mode: 'one', photo2: '', photo3: '', zoom: 100, fx: 50, fy: 50,
    reverse: false, panel: 'rounded',
    outline: 0, outlineColor: '#FFFFFF', inner: 45, shadow: 35, shadowKind: 'soft',
    bright: 6, punch: 20, wash: 'off', washA: '#FF9DBB', washB: '#1B1F5E', washAmt: 100,
    bgOn: false, bgKind: 'colour', bg: '#F4EFE6'
  };

  /* ---------- Small helpers ---------- */
  var R = 200;                               /* the size lines are measured at */
  var probe = null;
  function probeCtx() { if (!probe) probe = W.canvas(8, 8).getContext('2d'); return probe; }
  var SEG = (typeof Intl !== 'undefined' && Intl.Segmenter) ? new Intl.Segmenter(undefined, { granularity: 'grapheme' }) : null;
  function graphemes(s) {
    if (!SEG) return Array.from(s);
    var out = [], it = SEG.segment(s)[Symbol.iterator](), r;
    while (!(r = it.next()).done) out.push(r.value.segment);
    return out;
  }
  function tri(t) { t = ((t % 2) + 2) % 2; return t > 1 ? 2 - t : t; }   /* 0..1..0, so a slider never jumps */
  function iw(img) { return img.naturalWidth || img.width || 0; }
  function ih(img) { return img.naturalHeight || img.height || 0; }
  /* Cover a box with a picture, zoomed in by `zoom` around the focus point. */
  function coverZ(ctx, img, x, y, w, h, fx, fy, zoom) {
    var a = iw(img), b = ih(img);
    if (!a || !b || w <= 0 || h <= 0) return;
    var s = Math.max(w / a, h / b) * Math.max(1, zoom || 1), sw = w / s, sh = h / s;
    ctx.drawImage(img, (a - sw) * W.clamp(fx, 0, 1), (b - sh) * W.clamp(fy, 0, 1), sw, sh, x, y, w, h);
  }
  /* Draw only the shadow of a canvas: the canvas itself is drawn off to the left, its shadow lands in place. */
  function castShadow(ctx, src, dx, dy, blur, colour) {
    var off = src.width + 80;
    ctx.save();
    ctx.shadowColor = colour; ctx.shadowBlur = blur; ctx.shadowOffsetX = off + dx; ctx.shadowOffsetY = dy;
    ctx.drawImage(src, -off, 0);
    ctx.restore();
  }

  /* ---------- The photo: brightness, contrast, tint and duotone, done once per photo and kept ---------- */
  var keep = typeof WeakMap === 'function' ? new WeakMap() : null;
  function memo(img, key, make) {
    if (!keep) return make();
    var m = keep.get(img);
    if (!m) { m = { keys: [], map: {} }; keep.set(img, m); }
    if (m.map[key]) return m.map[key];
    var v = make();
    m.map[key] = v; m.keys.push(key);
    if (m.keys.length > 6) delete m.map[m.keys.shift()];
    return v;
  }
  function adjusted(img, spec) {
    var plain = !spec.bright && !spec.punch && (spec.wash === 'off' || !spec.washAmt);
    var a = iw(img), b = ih(img), cap = 2000, s = Math.min(1, cap / Math.max(a, b));
    if (plain && s === 1) return img;
    var key = 'adj|' + [spec.bright, spec.punch, spec.wash, spec.washA, spec.washB, spec.washAmt].join('|');
    return memo(img, key, function () {
      var c = W.canvas(a * s, b * s), x = c.getContext('2d');
      x.imageSmoothingQuality = 'high';
      x.drawImage(img, 0, 0, c.width, c.height);
      if (plain) return c;
      var id;
      try { id = x.getImageData(0, 0, c.width, c.height); } catch (e) { return c; }
      var d = id.data, i, n = d.length;
      /* one curve: contrast about the middle, then brightness as a bend of the mid tones, so blacks stay black and
         whites stay white (no grey haze over a night photo, no clipped sky) */
      var con = 1 + spec.punch / 100 * 0.7, sat = 1 + spec.punch / 100 * 0.55, br = spec.bright / 100, lut = new Uint8ClampedArray(256);
      var gam = br >= 0 ? 1 / (1 + br * 2.4) : 1 - br * 2.4;
      for (i = 0; i < 256; i++) {
        var v = (i - 128) * con + 128;
        v = v < 0 ? 0 : v > 255 ? 255 : v;
        lut[i] = 255 * Math.pow(v / 255, gam);
      }
      var wash = spec.wash === 'off' ? 0 : spec.washAmt / 100, rampR, rampG, rampB;
      if (wash > 0) {
        var stops = spec.wash === 'duo' ? [spec.washB, spec.washA] : [W.darken(spec.washA, 0.82), spec.washA, W.lighten(spec.washA, 0.86)];
        rampR = new Uint8ClampedArray(256); rampG = new Uint8ClampedArray(256); rampB = new Uint8ClampedArray(256);
        for (i = 0; i < 256; i++) { var q = W.rgb(W.ramp(stops, i / 255)); rampR[i] = q[0]; rampG[i] = q[1]; rampB[i] = q[2]; }
      }
      for (i = 0; i < n; i += 4) {
        var r = lut[d[i]], g = lut[d[i + 1]], bl = lut[d[i + 2]];
        var L = 0.299 * r + 0.587 * g + 0.114 * bl;
        if (sat !== 1) { r = L + (r - L) * sat; g = L + (g - L) * sat; bl = L + (bl - L) * sat; }
        if (wash > 0) {
          var li = L < 0 ? 0 : L > 255 ? 255 : L | 0;
          r += (rampR[li] - r) * wash; g += (rampG[li] - g) * wash; bl += (rampB[li] - bl) * wash;
        }
        d[i] = r; d[i + 1] = g; d[i + 2] = bl;
      }
      x.putImageData(id, 0, 0);
      return c;
    });
  }
  /* No photo: a soft sunset of our own, so the letters still have something to show. */
  var gradKeep = {};
  function gradient(seed) {
    var pal = GRADS[(seed >>> 0) % GRADS.length], key = pal.join('');
    if (gradKeep[key]) return gradKeep[key];
    var c = W.canvas(640, 480), x = c.getContext('2d'), g = x.createLinearGradient(0, 480, 640, 0);
    g.addColorStop(0, pal[0]); g.addColorStop(0.55, pal[1]); g.addColorStop(1, pal[2]);
    x.fillStyle = g; x.fillRect(0, 0, 640, 480);
    var spots = [[470, 130, 260, W.lighten(pal[2], 0.5), 0.55], [140, 380, 300, W.darken(pal[0], 0.25), 0.4], [330, 250, 180, W.lighten(pal[1], 0.3), 0.3]];
    spots.forEach(function (s) {
      var rg = x.createRadialGradient(s[0], s[1], 0, s[0], s[1], s[2]);
      rg.addColorStop(0, W.alpha(s[3], s[4])); rg.addColorStop(1, W.alpha(s[3], 0));
      x.fillStyle = rg; x.fillRect(0, 0, 640, 480);
    });
    gradKeep[key] = c;
    return c;
  }
  /* Three box blurs over a small canvas (near enough a Gaussian), in place. */
  function boxBlur(d, w, h, rad) {
    var tmp = new Uint8ClampedArray(d.length), pass, c, i;
    function run(src, dst, len, lines, stepA, stepB) {
      for (var l = 0; l < lines; l++) {
        for (c = 0; c < 3; c++) {
          var base = l * stepB + c, sum = 0, cnt = 0, k;
          for (k = 0; k <= rad && k < len; k++) { sum += src[base + k * stepA]; cnt++; }
          for (k = 0; k < len; k++) {
            dst[base + k * stepA] = sum / cnt;
            var add = k + rad + 1, sub = k - rad;
            if (add < len) { sum += src[base + add * stepA]; cnt++; }
            if (sub >= 0) { sum -= src[base + sub * stepA]; cnt--; }
          }
        }
      }
    }
    for (pass = 0; pass < 3; pass++) { run(d, tmp, w, h, 4, w * 4); run(tmp, d, h, w, w * 4, 4); }
    for (i = 3; i < d.length; i += 4) d[i] = 255;
  }
  /* The same photo, blurred and darkened, sized for the whole canvas (kept small, drawn large). */
  function softCopy(img, key, aspect, fx, fy, zoom) {
    var k = 'soft|' + key + '|' + aspect.toFixed(3) + '|' + fx + '|' + fy + '|' + zoom;
    return memo(img, k, function () {
      var w = aspect >= 1 ? 160 : Math.max(24, Math.round(160 * aspect)), h = aspect >= 1 ? Math.max(24, Math.round(160 / aspect)) : 160;
      var c = W.canvas(w, h), x = c.getContext('2d');
      x.imageSmoothingQuality = 'high';
      coverZ(x, img, 0, 0, w, h, fx, fy, zoom);
      try {
        var id = x.getImageData(0, 0, w, h), d = id.data;
        boxBlur(d, w, h, 4);
        for (var i = 0; i < d.length; i += 4) {
          var L = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
          d[i] = (L + (d[i] - L) * 0.95) * 0.5 + 5; d[i + 1] = (L + (d[i + 1] - L) * 0.95) * 0.5 + 5; d[i + 2] = (L + (d[i + 2] - L) * 0.95) * 0.5 + 9;
        }
        x.putImageData(id, 0, 0);
      } catch (e) { x.fillStyle = 'rgba(8,8,14,0.55)'; x.fillRect(0, 0, w, h); }
      /* one step up here, so the last enlargement stays smooth */
      var m = W.canvas(w * 4, h * 4), mx = m.getContext('2d');
      mx.imageSmoothingQuality = 'high';
      mx.drawImage(c, 0, 0, m.width, m.height);
      return m;
    });
  }

  /* ---------- Layout: lines fitted to one width, stacked ink to ink ---------- */
  function measure(ctx, str, fam, wt, sp, native, cells) {
    ctx.font = W.css(R, fam, wt);
    var g = graphemes(str), cs = [0], l = 0, r = 0, a = -1e9, d = -1e9, i, m;
    if (native) {
      ctx.letterSpacing = (sp * R) + 'px';
      m = ctx.measureText(str);
      l = m.actualBoundingBoxLeft; r = m.actualBoundingBoxRight; a = m.actualBoundingBoxAscent; d = m.actualBoundingBoxDescent;
      if (cells) { var pre = ''; for (i = 0; i < g.length; i++) { pre += g[i]; cs.push(ctx.measureText(pre).width); } }
      ctx.letterSpacing = '0px';
    } else {
      var x = 0, first = true;
      for (i = 0; i < g.length; i++) {
        m = ctx.measureText(g[i]);
        if (m.actualBoundingBoxLeft + m.actualBoundingBoxRight > 0) {
          if (first) { l = m.actualBoundingBoxLeft - x; first = false; }
          r = x + m.actualBoundingBoxRight;
          a = Math.max(a, m.actualBoundingBoxAscent); d = Math.max(d, m.actualBoundingBoxDescent);
        }
        x += m.width + sp * R;
        cs.push(x);
      }
    }
    if (!(l + r > 0.5) || !(a + d > 0.5)) return null;
    return { str: str, g: g, cells: cs, l: l, r: r, a: a, d: d };
  }
  /* Break words into `count` lines of even width (the smallest sum of squared widths). */
  function balance(words, widths, space, count) {
    var n = words.length, INF = 1e18, cost = [], cut = [], i, j, l;
    function span(a, b) { var s = 0; for (var q = a; q < b; q++) s += widths[q] + (q > a ? space : 0); return s; }
    for (l = 0; l <= count; l++) { cost.push([]); cut.push([]); for (i = 0; i <= n; i++) { cost[l].push(INF); cut[l].push(0); } }
    cost[0][0] = 0;
    for (l = 1; l <= count; l++) for (i = l; i <= n; i++) for (j = l - 1; j < i; j++) {
      if (cost[l - 1][j] >= INF) continue;
      var w = span(j, i), c = cost[l - 1][j] + w * w;
      if (c < cost[l][i]) { cost[l][i] = c; cut[l][i] = j; }
    }
    var out = [], end = n;
    for (l = count; l >= 1; l--) { var st = cut[l][end]; out.unshift(words.slice(st, end).join(' ')); end = st; }
    return out;
  }
  function splitLong(word) {
    var g = graphemes(word), out = [];
    if (g.length <= 22) return [word];
    var parts = Math.ceil(g.length / 16), per = Math.ceil(g.length / parts);
    for (var i = 0; i < g.length; i += per) out.push(g.slice(i, i + per).join(''));
    return out;
  }
  function wrapText(ctx, text, fam, wt, sp) {
    var paras = String(text).replace(/\r/g, '').split('\n').map(function (s) { return s.replace(/\s+/g, ' ').trim(); }).filter(Boolean);
    var lines = [];
    ctx.font = W.css(R, fam, wt);
    var space = ctx.measureText(' ').width + sp * R, cap = ctx.measureText('H').actualBoundingBoxAscent || R * 0.7;
    paras.forEach(function (p) {
      var words = [];
      p.split(' ').forEach(function (w) { splitLong(w).forEach(function (x) { words.push(x); }); });
      var chars = graphemes(p).length, limit = paras.length > 1 ? 18 : 16;
      if (words.length < 2 || chars <= limit) { lines.push(words.join(' ')); return; }
      var widths = words.map(function (w) { return ctx.measureText(w).width + sp * R * graphemes(w).length; });
      var count;
      if (paras.length > 1) count = Math.min(words.length, Math.ceil(chars / 14));
      else {
        /* one long line: the number of lines whose fitted stack is nearest a comfortable poster shape */
        var best = 1, bestErr = 1e9, target = 1.25;
        for (var c = 1; c <= Math.min(words.length, 12); c++) {
          var ls = balance(words, widths, space, c), hsum = 0, wmax = 0, ws = [];
          ls.forEach(function (s) { var w = 0; s.split(' ').forEach(function (x, q) { w += widths[words.indexOf(x)] + (q ? space : 0); }); ws.push(w); wmax = Math.max(wmax, w); });
          ws.forEach(function (w) { hsum += Math.min(wmax / w, 2.4) * cap * 1.16; });
          var err = Math.abs(Math.log(wmax / hsum / target));
          if (err < bestErr) { bestErr = err; best = c; }
        }
        count = best;
      }
      balance(words, widths, space, count).forEach(function (s) { lines.push(s); });
    });
    return lines;
  }
  /* → { lines: [{ str, g, cells, size, x, base, top, bottom, left, right }], w, h, u } in layout units (the common width is 1000). */
  function layout(spec, fam, wt, native) {
    var ctx = probeCtx(), sp = spec.spacing / 100, text = spec.upper ? String(spec.text).toUpperCase() : String(spec.text);
    var cells = spec.mode === 'letter' && !spec.reverse;
    var ms = wrapText(ctx, text, fam, wt, sp).map(function (s) { return measure(ctx, s, fam, wt, sp, native, cells); }).filter(Boolean);
    if (!ms.length) ms = [measure(ctx, spec.upper ? 'WORDS' : 'Words', fam, wt, sp, native, cells)].filter(Boolean);
    if (!ms.length) return null;
    var WC = 1000, sizes = ms.map(function (m) { return R * WC / (m.l + m.r); }), smin = Math.min.apply(null, sizes);
    sizes = sizes.map(function (s) { return Math.min(s, smin * 2.4); });
    var hmin = 1e9;
    ms.forEach(function (m, i) { hmin = Math.min(hmin, (m.a + m.d) * sizes[i] / R); });
    var gap = spec.lineGap / 100 * hmin, y = 0, lines = [];
    ms.forEach(function (m, i) {
      var k = sizes[i] / R, inkW = (m.l + m.r) * k, left = (WC - inkW) / 2;
      lines.push({ str: m.str, g: m.g, cells: m.cells, size: sizes[i], x: left + m.l * k, base: y + m.a * k, top: y, bottom: y + (m.a + m.d) * k, left: left, right: left + inkW });
      y += (m.a + m.d) * k + gap;
    });
    return { lines: lines, w: WC, h: y - gap, u: smin, sp: sp, native: native };
  }
  /* Draw the words (fill or stroke) with layout unit k pixels, the block's corner at ox, oy. */
  function paint(ctx, lay, fam, wt, k, ox, oy, stroke) {
    ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    lay.lines.forEach(function (ln) {
      var px = ln.size * k, x = ox + ln.x * k, y = oy + ln.base * k;
      ctx.font = W.css(px, fam, wt);
      if (lay.native) {
        ctx.letterSpacing = (lay.sp * px) + 'px';
        if (stroke) ctx.strokeText(ln.str, x, y); else ctx.fillText(ln.str, x, y);
      } else {
        for (var i = 0; i < ln.g.length; i++) {
          var gx = x + ln.cells[i] * px / R;
          if (stroke) ctx.strokeText(ln.g[i], gx, y); else ctx.fillText(ln.g[i], gx, y);
        }
      }
    });
    if (lay.native) ctx.letterSpacing = '0px';
  }
  function panelPath(ctx, kind, x, y, w, h) {
    ctx.beginPath();
    if (kind === 'circle') { ctx.arc(x + w / 2, y + h / 2, Math.min(w, h) / 2, 0, Math.PI * 2); return; }
    var r = kind === 'rounded' ? Math.min(w, h) * 0.11 : 0;
    if (!r) { ctx.rect(x, y, w, h); return; }
    ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }

  /* ---------- Drawing ---------- */
  function draw(spec, env, fam, wt) {
    var size = env.size, fast = !!env.fast;
    var native = !spec.spacing || ('letterSpacing' in probeCtx());
    var lay = layout(spec, fam, wt, native);
    if (!lay) return W.canvas(size, Math.round(size / 2));
    function pic(key) { var id = spec[key], im = id ? env.image(id) : null; return im && iw(im) && ih(im) ? im : null; }
    var first = pic('photo') || gradient(spec.seed), set = [first], p2 = pic('photo2'), p3 = pic('photo3');
    if (p2) set.push(p2);
    if (p3) set.push(p3);
    set = set.map(function (im) { return adjusted(im, spec); });
    var zoom = spec.zoom / 100, fx = spec.fx / 100, fy = spec.fy / 100;

    /* sizes, in layout units first */
    var U = lay.u, BW = lay.w, BH = lay.h, big = Math.max(BW, BH);
    var ow = spec.outline / 100 * U * 0.6, sh = spec.shadow / 100, hard = spec.shadowKind === 'hard';
    var sdx = sh * U * (hard ? 0.075 : 0.02), sdy = sh * U * (hard ? 0.075 : 0.06), sbl = hard ? 0 : sh * U * 0.11;
    var reach = Math.max(sdx, sdy) + sbl * 1.3;
    var rev = !!spec.reverse, softBg = spec.bgOn && !rev && spec.bgKind === 'photo';
    var PW = BW, PH = BH, padX, padY, edge;
    if (rev) {
      if (spec.panel === 'circle') { PW = PH = Math.sqrt(BW * BW + BH * BH) * 1.07 + ow * 2; }
      else { var pp = Math.max(big * 0.11, Math.min(BW, BH) * 0.3) + ow; PW = BW + pp * 2; PH = BH + pp * 2; }
      edge = spec.bgOn ? Math.max(reach + 2, Math.max(PW, PH) * 0.06) : reach + 2;
      padX = (PW - BW) / 2 + edge; padY = (PH - BH) / 2 + edge;
    } else {
      edge = ow + reach + 2;
      if (spec.bgOn) { padX = Math.max(edge, big * 0.1 + ow); padY = Math.max(edge, Math.max(big * 0.1, BH * 0.22) + ow); }
      else padX = padY = edge;
    }
    var TW = BW + padX * 2, TH = BH + padY * 2, k = size / Math.max(TW, TH);
    var cw = Math.max(1, Math.round(TW * k)), ch = Math.max(1, Math.round(TH * k));
    var out = W.canvas(cw, ch), o = out.getContext('2d');
    k = Math.min(out.width / TW, out.height / TH);
    cw = out.width; ch = out.height;
    var ox = (cw - BW * k) / 2, oy = (ch - BH * k) / 2;
    o.imageSmoothingQuality = 'high';

    /* the words as a stencil */
    var mask = W.canvas(cw, ch), mx = mask.getContext('2d');
    mx.fillStyle = '#000';
    paint(mx, lay, fam, wt, k, ox, oy, false);

    var inAmt = spec.inner / 100, inBlur = inAmt * U * 0.055 * k, inOff = inAmt * U * 0.032 * k;

    if (rev) {
      var px = (cw - PW * k) / 2, py = (ch - PH * k) / 2, pw = PW * k, ph = PH * k;
      if (spec.bgOn) { o.fillStyle = spec.bg; o.fillRect(0, 0, cw, ch); }
      var pan = W.canvas(cw, ch), pc = pan.getContext('2d');
      pc.imageSmoothingQuality = 'high';
      pc.save();
      panelPath(pc, spec.panel, px, py, pw, ph);
      pc.clip();
      coverZ(pc, set[0], px, py, pw, ph, fx, fy, zoom);
      if (ow > 0) {
        pc.lineJoin = 'round'; pc.lineWidth = ow * 2 * k; pc.strokeStyle = spec.outlineColor;
        paint(pc, lay, fam, wt, k, ox, oy, true);
      }
      pc.restore();
      pc.globalCompositeOperation = 'destination-out';
      pc.drawImage(mask, 0, 0);
      pc.globalCompositeOperation = 'source-over';
      if (sh > 0) castShadow(o, pan, sdx * k, sdy * k, sbl * k, hard ? 'rgba(16,14,24,0.85)' : 'rgba(16,14,24,' + (0.3 + sh * 0.3) + ')');
      if (inAmt > 0) {
        /* the panel's own shadow, falling into the holes the words leave */
        var hole = W.canvas(cw, ch), hc = hole.getContext('2d');
        castShadow(hc, pan, inOff, inOff * 1.3, inBlur, 'rgba(10,8,18,' + (0.4 + inAmt * 0.45) + ')');
        hc.globalCompositeOperation = 'destination-in';
        hc.drawImage(mask, 0, 0);
        o.drawImage(hole, 0, 0);
      }
      o.drawImage(pan, 0, 0);
      return out;
    }

    /* backdrop */
    if (spec.bgOn) {
      if (softBg) o.drawImage(softCopy(set[0], [spec.bright, spec.punch, spec.wash, spec.washA, spec.washB, spec.washAmt].join(','), cw / ch, fx, fy, zoom), 0, 0, cw, ch);
      else { o.fillStyle = spec.bg; o.fillRect(0, 0, cw, ch); }
    }

    /* the photo, cut to the words */
    var fill = W.canvas(cw, ch), f = fill.getContext('2d');
    f.imageSmoothingQuality = 'high';
    var lines = lay.lines, n = lines.length, bx = ox - ow * k - 2, by = oy - 2, bw = BW * k + ow * 2 * k + 4, bh = BH * k + 4;
    if (spec.mode === 'one' || n === 0) {
      /* with the soft copy behind, the sharp photo sits exactly over it, so the words read as a clear window */
      if (softBg) coverZ(f, set[0], 0, 0, cw, ch, fx, fy, zoom);
      else coverZ(f, set[0], bx, by, bw, bh, fx, fy, zoom);
    } else {
      var count = 0, base = W.rng(spec.seed * 977 + 3)();
      lines.forEach(function (ln, i) {
        var top = i ? oy + (lines[i - 1].bottom + ln.top) / 2 * k : 0, bottom = i < n - 1 ? oy + (ln.bottom + lines[i + 1].top) / 2 * k : ch;
        top = Math.floor(top); bottom = Math.ceil(bottom);
        if (spec.mode === 'line') {
          var r = W.rng(spec.seed * 131 + i * 7919 + 11);
          coverZ(f, set[i % set.length], 0, top, cw, bottom - top, tri(fx + r() * 2), tri(fy + (i + r()) / n * 1.7), zoom);
          return;
        }
        var kk = ln.size * k / R, x0 = ox + ln.x * k, m = ln.g.length;
        for (var j = 0; j < m; j++) {
          if (!/\S/.test(ln.g[j])) continue;
          var a = j === 0 ? 0 : Math.floor(x0 + ln.cells[j] * kk - lay.sp * ln.size * k / 2), b = j === m - 1 ? cw : Math.ceil(x0 + ln.cells[j + 1] * kk - lay.sp * ln.size * k / 2);
          /* a cell that ends before the next letter starts: the last letter before a space takes the gap too */
          var q = j + 1;
          while (q < m && !/\S/.test(ln.g[q])) q++;
          if (q > j + 1) b = q >= m ? cw : Math.ceil(x0 + ln.cells[q] * kk);
          if (b <= a) continue;
          /* each letter gets its own part of its photo: steps of the golden ratio never land near the last few */
          var turn = Math.floor(count / set.length);
          coverZ(f, set[count % set.length], a, top, b - a, bottom - top, tri(fx + (base + turn * 0.618034) * 2), tri(fy + (base * 1.7 + turn * 0.381966) * 2), zoom * 1.25);
          count++;
        }
      });
    }
    f.globalCompositeOperation = 'destination-in';
    f.drawImage(mask, 0, 0);
    if (inAmt > 0) {
      /* everything that is not a letter casts a shadow into the letters: they read as cut out of card */
      var inv = W.canvas(cw, ch), ic = inv.getContext('2d');
      ic.fillStyle = '#000'; ic.fillRect(0, 0, cw, ch);
      ic.globalCompositeOperation = 'destination-out';
      ic.drawImage(mask, 0, 0);
      f.globalCompositeOperation = 'source-atop';
      castShadow(f, inv, inOff, inOff * 1.3, inBlur, 'rgba(8,6,16,' + (0.42 + inAmt * 0.45) + ')');
      /* and a faint shade all the way round, so pale parts of the photo keep their edge on a pale page */
      if (!fast) castShadow(f, inv, 0, 0, Math.max(1, inBlur * 0.45), 'rgba(8,6,16,' + (0.18 + inAmt * 0.3) + ')');
    }
    f.globalCompositeOperation = 'source-over';

    /* outline and drop shadow under the letters */
    var sil = mask;
    if (ow > 0) {
      sil = W.canvas(cw, ch);
      var sc = sil.getContext('2d');
      sc.lineJoin = 'round'; sc.lineWidth = ow * 2 * k; sc.strokeStyle = sc.fillStyle = spec.outlineColor;
      paint(sc, lay, fam, wt, k, ox, oy, true);
      paint(sc, lay, fam, wt, k, ox, oy, false);
    }
    if (sh > 0) castShadow(o, sil, sdx * k, sdy * k, sbl * k, hard ? 'rgba(16,14,24,0.88)' : 'rgba(16,14,24,' + (0.28 + sh * 0.3) + ')');
    if (ow > 0) o.drawImage(sil, 0, 0);
    o.drawImage(fill, 0, 0);
    return out;
  }

  /* ---------- Controls ---------- */
  function normal(s) { return !s.reverse; }
  function crops(s) { return !s.reverse && s.mode !== 'one'; }
  var CONTROLS = [
    { id: 'text', type: 'text', label: 'Your words', group: 'Words', rows: 3, max: 200, placeholder: 'INTO THE\nWILD', help: 'Press Enter to start a new line. Every line is stretched to the same width.' },
    { id: 'upper', type: 'toggle', label: 'All capitals', group: 'Words' },
    { id: 'font', type: 'font', label: 'Letter style', group: 'Letters', options: FONT_LIST, help: 'Any font works. Heavy letters show the most photo.' },
    { id: 'spacing', type: 'range', label: 'Letter spacing', group: 'Letters', min: -4, max: 30, step: 1, unit: '%' },
    { id: 'lineGap', type: 'range', label: 'Line gap', group: 'Letters', min: 0, max: 60, step: 1, unit: '%' },
    { id: 'photo', type: 'image', label: 'Photo', group: 'Photo', samples: SAMPLES, help: 'Photos with colour all over work best.' },
    { id: 'mode', type: 'select', label: 'How the photo fills the words', group: 'Photo', when: normal, options: [['one', 'One photo across all the words'], ['line', 'A fresh crop in each line'], ['letter', 'A fresh crop in each letter']] },
    { id: 'photo2', type: 'image', label: 'Second photo', group: 'Photo', samples: SAMPLES, when: crops, help: 'Optional. The lines or letters take turns.' },
    { id: 'photo3', type: 'image', label: 'Third photo', group: 'Photo', samples: SAMPLES, when: function (s) { return crops(s) && !!s.photo2; }, help: 'Optional.' },
    { id: 'seed', type: 'seed', label: 'Shuffle the crops', group: 'Photo', when: crops },
    { id: 'zoom', type: 'range', label: 'Zoom', group: 'Photo', min: 100, max: 300, step: 5, unit: '%' },
    { id: 'fx', type: 'range', label: 'Slide left or right', group: 'Photo', min: 0, max: 100, step: 1 },
    { id: 'fy', type: 'range', label: 'Slide up or down', group: 'Photo', min: 0, max: 100, step: 1 },
    { id: 'reverse', type: 'toggle', label: 'Knock the words out of the photo', group: 'Look', help: 'The photo becomes a panel and the words are holes in it.' },
    { id: 'panel', type: 'select', label: 'Photo shape', group: 'Look', when: function (s) { return !!s.reverse; }, options: [['rect', 'Rectangle'], ['rounded', 'Rounded'], ['circle', 'Circle']] },
    { id: 'outline', type: 'range', label: 'Outline thickness', group: 'Look', min: 0, max: 12, step: 0.5 },
    { id: 'outlineColor', type: 'color', label: 'Outline colour', group: 'Look', when: function (s) { return s.outline > 0; } },
    { id: 'inner', type: 'range', label: 'Inner shadow', group: 'Look', min: 0, max: 100, step: 1, help: 'Makes the letters look cut out of card.' },
    { id: 'shadow', type: 'range', label: 'Drop shadow', group: 'Look', min: 0, max: 100, step: 1 },
    { id: 'shadowKind', type: 'select', label: 'Shadow style', group: 'Look', when: function (s) { return s.shadow > 0; }, options: [['soft', 'Soft'], ['hard', 'Hard']] },
    { id: 'bright', type: 'range', label: 'Brightness', group: 'Colours', min: -50, max: 50, step: 1 },
    { id: 'punch', type: 'range', label: 'Contrast', group: 'Colours', min: 0, max: 100, step: 1 },
    { id: 'wash', type: 'select', label: 'Colour wash', group: 'Colours', options: [['off', 'Off'], ['tint', 'Tint'], ['duo', 'Duotone']] },
    { id: 'washA', type: 'color', label: 'Wash colour', group: 'Colours', when: function (s) { return s.wash !== 'off'; }, help: 'In a duotone this is the light colour.' },
    { id: 'washB', type: 'color', label: 'Dark colour', group: 'Colours', when: function (s) { return s.wash === 'duo'; } },
    { id: 'washAmt', type: 'range', label: 'Wash strength', group: 'Colours', min: 0, max: 100, step: 1, unit: '%', when: function (s) { return s.wash !== 'off'; } },
    { id: 'bgOn', type: 'toggle', label: 'Backdrop', group: 'Backdrop' },
    { id: 'bgKind', type: 'select', label: 'Backdrop kind', group: 'Backdrop', when: function (s) { return s.bgOn && !s.reverse; }, options: [['colour', 'Colour'], ['photo', 'Soft copy of the photo behind']] },
    { id: 'bg', type: 'color', label: 'Backdrop colour', group: 'Backdrop', when: function (s) { return s.bgOn && (s.reverse || s.bgKind !== 'photo'); } }
  ];

  /* ---------- Presets ---------- */
  var PRESETS = [
    { id: 'forest', name: 'Forest poster', spec: {} },
    { id: 'postcard', name: 'Travel postcard', spec: { font: 'Alfa Slab One', photo: 'sample:travel-07', photo2: 'sample:travel-03', photo3: 'sample:sky-03', mode: 'letter', outline: 6, outlineColor: '#FFFFFF', inner: 30, shadow: 60, shadowKind: 'hard', punch: 35, lineGap: 22, bgOn: true, bg: '#14506B' } },
    { id: 'night', name: 'City night', spec: { font: 'Loudline', photo: 'sample:travel-02', zoom: 130, fy: 70, bright: 32, punch: 60, outline: 2, outlineColor: '#FFD27A', inner: 20, shadow: 0, bgOn: true, bg: '#0E1020', spacing: 2 } },
    { id: 'sale', name: 'Summer sale', spec: { font: 'Bungee', photo: 'sample:arch-03', punch: 40, outline: 5, outlineColor: '#FFFFFF', inner: 25, shadow: 55, shadowKind: 'hard', bgOn: true, bg: '#FF6B4A' } },
    { id: 'duotone', name: 'Duotone cover', spec: { font: 'Archivo Black', photo: 'sample:garden-05', wash: 'duo', washA: '#FF9DBB', washB: '#1B1F5E', punch: 45, inner: 20, shadow: 0, bgOn: true, bg: '#FFF1E4', spacing: -2, lineGap: 12 } },
    { id: 'knockout', name: 'Knocked out panel', spec: { font: 'Anton', photo: 'sample:sky-03', reverse: true, panel: 'rounded', inner: 55, shadow: 40, punch: 30, bgOn: false } },
    { id: 'window', name: 'Clear window', spec: { font: 'Headbrick', photo: 'sample:travel-03', bgOn: true, bgKind: 'photo', outline: 2, outlineColor: '#FFFFFF', inner: 0, shadow: 45, bright: 10, punch: 35 } },
    { id: 'badge', name: 'Sunset badge', spec: { font: 'Polestack', photo: 'sample:travel-08', reverse: true, panel: 'circle', inner: 40, shadow: 30, bright: 8, punch: 35, bgOn: true, bg: '#FFF4EA' } }
  ];

  /* ---------- Shuffle: a designed pairing of photo, letters and finish ---------- */
  function pick(list, rnd) { return list[Math.floor(rnd() * list.length) % list.length]; }
  function randomise(spec, rnd) {
    var p = pick(PICS, rnd), dark = p.tone === 'dark', light = p.tone === 'light';
    var out = {
      seed: 1 + Math.floor(rnd() * 99998), font: pick(FONT_LIST, rnd), photo: 'sample:' + p.s, photo2: '', photo3: '', mode: 'one',
      zoom: 100, fx: 50, fy: 50, reverse: false, panel: 'rounded', outline: 0, outlineColor: '#FFFFFF', inner: 40, shadow: 35, shadowKind: 'soft',
      bright: 0, punch: 25 + Math.round(rnd() * 20), wash: 'off', washAmt: 100, bgOn: false, bgKind: 'colour', bg: p.pale,
      spacing: pick([0, 0, 0, 2, 4], rnd), lineGap: pick([12, 16, 16, 20], rnd)
    };
    var look = Math.floor(rnd() * 7);
    if (look === 0) {
      /* plain letters: a white edge reads on a dark page, the shadow under it reads on a pale one */
      out.inner = 35;
      out.outline = 3;
      if (dark) out.shadow = 50;
      else { out.shadow = 45; out.shadowKind = 'hard'; out.bright = light ? -8 : 0; out.punch = 40; }
    } else if (look === 1) {
      /* card: letters cut from a sheet of colour */
      out.bgOn = true; out.inner = 60; out.shadow = 0;
      if (light) { out.bg = p.deep; out.bright = 8; } else { out.bg = p.pale; out.bright = dark ? 0 : -8; }
    } else if (look === 2) {
      /* postcard: a different crop in every letter or line, a thick white edge, a hard shadow */
      var others = PICS.filter(function (q) { return q !== p; });
      out.mode = rnd() < 0.6 ? 'letter' : 'line';
      out.photo2 = 'sample:' + pick(others, rnd).s;
      if (rnd() < 0.5) out.photo3 = 'sample:' + pick(others, rnd).s;
      out.outline = 5 + Math.round(rnd() * 2); out.shadow = 55; out.shadowKind = 'hard'; out.inner = 25; out.bright = 6;
      if (rnd() < 0.6) { out.bgOn = true; out.bg = pick([p.pop, p.deep], rnd); }
    } else if (look === 3) {
      /* a clear window onto the photo, with the soft copy behind */
      out.bgOn = true; out.bgKind = 'photo'; out.outline = 2; out.inner = 0; out.shadow = 45; out.bright = dark ? 14 : 12; out.punch = 35;
    } else if (look === 4) {
      var d = pick(DUOS, rnd);
      out.wash = 'duo'; out.washB = d[0]; out.washA = d[1]; out.punch = 45; out.bgOn = true; out.inner = 20; out.shadow = 0;
      if (dark || rnd() < 0.5) { out.bg = W.lighten(d[1], 0.8); out.bright = dark ? 0 : -6; } else { out.bg = W.darken(d[0], 0.45); out.bright = 26; out.outline = 1.5; out.outlineColor = d[1]; }
    } else if (look === 5) {
      /* the words knocked out of the photo, showing the card behind: pale under a dark photo, deep under a pale one */
      out.reverse = true; out.panel = pick(['rect', 'rounded', 'rounded', 'circle'], rnd); out.bgOn = true; out.bg = light ? p.deep : p.pale; out.inner = 50; out.shadow = 35; out.bright = dark ? 0 : light ? 4 : -8; out.punch = 35;
    } else {
      /* a colour tint over the photo on a matching card */
      /* one ink colour on a pale card, like a single colour print */
      var ink = pick(['#C2410C', '#0F766E', '#1D4ED8', '#BE185D', '#6D28D9', '#B45309'], rnd);
      out.wash = 'tint'; out.washA = ink; out.washAmt = 85; out.bgOn = true; out.bg = W.lighten(ink, 0.9); out.bright = dark ? 0 : light ? -26 : -12; out.punch = 50; out.inner = 30; out.shadow = 0;
    }
    /* a dark photo needs lifting before it shows through letters */
    if (p.lift) out.bright = Math.min(50, out.bright + p.lift);
    if (p.zoom) { out.zoom = p.zoom; out.fy = p.fy; }
    return out;
  }

  W.define({
    id: 'cutout',
    defaults: DEFAULTS,
    controls: CONTROLS,
    presets: PRESETS,
    randomise: randomise,
    render: function (spec, env) {
      /* any family in the font library: the faces above keep their heaviest cut, any other is drawn in its boldest */
      var fc = W.face(spec.font, FONTS, 'Anton', 'heavy'), fam = fc.family, wt = fc.w;
      return W.font(fam, wt).then(function () { return draw(spec, env, fam, wt); });
    }
  });
})();
