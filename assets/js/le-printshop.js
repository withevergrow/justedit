/* JustEdit: "Send to print shop". A print-ready PDF a local print shop accepts without questions:
     1. a spec page first: finished size, bleed, pages and sides, quantity and sheets, a paper suggestion, fold lines
        (table tents), a resolution check per page and photo, and an honest colour note (the file is RGB; bright colours
        that CMYK presses cannot match are named, with swatches);
     2. the artwork, one page per design page, at 100 %, with bleed (the design's own, or 3 mm made by extending the
        edges) and crop marks outside it, TrimBox and BleedBox set;
     3. optional N-up sheets: 2-up or 4-up on A4, US Letter or A3, with cut marks in the margins (fronts and mirrored
        backs for double-sided cards).
   Pure parts (analyse, layout, gamut, build) work without the studio; open(c) is the studio sheet (le-studio-export.js
   "Send to print shop"). Works for makers' print sizes (doc.print) and any other page (choose a finished size).
   LE.printShop = { SHEETS, PAPERS, analyse(doc, assets), nup(o), gamut(imageData), dpiVerdict(dpi), build(o), open(c) } */
(function (global) {
  'use strict';
  var LE = global.LE = global.LE || {};
  if (LE.printShop && LE.printShop.version) return;
  var d = document;
  var PT = 72 / 25.4;               /* points per mm */
  var DPI = 300;
  var SHEETS = {
    a4: { name: 'A4', w: 210, h: 297 },
    letter: { name: 'US Letter', w: 215.9, h: 279.4 },
    a3: { name: 'A3', w: 297, h: 420 }
  };
  /* Paper suggestions by kind (what a print shop would recommend; the person can pick another). */
  var PAPERS = {
    card: '350 gsm silk or matt card (about 14 pt)',
    invitation: '300 to 350 gsm uncoated or silk card',
    sticker: 'Sticker paper or white vinyl, kiss-cut',
    tent: '300 gsm silk card, scored on the fold',
    flyer: '130 to 170 gsm silk or gloss',
    poster: '170 to 200 gsm silk or satin poster paper',
    letter: '100 to 120 gsm uncoated (laser-safe)',
    ask: 'Ask the print shop'
  };
  var FINISHED = [
    { id: 'card-eu', name: 'Business card 85 × 55 mm', w: 85, h: 55 },
    { id: 'card-us', name: 'Business card 3.5 × 2 in', w: 88.9, h: 50.8 },
    { id: 'a6', name: 'A6 (postcard) 105 × 148 mm', w: 105, h: 148 },
    { id: '4x6', name: '4 × 6 in', w: 101.6, h: 152.4 },
    { id: '5x7', name: '5 × 7 in (invitation)', w: 127, h: 177.8 },
    { id: 'a5', name: 'A5 148 × 210 mm', w: 148, h: 210 },
    { id: 'sq5', name: 'Square 5 in (127 mm)', w: 127, h: 127 },
    { id: 'sticker', name: 'Sticker 2 in (51 mm)', w: 50.8, h: 50.8 },
    { id: 'a4', name: 'A4 210 × 297 mm', w: 210, h: 297 },
    { id: 'letter', name: 'US Letter 8.5 × 11 in', w: 215.9, h: 279.4 },
    { id: 'a3', name: 'A3 297 × 420 mm', w: 297, h: 420 }
  ];
  /* Layers that are guides for the screen, not ink: the makers' crop marks and safe-area guides, print-sheet marks,
     fold lines (shown in the margin of the print file instead). */
  var GUIDE_IDS = /^(crop-marks|crop-marks-guides|sheet-marks|fold-lines|trim-guides|safe-guides)(-\d+)?$/;

  function r1(n) { return Math.round(n * 10) / 10; }
  function mmIn(mm) { return Math.round(mm / 25.4 * 100) / 100; }
  function own(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

  /* ---------- Reading a design page ---------- */
  function segsOf(layer) {
    var svg = String(layer && layer.svg || ''), out = [];
    var re = /M\s*(-?[\d.]+)[\s,]+(-?[\d.]+)\s*L\s*(-?[\d.]+)[\s,]+(-?[\d.]+)/g, m;
    var ox = Number(layer.x) || 0, oy = Number(layer.y) || 0;
    while ((m = re.exec(svg))) out.push([+m[1] + ox, +m[2] + oy, +m[3] + ox, +m[4] + oy]);
    return out;
  }
  function isGuide(l, groups) { return !!(l && (GUIDE_IDS.test(String(l.id || '')) || (l.groupId && groups[l.groupId]))); }
  /* analyse(doc, assets?) → { pxPerMm, total:{w,h} mm, trim:{w,h} mm, bleed mm, hasBleed, print (bool), folds:[{axis,at}],
     kind, dpi (design px per inch at the finished size), photos:[{ name, dpi }] } */
  function analyse(doc, assets) {
    var p = doc && doc.print, W = doc.width, H = doc.height;
    var print = !!(p && p.w > 0 && p.h > 0 && Math.abs((W / H) / (p.w / p.h) - 1) < 0.02);
    var pxPerMm = print ? W / p.w : DPI / 25.4;
    var layers = doc.layers || [];
    var groups = {};
    layers.forEach(function (l) { if (l.type === 'group' && GUIDE_IDS.test(String(l.id || ''))) groups[l.id] = 1; });
    /* Bleed: the makers' crop marks (printkit trimMarks) start at the trim line, x = bleed. */
    var bleedPx = 0;
    layers.forEach(function (l) {
      if (bleedPx || l.type !== 'svg' || !/^crop-marks(-\d+)?$/.test(String(l.groupId || ''))) return;
      var s = segsOf(l)[0];
      if (s && s[0] > 0 && s[0] < Math.min(W, H) / 4) bleedPx = s[0];
    });
    var bleed = bleedPx ? r1(bleedPx / pxPerMm) : 0;
    var total = print ? { w: r1(p.w), h: r1(p.h) } : { w: r1(W / pxPerMm), h: r1(H / pxPerMm) };
    var trim = { w: r1(total.w - 2 * bleed), h: r1(total.h - 2 * bleed) };
    var folds = [];
    layers.forEach(function (l) {
      if (l.type !== 'svg' || !(/^fold-lines?(-\d+)?$/.test(String(l.id || '')) || /^fold/i.test(String(l.name || '')))) return;
      segsOf(l).forEach(function (s) {
        var f = Math.abs(s[0] - s[2]) < 1 ? { axis: 'x', at: r1((s[0] - bleedPx) / pxPerMm) } : Math.abs(s[1] - s[3]) < 1 ? { axis: 'y', at: r1((s[1] - bleedPx) / pxPerMm) } : null;
        if (f && f.at > 0 && f.at < (f.axis === 'x' ? trim.w : trim.h) && !folds.some(function (g) { return g.axis === f.axis && Math.abs(g.at - f.at) < 1; })) folds.push(f);
      });
    });
    var photos = [];
    layers.forEach(function (l) {
      if (l.type !== 'image' || l.visible === false || !l.src || !(l.w > 0)) return;
      var a = assets && (typeof assets === 'function' ? assets(l.src) : assets[l.src]);
      if (!a || !(a.width > 0)) return;
      var printedIn = (l.w / pxPerMm) / 25.4;
      photos.push({ name: a.name || l.name || 'Photo', dpi: Math.round(a.width / printedIn) });
    });
    var maker = String(doc.maker && (doc.maker.id || doc.maker) || '');
    return { print: print, pxPerMm: pxPerMm, total: total, trim: trim, bleed: bleed, hasBleed: bleed > 0, folds: folds, photos: photos,
      kind: kindOf(trim, folds, maker, p && p.paper), dpi: Math.round(pxPerMm * 25.4), maker: maker, guides: groups };
  }
  function kindOf(trim, folds, maker, paper) {
    var s = (maker + ' ' + (paper || '')).toLowerCase();
    if (folds.length || /tent/.test(s)) return 'tent';
    if (/sticker|label/.test(s)) return 'sticker';
    if (/card|badge|loyal/.test(s) && Math.max(trim.w, trim.h) <= 100) return 'card';
    if (/invite|invitation|wedding|event|rsvp/.test(s)) return 'invitation';
    if (/letter|envelope|slip/.test(s)) return 'letter';
    var a = Math.max(trim.w, trim.h), b = Math.min(trim.w, trim.h);
    if (a <= 100 && b <= 70) return 'card';
    if (a <= 190) return 'invitation';
    if (a <= 300) return 'flyer';
    return 'poster';
  }
  /* The finished size for a page with no print size: the listed size whose shape is closest, else 5 in wide. */
  function guessFinished(doc) {
    var r = doc.width / doc.height, best = null, bd = 1e9;
    FINISHED.forEach(function (f) {
      [[f.w, f.h], [f.h, f.w]].forEach(function (wh) {
        var dd = Math.abs(Math.log((wh[0] / wh[1]) / r));
        if (dd < bd) { bd = dd; best = { id: f.id, name: f.name, w: wh[0], h: wh[1] }; }
      });
    });
    if (best && bd < 0.03) return best;
    return { id: 'custom', name: 'Custom', w: 127, h: r1(127 / r) };
  }
  function dpiVerdict(dpi) {
    if (dpi >= 280) return { level: 'ok', text: 'sharp' };
    if (dpi >= 200) return { level: 'ok', text: 'good for cards and invitations' };
    if (dpi >= 150) return { level: 'warn', text: 'a little soft up close' };
    return { level: 'warn', text: 'will print soft; use a larger photo or a smaller size' };
  }

  /* ---------- Colour: bright RGB that CMYK presses cannot reach (approximate, FOGRA39-like) ---------- */
  function hsv(r, g, b) {
    var mx = Math.max(r, g, b), mn = Math.min(r, g, b), dl = mx - mn, h = 0;
    if (dl) {
      if (mx === r) h = ((g - b) / dl) % 6; else if (mx === g) h = (b - r) / dl + 2; else h = (r - g) / dl + 4;
      h *= 60; if (h < 0) h += 360;
    }
    return [h, mx ? dl / mx : 0, mx / 255];
  }
  function outOfGamut(r, g, b) {
    var t = hsv(r, g, b), h = t[0], s = t[1], v = t[2];
    if (s < 0.68 || v < 0.72) return false;
    if (h >= 42 && h < 68) return false;                       /* yellows print well */
    if (h >= 68 && h < 170) return s > 0.75 && v > 0.8;        /* bright greens */
    if (h >= 170 && h < 265) return s > 0.8 && v > 0.9;        /* cyans and electric blues (a royal blue prints) */
    if (h >= 265 && h < 325) return s > 0.7 && v > 0.8;        /* violets, purples, hot pinks */
    if (h >= 15 && h < 42) return s > 0.88 && v > 0.95;        /* neon oranges */
    return s > 0.92 && v > 0.95;                                /* pure screen reds and magentas */
  }
  function hex(r, g, b) { return '#' + [r, g, b].map(function (x) { return ('0' + Math.round(x).toString(16)).slice(-2); }).join('').toUpperCase(); }
  /* gamut({ data, width, height }) → { ratio, warn, swatches: ['#RRGGBB'] } (pixels with alpha < 128 are skipped). */
  function gamut(img) {
    var a = img.data, n = 0, bad = 0, bins = {};
    for (var i = 0; i < a.length; i += 4) {
      if (a[i + 3] < 128) continue;
      n++;
      var r = a[i], g = a[i + 1], b = a[i + 2];
      if (!outOfGamut(r, g, b)) continue;
      bad++;
      var k = Math.floor(hsv(r, g, b)[0] / 20);
      var bin = bins[k] || (bins[k] = { n: 0, r: 0, g: 0, b: 0 });
      bin.n++; bin.r += r; bin.g += g; bin.b += b;
    }
    var ratio = n ? bad / n : 0;
    var sw = Object.keys(bins).map(function (k) { return bins[k]; }).sort(function (x, y) { return y.n - x.n; }).filter(function (x) { return x.n / Math.max(1, n) > 0.002; }).slice(0, 4)
      .map(function (x) { return hex(x.r / x.n, x.g / x.n, x.b / x.n); });
    return { ratio: ratio, warn: ratio > 0.01, swatches: sw };
  }

  /* ---------- N-up ---------- */
  /* nup({ trim:{w,h}, bleed, up: 2|4, sheet: 'a4'|'letter'|'a3', margin }) → { ok, why, sheet:{w,h,name,landscape}, cols,
     rows, rotate, piece:{w,h} (with bleed, as placed), cells:[{x,y,w,h}] (top-left mm, bleed boxes), trims (top-left
     mm), xs, ys (trim cut positions), margin, gap } */
  function nup(o) {
    var S = SHEETS[o.sheet] || SHEETS.a4, up = o.up === 4 ? 4 : 2, b = o.bleed || 0, m = o.margin == null ? 10 : o.margin;
    var gap = b > 0 ? 2 * b : 0;
    var shapes = up === 2 ? [[2, 1], [1, 2]] : [[2, 2], [4, 1], [1, 4]];
    var best = null;
    [false, true].forEach(function (land) {
      var sw = land ? S.h : S.w, sh = land ? S.w : S.h;
      [false, true].forEach(function (rot) {
        var pw = (rot ? o.trim.h : o.trim.w) + 2 * b, ph = (rot ? o.trim.w : o.trim.h) + 2 * b;
        shapes.forEach(function (cr, si) {
          var gw = cr[0] * pw + (cr[0] - 1) * gap, gh = cr[1] * ph + (cr[1] - 1) * gap;
          var mx = (sw - gw) / 2, my = (sh - gh) / 2, slack = Math.min(mx, my);
          if (slack < m) return;
          /* Prefer: pieces upright, then the usual grid (2 × 2 before a strip of 4), then a portrait sheet, then room. */
          var score = -(rot ? 6 : 0) - si * 4 - (land ? 2 : 0) + Math.min(slack, 30) * 0.05;
          if (!best || score > best.score) best = { score: score, land: land, rot: rot, sw: sw, sh: sh, pw: pw, ph: ph, cols: cr[0], rows: cr[1], mx: mx, my: my };
        });
      });
    });
    if (!best) return { ok: false, why: up + ' do not fit on ' + S.name + ' at 100 %. Try ' + (o.sheet === 'a3' ? '2-up' : 'A3') + '.' };
    var cells = [], trims = [], xs = [], ys = [];
    for (var r = 0; r < best.rows; r++) for (var c = 0; c < best.cols; c++) {
      var x = best.mx + c * (best.pw + gap), y = best.my + r * (best.ph + gap);
      cells.push({ x: r1x(x), y: r1x(y), w: best.pw, h: best.ph, col: c, row: r });
      var t = { x: x + b, y: y + b, w: best.pw - 2 * b, h: best.ph - 2 * b };
      trims.push(t);
      [t.x, t.x + t.w].forEach(function (v) { if (!xs.some(function (q) { return Math.abs(q - v) < 0.05; })) xs.push(v); });
      [t.y, t.y + t.h].forEach(function (v) { if (!ys.some(function (q) { return Math.abs(q - v) < 0.05; })) ys.push(v); });
    }
    return { ok: true, sheet: { w: best.sw, h: best.sh, name: S.name, landscape: best.land, id: o.sheet || 'a4' }, cols: best.cols, rows: best.rows, rotate: best.rot,
      piece: { w: best.pw, h: best.ph }, cells: cells, trims: trims, xs: xs.sort(num), ys: ys.sort(num), margin: Math.min(best.mx, best.my), gap: gap, up: up };
  }
  function r1x(n) { return Math.round(n * 1000) / 1000; }
  function num(a, b) { return a - b; }

  /* ---------- Canvas helpers ---------- */
  /* The picture with b px more on every side, made by stretching the outermost row and column of pixels. */
  function extendBleed(cv, b) {
    var W = cv.width, H = cv.height, o = d.createElement('canvas');
    o.width = W + 2 * b; o.height = H + 2 * b;
    var x = o.getContext('2d');
    x.imageSmoothingEnabled = false;
    x.drawImage(cv, 0, 0, 1, H, 0, b, b, H);
    x.drawImage(cv, W - 1, 0, 1, H, W + b, b, b, H);
    x.drawImage(cv, 0, 0, W, 1, b, 0, W, b);
    x.drawImage(cv, 0, H - 1, W, 1, b, H + b, W, b);
    x.drawImage(cv, 0, 0, 1, 1, 0, 0, b, b);
    x.drawImage(cv, W - 1, 0, 1, 1, W + b, 0, b, b);
    x.drawImage(cv, 0, H - 1, 1, 1, 0, H + b, b, b);
    x.drawImage(cv, W - 1, H - 1, 1, 1, W + b, H + b, b, b);
    x.drawImage(cv, b, b);
    return o;
  }
  function sample(cv, max) {
    var s = Math.min(1, (max || 220) / Math.max(cv.width, cv.height));
    var c = d.createElement('canvas'); c.width = Math.max(1, Math.round(cv.width * s)); c.height = Math.max(1, Math.round(cv.height * s));
    var x = c.getContext('2d'); x.drawImage(cv, 0, 0, c.width, c.height);
    var img = x.getImageData(0, 0, c.width, c.height);
    c.width = 1; c.height = 1;
    return img;
  }
  function jpeg(cv, q) {
    return new Promise(function (res, rej) { cv.toBlob(function (b) { if (!b) rej(new Error('This browser could not encode the page.')); else b.arrayBuffer().then(function (a) { res(new Uint8Array(a)); }); }, 'image/jpeg', q || 0.93); });
  }
  /* A finished page for build(): { bytes (JPEG), wPx, hPx, trim, bleed, folds, label, gamut, dpi } from a canvas that
     already holds bleed (bleedMm) and, when addBleedMm, gets that much more by extending its edges. */
  function pageFromCanvas(cv, o) {
    var bleed = o.bleed || 0, src = cv;
    if (o.addBleed > 0) {
      var bpx = Math.round(o.addBleed * cv.width / o.trim.w);
      src = extendBleed(cv, bpx);
      bleed = o.addBleed;
    }
    var g = gamut(sample(src));
    var dpi = Math.round(src.width / ((o.trim.w + 2 * bleed) / 25.4));
    return jpeg(src, o.quality).then(function (bytes) {
      var out = { bytes: bytes, wPx: src.width, hPx: src.height, trim: o.trim, bleed: bleed, added: o.addBleed > 0, folds: o.folds || [], label: o.label || '', gamut: g, dpi: dpi, photos: o.photos || [] };
      if (src !== cv) { src.width = 1; src.height = 1; }
      return out;
    });
  }

  /* ---------- The PDF ---------- */
  function pdfReady() {
    if (global.PDFLib) return Promise.resolve(global.PDFLib);
    var root = d.documentElement.getAttribute('data-root') || '';
    if (root && root.charAt(root.length - 1) !== '/') root += '/';
    var go = LE.pdf && LE.pdf.ready ? LE.pdf.ready() : (LE.lazy ? LE.lazy(root + 'assets/js/le-pdf.js').then(function () { return LE.pdf.ready(); }) : Promise.reject(new Error('The PDF tools are not available on this page.')));
    return go.then(function () { return global.PDFLib; });
  }
  /* Standard PDF fonts speak Windows-1252 only: other characters (names in other scripts) are dropped from the spec
     text, never from the artwork. */
  function ansi(s) { return String(s == null ? '' : s).replace(/[→]/g, '>').replace(/[^ -~ -ÿ–—‘’“”•…€]/g, '').replace(/\s+/g, ' ').trim(); }
  function wrap(text, font, size, max) {
    var words = ansi(text).split(' '), lines = [], cur = '';
    words.forEach(function (w) {
      var t = cur ? cur + ' ' + w : w;
      if (font.widthOfTextAtSize(t, size) <= max || !cur) cur = t; else { lines.push(cur); cur = w; }
    });
    if (cur) lines.push(cur);
    return lines;
  }
  function sizeText(t) { return r1(t.w) + ' × ' + r1(t.h) + ' mm (' + mmIn(t.w) + ' × ' + mmIn(t.h) + ' in)'; }

  /* build(o) → Promise<{ bytes, pages, report }>
     o: { name, pages: [page from pageFromCanvas], quantity, sides (1|2), paper, kind, nup: { up, sheet } | null,
          specSheet: 'a4'|'letter', date } */
  function build(o) {
    return pdfReady().then(function (PL) {
      return PL.PDFDocument.create().then(function (pdf) {
        return Promise.all([pdf.embedFont(PL.StandardFonts.Helvetica), pdf.embedFont(PL.StandardFonts.HelveticaBold)]).then(function (fonts) {
          return Promise.all(o.pages.map(function (pg) { return pdf.embedJpg(pg.bytes); })).then(function (imgs) {
            return compose(PL, pdf, fonts[0], fonts[1], imgs, o);
          });
        });
      });
    });
  }
  function compose(PL, pdf, F, FB, imgs, o) {
    var black = PL.rgb(0, 0, 0), ink = PL.rgb(0.11, 0.11, 0.12), muted = PL.rgb(0.37, 0.37, 0.4), line = PL.rgb(0.82, 0.82, 0.84), warnC = PL.rgb(0.48, 0.32, 0.01), okC = PL.rgb(0.0, 0.43, 0.24);
    var pages = o.pages, first = pages[0];
    var sides = o.sides === 2 && pages.length === 2 ? 2 : 1;
    var lay = o.nup && o.nup.up ? nup({ trim: first.trim, bleed: first.bleed, up: o.nup.up, sheet: o.nup.sheet }) : null;
    var report = { spec: true, artwork: pages.length, nup: lay && lay.ok ? lay.up : 0, sheets: 0, warnings: [] };
    if (lay && !lay.ok) report.warnings.push(lay.why);
    var qty = Math.max(1, Math.round(o.quantity || 1));
    var sheetsNeeded = lay && lay.ok ? Math.ceil(qty / lay.up) : 0;

    /* 1. Spec page */
    var SS = SHEETS[o.specSheet] || SHEETS.a4;
    var sp = pdf.addPage([SS.w * PT, SS.h * PT]);
    var W = SS.w * PT, H = SS.h * PT, M = 18 * PT, y = H - M;
    function text(t, x, yy, size, font, color) { sp.drawText(ansi(t), { x: x, y: yy, size: size, font: font || F, color: color || ink }); }
    text('PRINT SPECIFICATION', M, y - 8, 8.5, FB, muted);
    y -= 30;
    var title = ansi(o.name) || 'Design';
    wrap(title, FB, 20, W - 2 * M - 150).slice(0, 2).forEach(function (l) { text(l, M, y, 20, FB); y -= 24; });
    text('Prepared with JustEdit on ' + (o.date || new Date().toISOString().slice(0, 10)) + '. Made on the customer’s device; nothing was uploaded.', M, y, 8.5, F, muted);
    y -= 14;
    /* Preview of the first page, trim box outlined, top right */
    var pvW = 120, pvH = pvW * (first.trim.h + 2 * first.bleed) / (first.trim.w + 2 * first.bleed);
    if (pvH > 150) { pvH = 150; pvW = pvH * (first.trim.w + 2 * first.bleed) / (first.trim.h + 2 * first.bleed); }
    var pvX = W - M - pvW, pvY = H - M - 26 - pvH;
    sp.drawImage(imgs[0], { x: pvX, y: pvY, width: pvW, height: pvH });
    if (first.bleed > 0) {
      var k = pvW / (first.trim.w + 2 * first.bleed), bb = first.bleed * k;
      sp.drawRectangle({ x: pvX + bb, y: pvY + bb, width: pvW - 2 * bb, height: pvH - 2 * bb, borderColor: PL.rgb(0.88, 0.2, 0.54), borderWidth: 0.6, borderDashArray: [2, 1.5] });
    }
    sp.drawRectangle({ x: pvX, y: pvY, width: pvW, height: pvH, borderColor: line, borderWidth: 0.5 });
    text(first.bleed > 0 ? 'Dashed: trim line' : 'Page 1', pvX, pvY - 10, 7, F, muted);
    y = Math.min(y, pvY - 24);

    var rows = [];
    rows.push(['Finished size', sizeText(first.trim)]);
    rows.push(['Bleed', first.bleed > 0 ? r1(first.bleed) + ' mm on every side' + (first.added ? ', made by extending the edges of the design' : ', in the artwork') + '. Crop marks sit outside it.' : 'None. Trim on the crop marks.']);
    rows.push(['Pages', pages.length + (pages.length === 1 ? ' design' : ' designs') + (sides === 2 ? ': page 1 is the front, page 2 the back' : '') + '.']);
    rows.push(['Sides', sides === 2 ? 'Double-sided: page 2 prints on the back, the same way up' + (lay && lay.ok ? '. On the sheets the backs are placed mirror-wise; turn the sheet over on its ' + (lay.sheet.landscape ? 'short' : 'long') + ' edge.' : '.') : 'Single-sided.']);
    rows.push(['Quantity', qty + (sides === 2 ? ' double-sided' : '') + ' copies' + (sheetsNeeded ? ' = ' + sheetsNeeded + ' ' + lay.sheet.name + ' sheets at ' + lay.up + '-up' + (sides === 2 ? ', printed both sides' : '') : '') + '.']);
    rows.push(['Paper', o.paper || PAPERS[o.kind] || PAPERS.ask]);
    var folds = first.folds || [];
    rows.push(['Folds', folds.length ? folds.map(function (f) { return (f.axis === 'x' ? 'vertical fold ' + r1(f.at) + ' mm from the left' : 'horizontal fold ' + r1(f.at) + ' mm from the top'); }).join('; ') + ' of the finished piece. Score before folding. Marked in the margin, not printed on the design.' : 'None.']);
    rows.push(['Printing', 'Print at 100 % (Actual size). Do not scale to fit. Each artwork page has a TrimBox and a BleedBox.']);
    var labelW = 92;
    rows.forEach(function (r) {
      sp.drawLine({ start: { x: M, y: y + 12 }, end: { x: W - M, y: y + 12 }, thickness: 0.5, color: line });
      text(r[0].toUpperCase(), M, y, 7.5, FB, muted);
      var ls = wrap(r[1], F, 10, W - 2 * M - labelW);
      ls.forEach(function (l, i) { text(l, M + labelW, y - i * 13, 10); });
      y -= 13 * (ls.length - 1) + 22;
    });
    /* Checks: resolution and colour */
    y -= 4;
    text('CHECKS', M, y, 7.5, FB, muted);
    y -= 16;
    function check(ok, msg) {
      var c = ok ? okC : warnC;
      sp.drawCircle({ x: M + 4, y: y + 3.2, size: 3.4, color: c });
      var ls = wrap(msg, F, 10, W - 2 * M - 16);
      ls.forEach(function (l, i) { text(l, M + 14, y - i * 13, 10); });
      y -= 13 * ls.length + 6;
    }
    pages.forEach(function (pg, i) {
      var v = dpiVerdict(pg.dpi);
      check(v.level === 'ok', 'Page ' + (i + 1) + (pg.label ? ' (' + pg.label + ')' : '') + ': ' + pg.dpi + ' dpi at the finished size, ' + v.text + '.');
      var lowest = (pg.photos || []).slice().sort(function (a, b) { return a.dpi - b.dpi; })[0];
      if (lowest && lowest.dpi < 200) { check(false, 'A photo on page ' + (i + 1) + ' (' + lowest.name + ') is about ' + lowest.dpi + ' dpi at this size and may look soft.'); report.warnings.push('low-dpi-photo'); }
      if (v.level !== 'ok') report.warnings.push('low-dpi');
    });
    var worst = pages.reduce(function (m, pg) { return pg.gamut && pg.gamut.ratio > m.ratio ? pg.gamut : m; }, { ratio: 0, swatches: [] });
    var colourMsg = 'Colour: this file is RGB (sRGB). JustEdit cannot make true CMYK; please convert with your usual press profile.';
    if (worst.ratio > 0.01) {
      colourMsg += ' About ' + Math.max(1, Math.round(worst.ratio * 100)) + ' % of the design uses bright screen colours CMYK cannot match; expect them a little duller in print:';
      report.warnings.push('gamut');
    } else colourMsg += ' No very bright screen colours were found, so the print should look close to the screen.';
    check(worst.ratio <= 0.01, colourMsg);
    if (worst.ratio > 0.01 && worst.swatches.length) {
      worst.swatches.forEach(function (h, i) {
        var n = parseInt(h.slice(1), 16);
        sp.drawRectangle({ x: M + 14 + i * 64, y: y - 2, width: 14, height: 14, color: PL.rgb((n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255), borderColor: line, borderWidth: 0.5 });
        text(h, M + 32 + i * 64, y + 2, 8, F, muted);
      });
      y -= 24;
    }
    /* What is in the file */
    y -= 4;
    var contents = 'In this file: page 1 is this specification; ' + (pages.length === 1 ? 'page 2 is the artwork' : 'pages 2 to ' + (pages.length + 1) + ' are the artwork') + ', one per page at 100 %' + (first.bleed > 0 ? ' with bleed and crop marks' : ' with crop marks');
    if (lay && lay.ok) contents += '; then ' + (sides === 2 ? 'front and back ' : '') + lay.up + '-up ' + lay.sheet.name + ' sheets with cut marks';
    contents += '.';
    wrap(contents, F, 9, W - 2 * M).forEach(function (l) { text(l, M, y, 9, F, muted); y -= 12; });

    /* 2. Artwork pages */
    var tickLen = 5, gapMm = 1.5;
    pages.forEach(function (pg, i) {
      var b = pg.bleed, off = Math.max(3, b + 1), slug = off + tickLen + 6;
      var pw = pg.trim.w + 2 * slug, ph = pg.trim.h + 2 * slug;
      var page = pdf.addPage([pw * PT, ph * PT]);
      page.drawImage(imgs[i], { x: (slug - b) * PT, y: (slug - b) * PT, width: (pg.trim.w + 2 * b) * PT, height: (pg.trim.h + 2 * b) * PT });
      page.setBleedBox((slug - b) * PT, (slug - b) * PT, (pg.trim.w + 2 * b) * PT, (pg.trim.h + 2 * b) * PT);
      page.setTrimBox(slug * PT, slug * PT, pg.trim.w * PT, pg.trim.h * PT);
      var L = slug, R = slug + pg.trim.w, B = slug, T = slug + pg.trim.h;
      function ln(x1, y1, x2, y2, dash) { page.drawLine({ start: { x: x1 * PT, y: y1 * PT }, end: { x: x2 * PT, y: y2 * PT }, thickness: 0.3, color: black, dashArray: dash }); }
      [L, R].forEach(function (x) { ln(x, T + off, x, T + off + tickLen); ln(x, B - off, x, B - off - tickLen); });
      [B, T].forEach(function (yy) { ln(L - off, yy, L - off - tickLen, yy); ln(R + off, yy, R + off + tickLen, yy); });
      (pg.folds || []).forEach(function (f) {
        if (f.axis === 'x') { var fx = L + f.at; ln(fx, T + off, fx, T + off + tickLen, [1.5, 1.2]); ln(fx, B - off, fx, B - off - tickLen, [1.5, 1.2]); page.drawText('fold', { x: fx * PT + 2, y: (T + off + tickLen - 2) * PT, size: 5.5, font: F, color: black }); }
        else { var fy = T - f.at; ln(L - off, fy, L - off - tickLen, fy, [1.5, 1.2]); ln(R + off, fy, R + off + tickLen, fy, [1.5, 1.2]); page.drawText('fold', { x: (R + off) * PT, y: fy * PT + 2, size: 5.5, font: F, color: black }); }
      });
      var lab = ansi(title + ' · page ' + (i + 1) + ' of ' + pages.length + (pg.label ? ' · ' + pg.label : '') + ' · ' + r1(pg.trim.w) + ' × ' + r1(pg.trim.h) + ' mm' + (b > 0 ? ' + ' + r1(b) + ' mm bleed' : '') + ' · print at 100 %');
      page.drawText(lab.slice(0, 160), { x: (L) * PT, y: Math.max(2, slug - off - tickLen - 3.2) * PT, size: 5.5, font: F, color: black });
    });

    /* 3. N-up sheets */
    if (lay && lay.ok) {
      pages.forEach(function (pg, i) {
        var back = sides === 2 && i === 1;
        var S = lay.sheet, sh = pdf.addPage([S.w * PT, S.h * PT]);
        report.sheets++;
        function Y(mmTop, hMm) { return (S.h - mmTop - (hMm || 0)) * PT; }
        lay.cells.forEach(function (c0) {
          var cx = back ? S.w - c0.x - c0.w : c0.x;
          var opts = { x: cx * PT, y: Y(c0.y, c0.h), width: c0.w * PT, height: c0.h * PT };
          if (lay.rotate) opts = { x: (cx + c0.w) * PT, y: Y(c0.y, c0.h), width: c0.h * PT, height: c0.w * PT, rotate: PL.degrees(90) };
          sh.drawImage(imgs[i], opts);
        });
        /* Cut marks in the margins, lined up with every trim edge, clear of all bleed. */
        var minX = lay.cells[0].x, minY = lay.cells[0].y, maxX = 0, maxY = 0;
        lay.cells.forEach(function (c0) { minX = Math.min(minX, c0.x); minY = Math.min(minY, c0.y); maxX = Math.max(maxX, c0.x + c0.w); maxY = Math.max(maxY, c0.y + c0.h); });
        function ln(x1, y1, x2, y2, dash) { sh.drawLine({ start: { x: x1 * PT, y: (S.h - y1) * PT }, end: { x: x2 * PT, y: (S.h - y2) * PT }, thickness: 0.3, color: black, dashArray: dash }); }
        var len = Math.min(tickLen, lay.margin - gapMm - 1);
        lay.xs.forEach(function (x) { var xx = back ? S.w - x : x; ln(xx, minY - gapMm, xx, minY - gapMm - len); ln(xx, maxY + gapMm, xx, maxY + gapMm + len); });
        lay.ys.forEach(function (yy) { ln(minX - gapMm, yy, minX - gapMm - len, yy); ln(maxX + gapMm, yy, maxX + gapMm + len, yy); });
        /* Fold ticks for tents, per column or row */
        (pg.folds || []).forEach(function (f) {
          var vertical = (f.axis === 'x') !== !!lay.rotate;
          lay.trims.forEach(function (t) {
            if (vertical) {
              /* Turned a quarter anticlockwise, a fold across the piece (axis y) runs down the sheet at the same distance from the left. */
              var fx = t.x + f.at; if (back) fx = S.w - fx;
              if (t.y - lay.trims[0].y < 0.1) ln(fx, minY - gapMm, fx, minY - gapMm - len, [1.5, 1.2]);
              if (Math.abs(t.y + t.h - (maxY - first.bleed)) < 0.1) ln(fx, maxY + gapMm, fx, maxY + gapMm + len, [1.5, 1.2]);
            } else {
              var fy = lay.rotate ? t.y + t.h - f.at : t.y + f.at;
              if (t.x - lay.trims[0].x < 0.1) ln(minX - gapMm, fy, minX - gapMm - len, fy, [1.5, 1.2]);
              if (Math.abs(t.x + t.w - (maxX - first.bleed)) < 0.1) ln(maxX + gapMm, fy, maxX + gapMm + len, fy, [1.5, 1.2]);
            }
          });
        });
        var note = ansi(title + ' · ' + lay.up + '-up on ' + S.name + (S.landscape ? ' landscape' : '') + (sides === 2 ? (back ? ' · BACK: print on the reverse, flip on the ' + (S.landscape ? 'short' : 'long') + ' edge' : ' · FRONT') : '') + ' · ' + sheetsNeeded + ' sheet' + (sheetsNeeded === 1 ? '' : 's') + ' for ' + qty + ' · print at 100 % · cut on the marks');
        sh.drawText(note.slice(0, 170), { x: 6 * PT, y: (S.h - 5) * PT, size: 6, font: F, color: black });
      });
    }
    pdf.setTitle(title + ' (print)');
    pdf.setSubject('Print-ready file with specification');
    pdf.setCreator('JustEdit');
    pdf.setProducer('JustEdit');
    return pdf.save({ useObjectStreams: false }).then(function (bytes) {
      return { bytes: bytes, pages: pdf.getPageCount(), report: report, layout: lay };
    });
  }

  /* ---------- Studio sheet ---------- */
  var SV = '<svg viewBox="0 0 24 24" aria-hidden="true">';
  var IC = {
    x: SV + '<path d="M18 6 6 18M6 6l12 12"/></svg>',
    ok: SV + '<path d="m5 12.5 4.5 4.5L19 7.5"/></svg>',
    warn: SV + '<path d="M12 4 2.8 19.5h18.4z"/><path d="M12 10v4.5M12 17.2v.1"/></svg>',
    down: SV + '<path d="M12 3v12M7 10l5 5 5-5M5 21h14"/></svg>',
    share: SV + '<path d="M12 3v12M7.5 7.5 12 3l4.5 4.5"/><path d="M5 12v6.5A2.5 2.5 0 0 0 7.5 21h9a2.5 2.5 0 0 0 2.5-2.5V12"/></svg>',
    print: SV + '<path d="M7 9V3.5h10V9"/><rect x="3.5" y="9" width="17" height="8" rx="2"/><path d="M7 14h10v6.5H7z"/></svg>'
  };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  var LS = 'le-printshop';
  function prefs() { try { return JSON.parse(localStorage.getItem(LS) || '{}') || {}; } catch (e) { return {}; } }
  function savePrefs(p) { try { localStorage.setItem(LS, JSON.stringify(p)); } catch (e) {} }
  function usLocale() { var l = (global.navigator && navigator.language) || ''; return /^en-(US|CA)|^es-(US|MX)/i.test(l); }

  function pagesOf(c) {
    var p = c.S.project, cur = c.doc();
    return p.pages.map(function (pg, i) { return i === p.activePage ? cur : pg; });
  }
  function isSheet(pg) { return (pg.layers || []).some(function (l) { return l.id === 'sheet-marks'; }); }
  function assetInfo(c) { return function (id) { var a = (c.S.project.assets && c.S.project.assets[id]) || (c.mem && c.mem[id] && c.mem[id].meta); return a || null; }; }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }

  /* Render one design page for print: guides hidden, at 300 dpi of the finished size (within what this device can draw). */
  function renderPage(c, pg, info, fin) {
    var dd = clone(pg);
    (dd.layers || []).forEach(function (l) { if (isGuide(l, info.guides)) l.visible = false; });
    var widthMm = info.print ? info.total.w : fin.w;
    var want = (widthMm / 25.4 * DPI) / pg.width;
    var cur = c.doc(), ms = c.maxScale ? c.maxScale() : 2;
    var cap = Math.min(ms * Math.max(cur.width, cur.height) / Math.max(pg.width, pg.height), ms * Math.sqrt(cur.width * cur.height / (pg.width * pg.height)), 4);
    var scale = clamp(want, 0.25, Math.max(0.25, cap));
    return c.hiddenRender(dd, scale, { includeBackground: true });
  }

  function open(c) {
    c = c || global.LEStudio;
    if (!c || !c.S || !c.S.project) return;
    c.syncProject && c.syncProject();
    var P = c.S.project, all = pagesOf(c);
    var designs = all.map(function (pg, i) { return { i: i, pg: pg }; }).filter(function (x) { return !isSheet(x.pg); });
    if (!designs.length) designs = all.map(function (pg, i) { return { i: i, pg: pg }; });
    var act = all[P.activePage];
    var firstInfo = analyse(isSheet(act) ? designs[0].pg : act, assetInfo(c));
    var pr = prefs();
    var st = {
      pages: designs.length > 1 && designs.length <= 4 ? 'all' : 'current',
      finished: firstInfo.print ? null : guessFinished(isSheet(act) ? designs[0].pg : act),
      addBleed: pr.addBleed !== false,
      quantity: pr.quantity || (firstInfo.kind === 'card' ? 100 : 50),
      paper: null,
      up: pr.up || 0,
      sheet: pr.sheet || (usLocale() ? 'letter' : 'a4')
    };
    st.paper = PAPERS[firstInfo.kind] || PAPERS.ask;

    var dl = d.createElement('dialog');
    dl.className = 'lp-sheet lps-sheet';
    dl.setAttribute('aria-label', 'Send to print shop');
    dl.innerHTML = '<div class="lp-sheet-in" tabindex="-1"></div>';
    dl.addEventListener('click', function (e) { if (e.target === dl || e.target.closest('[data-lps-close]')) dl.close(); });
    dl.addEventListener('close', function () { setTimeout(function () { dl.remove(); }, 0); });
    d.body.appendChild(dl);
    var inner = dl.firstChild;

    function chosen() {
      if (st.pages === 'all') return designs.map(function (x) { return x.pg; });
      return [isSheet(act) ? designs[0].pg : act];
    }
    function seg(name, opts, val, fn, help) {
      var w = d.createElement('div'); w.className = 'lps-seg'; w.setAttribute('role', 'group'); w.setAttribute('aria-label', name); w._help = help;
      opts.forEach(function (o) {
        var b = d.createElement('button'); b.type = 'button'; b.textContent = o[1]; b.setAttribute('aria-pressed', String(o[0] === val)); b.setAttribute('data-v', String(o[0]));
        b.onclick = function () { fn(o[0]); paint(); var again = inner.querySelector('[aria-label="' + name + '"] [data-v="' + o[0] + '"]'); if (again) again.focus(); };
        w.appendChild(b);
      });
      return w;
    }
    function row(label, node, help) {
      /* A label for one field; a plain row for a group of buttons (a label would click its first button). */
      var grp = node.classList && node.classList.contains('lps-seg');
      var r = d.createElement(grp ? 'div' : 'label'); r.className = 'lps-row'; help = help || node._help; if (help) r.setAttribute('data-le-help', help);
      r.innerHTML = '<span>' + esc(label) + '</span>'; r.appendChild(node); return r;
    }
    function paint() {
      var list = chosen(), info = analyse(list[0], assetInfo(c));
      var trim = info.print ? info.trim : { w: st.finished.w, h: st.finished.h };
      var bleed = info.hasBleed ? info.bleed : (st.addBleed ? 3 : 0);
      var sides = list.length === 2 ? 2 : 1;
      var lay = st.up ? nup({ trim: trim, bleed: bleed, up: st.up, sheet: st.sheet }) : null;
      inner.innerHTML = '<div class="lp-head"><div><h2>Send to print shop</h2><p>A print-ready PDF with a spec page first, crop marks and bleed. Print shops accept it without questions.</p></div><button type="button" class="lp-x" data-lps-close aria-label="Close">' + IC.x + '</button></div>';
      var facts = d.createElement('div'); facts.className = 'lps-facts';
      facts.innerHTML = '<div class="lps-fact" data-le-help="printshop.size"><small>Finished size</small><b>' + esc(r1(trim.w) + ' × ' + r1(trim.h) + ' mm') + '</b></div>' +
        '<div class="lps-fact" data-le-help="printshop.bleed"><small>Bleed</small><b>' + esc(bleed ? r1(bleed) + ' mm' + (info.hasBleed ? ' (in the design)' : ' (added)') : 'None') + '</b></div>' +
        '<div class="lps-fact" data-le-help="printshop.sides"><small>Pages</small><b>' + esc(list.length + (sides === 2 ? ' · front and back' : list.length > 1 ? ' designs' : ' · one side')) + '</b></div>' +
        (info.folds.length ? '<div class="lps-fact" data-le-help="printshop.folds"><small>Folds</small><b>' + esc(info.folds.length + ' fold' + (info.folds.length === 1 ? '' : 's') + ', marked') + '</b></div>' : '');
      var grid = d.createElement('div'); grid.className = 'lps-grid';
      grid.appendChild(facts);
      if (designs.length > 1) grid.appendChild(row('Pages', seg('Pages', [['current', 'This page'], ['all', 'All ' + designs.length + ' designs']], st.pages, function (v) { st.pages = v; }, 'printshop.pages')));
      if (!info.print) {
        var sel = d.createElement('select'); sel.setAttribute('data-lps', 'finished');
        var opts = FINISHED.slice();
        if (!opts.some(function (f) { return f.id === st.finished.id; })) opts.unshift(st.finished);
        sel.innerHTML = opts.map(function (f) { var land = list[0].width > list[0].height, w = f.w, h = f.h; if (f.id !== 'custom' && (land !== (w > h))) { var t = w; w = h; h = t; } return '<option value="' + esc(f.id) + '" data-w="' + w + '" data-h="' + h + '"' + (f.id === st.finished.id ? ' selected' : '') + '>' + esc(f.name) + '</option>'; }).join('');
        sel.onchange = function () { var o = sel.options[sel.selectedIndex]; st.finished = { id: o.value, name: o.textContent, w: +o.getAttribute('data-w'), h: +o.getAttribute('data-h') }; paint(); };
        grid.appendChild(row('Finished size', sel, 'printshop.finished'));
        var r0 = d.createElement('p'); r0.className = 'lps-note'; r0.textContent = 'This design has no print size, so choose the size it should come out. Its shape is kept; the closest size is picked for you.'; grid.appendChild(r0);
      }
      if (!info.hasBleed) {
        var ch = d.createElement('label'); ch.className = 'lps-check'; ch.setAttribute('data-le-help', 'printshop.addbleed');
        ch.innerHTML = '<input type="checkbox" data-lps="addbleed"' + (st.addBleed ? ' checked' : '') + '><span>Add 3 mm bleed by extending the edges</span>';
        ch.querySelector('input').onchange = function (e) { st.addBleed = e.target.checked; pr.addBleed = st.addBleed; savePrefs(pr); paint(); };
        grid.appendChild(ch);
      }
      var two = d.createElement('div'); two.className = 'lps-two';
      var q = d.createElement('input'); q.type = 'number'; q.min = '1'; q.max = '100000'; q.step = '1'; q.inputMode = 'numeric'; q.value = String(st.quantity); q.setAttribute('data-lps', 'quantity');
      q.oninput = function () { st.quantity = Math.max(1, Math.round(+q.value || 1)); pr.quantity = st.quantity; savePrefs(pr); };
      two.appendChild(row('Quantity', q, 'printshop.quantity'));
      var ps = d.createElement('select'); ps.setAttribute('data-lps', 'paper');
      var kinds = ['card', 'invitation', 'tent', 'sticker', 'flyer', 'poster', 'letter', 'ask'];
      ps.innerHTML = kinds.map(function (k) { return '<option' + (PAPERS[k] === st.paper ? ' selected' : '') + '>' + esc(PAPERS[k]) + '</option>'; }).join('');
      ps.onchange = function () { st.paper = ps.value; };
      two.appendChild(row('Paper suggestion', ps, 'printshop.paper'));
      grid.appendChild(two);
      grid.appendChild(row('Also on sheets (N-up)', seg('N-up', [[0, 'Off'], [2, '2-up'], [4, '4-up']], st.up, function (v) { st.up = v; pr.up = v; savePrefs(pr); }, 'printshop.nup')));
      if (st.up) {
        grid.appendChild(row('Sheet', seg('Sheet', [['a4', 'A4'], ['letter', 'Letter'], ['a3', 'A3']], st.sheet, function (v) { st.sheet = v; pr.sheet = v; savePrefs(pr); }, 'printshop.sheet')));
        var ln = d.createElement('p'); ln.className = 'lps-note'; ln.setAttribute('data-lps', 'nup-note');
        ln.textContent = lay && lay.ok ? lay.up + ' to a ' + lay.sheet.name + (lay.sheet.landscape ? ' landscape' : '') + ' sheet' + (lay.rotate ? ', turned to fit' : '') + ', with cut marks. ' + Math.ceil(st.quantity / lay.up) + ' sheets for ' + st.quantity + '.' : (lay ? lay.why : '');
        grid.appendChild(ln);
      }
      var colour = d.createElement('p'); colour.className = 'lps-note'; colour.setAttribute('data-le-help', 'printshop.colour');
      colour.textContent = 'Colours: the file is RGB. True CMYK needs the print shop’s own software, so the spec page asks them to convert it and names any bright screen colours that will print a little duller.';
      grid.appendChild(colour);
      inner.appendChild(grid);
      var status = d.createElement('div'); status.className = 'lps-result'; status.setAttribute('role', 'status'); status.setAttribute('aria-live', 'polite');
      inner.appendChild(status);
      var acts = d.createElement('div'); acts.className = 'lp-actions';
      var go = d.createElement('button'); go.type = 'button'; go.className = 'lp-btn lp-primary'; go.setAttribute('data-lps-act', 'make'); go.setAttribute('data-le-help', 'printshop.make');
      go.innerHTML = IC.print + '<span>Make print PDF</span>';
      go.onclick = function () { make(go, status, acts); };
      acts.appendChild(go);
      inner.appendChild(acts);
    }
    function make(go, status, acts) {
      go.disabled = true; go.querySelector('span').textContent = 'Preparing…';
      status.innerHTML = '<div class="lps-progress"><i></i></div>';
      var bar = status.querySelector('i');
      var list = chosen(), out = [], chain = Promise.resolve();
      list.forEach(function (pg, k) {
        chain = chain.then(function () {
          var info = analyse(pg, assetInfo(c));
          var fin = info.print ? null : st.finished;
          var trim = info.print ? info.trim : { w: fin.w, h: fin.h };
          return renderPage(c, pg, info, fin || info.total).then(function (cv) {
            return pageFromCanvas(cv, { trim: trim, bleed: info.print ? info.bleed : 0, addBleed: !info.hasBleed && st.addBleed ? 3 : 0, folds: info.folds, photos: info.photos.map(function (ph) { return { name: ph.name, dpi: Math.round(ph.dpi * (info.print ? 1 : (info.total.w / trim.w))) }; }), label: list.length === 2 ? (k ? 'back' : 'front') : '' }).then(function (pp) {
              cv.width = 1; cv.height = 1;
              out.push(pp);
              bar.style.width = Math.round((k + 1) / (list.length + 1) * 100) + '%';
            });
          });
        });
      });
      chain.then(function () {
        var info0 = analyse(list[0], assetInfo(c));
        return build({ name: P.name || 'Design', pages: out, quantity: st.quantity, sides: list.length === 2 ? 2 : 1, paper: st.paper, kind: info0.kind,
          nup: st.up ? { up: st.up, sheet: st.sheet } : null, specSheet: usLocale() ? 'letter' : 'a4' });
      }).then(function (res) {
        bar.style.width = '100%';
        var name = (LE.share ? LE.share.fileName((P.name || 'Design') + ' - print ready', 'pdf') : (c.safeName ? c.safeName(P.name) : 'design') + '-print.pdf');
        var blob = new Blob([res.bytes], { type: 'application/pdf' });
        LE.printShop._last = { name: name, size: blob.size, pages: res.pages, report: res.report };
        var g = out.reduce(function (m, p) { return p.gamut.ratio > m.ratio ? p.gamut : m; }, { ratio: 0, swatches: [] });
        var lows = out.filter(function (p) { return dpiVerdict(p.dpi).level !== 'ok'; });
        var li = [];
        li.push(['ok', res.pages + ' pages: the spec page, ' + out.length + ' artwork page' + (out.length === 1 ? '' : 's') + (res.report.sheets ? ' and ' + res.report.sheets + ' ' + st.up + '-up sheet' + (res.report.sheets === 1 ? '' : 's') : '') + ' · ' + (LE.share ? LE.share.fmt(blob.size) : Math.round(blob.size / 1024) + ' KB')]);
        li.push([lows.length ? 'warn' : 'ok', lows.length ? 'Resolution: ' + lows.map(function (p) { return p.dpi + ' dpi'; }).join(', ') + ' at this size. It may print soft.' : 'Resolution: ' + out.map(function (p) { return p.dpi; }).join(', ') + ' dpi at the finished size. Sharp.']);
        li.push([g.ratio > 0.01 ? 'warn' : 'ok', g.ratio > 0.01 ? 'About ' + Math.max(1, Math.round(g.ratio * 100)) + ' % uses bright screen colours CMYK cannot match; they will print a little duller.' : 'Colours: nothing very bright that CMYK cannot print.', g.ratio > 0.01 ? g.swatches : null]);
        res.report.warnings.filter(function (w) { return /fit/.test(w); }).forEach(function (w) { li.push(['warn', w]); });
        status.innerHTML = '<ul class="lps-checks">' + li.map(function (x) { return '<li class="is-' + x[0] + '">' + (x[0] === 'ok' ? IC.ok : IC.warn) + '<span>' + esc(x[1]) + (x[2] ? ' <span class="lps-swatches">' + x[2].map(function (h) { return '<i style="background:' + h + '" title="' + h + '"></i>'; }).join('') + '</span>' : '') + '</span></li>'; }).join('') + '</ul>';
        acts.innerHTML = '';
        var dlb = d.createElement('button'); dlb.type = 'button'; dlb.className = 'lp-btn lp-primary'; dlb.setAttribute('data-lps-act', 'download'); dlb.setAttribute('data-le-help', 'printshop.download');
        dlb.innerHTML = IC.down + '<span>Download PDF</span>';
        dlb.onclick = function () { c.download(blob, name); c.toast && c.toast('Downloaded ' + name); };
        var shb = d.createElement('button'); shb.type = 'button'; shb.className = 'lp-btn'; shb.setAttribute('data-lps-act', 'share'); shb.setAttribute('data-le-help', 'share.share');
        shb.innerHTML = IC.share + '<span>Share</span>';
        shb.onclick = function () {
          var send = function () { return LE.share.send([{ blob: blob, name: name }], { title: name.replace(/\.pdf$/, ''), text: 'Print file for ' + (P.name || 'my design') + ': spec on page 1, print at 100 %.', say: c.toast, download: c.download }); };
          if (LE.share) send(); else if (LE.modules) LE.modules.need('share').then(send);
        };
        acts.appendChild(dlb); acts.appendChild(shb);
        dlb.focus();
      }).catch(function (err) {
        go.disabled = false; go.querySelector('span').textContent = 'Make print PDF';
        status.innerHTML = '<p class="lps-note">' + esc((err && err.message) || 'The print file could not be made here.') + '</p>';
      });
    }
    paint();
    try { dl.showModal(); } catch (e) { dl.setAttribute('open', ''); }
    if (window.IT && IT.sheet) IT.sheet(dl, { mq: '(max-width: 719px)', head: '.lp-head', close: function () { dl.close(); } });   /* a phone: grip and drag */
    var f = inner.querySelector('[data-lps-act="make"]'); if (f) f.focus();
    return dl;
  }

  LE.printShop = { version: 1, SHEETS: SHEETS, PAPERS: PAPERS, FINISHED: FINISHED, analyse: analyse, nup: nup, gamut: gamut, outOfGamut: outOfGamut, dpiVerdict: dpiVerdict,
    guessFinished: guessFinished, extendBleed: extendBleed, pageFromCanvas: pageFromCanvas, build: build, open: open, _ansi: ansi };
})(window);
