/* JustEdit: the QR maker's interface (LE.qr.ui), shared by the tool page (/qr-code-generator/) and the studio's QR
   dialog. Docs: docs/QR.md. One editor (content, looks, shapes and colours, picture, frame, the scannability line),
   the exports (PNG, SVG, PDF, clipboard, hand-over to the studio) and "Make many" from a list. Styles: assets/css/qr.css.
   Everything stays on the device: pictures are read with FileReader-free canvas calls, lists with LE.variables. */
(function (global) {
  'use strict';
  var LE = global.LE = global.LE || {}, Q = LE.qr, doc = document, UI = Q.ui = {}, seq = 0;

  function el(html) { var t = doc.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function debounce(fn, ms) { var t; return function () { clearTimeout(t); t = setTimeout(fn, ms); }; }
  function clone(v) { return JSON.parse(JSON.stringify(v)); }
  function say(msg) { if (UI.toast) UI.toast(msg); else if (global.IT && global.IT.say) global.IT.say(msg); }
  function save(blob, name) {
    if (UI.download) return UI.download(blob, name);
    if (global.IT && global.IT.download) return global.IT.download(blob, name);
    var a = doc.createElement('a'), url = URL.createObjectURL(blob);
    a.href = url; a.download = name; doc.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
  }
  function toBlob(cv, type, q) { return new Promise(function (ok, no) { cv.toBlob(function (b) { if (b) ok(b); else no(new Error('This picture could not be made.')); }, type || 'image/png', q); }); }

  /* ---------- pictures: read on the device, made small enough to live inside the code's SVG ---------- */
  function loadPicture(file, edge, budget) {
    if (!file || !/^image\//.test(file.type || '')) return Promise.reject(new Error('Choose a picture file (PNG, JPG or WebP).'));
    if (file.size > 40 * 1024 * 1024) return Promise.reject(new Error('That picture is larger than 40 MB.'));
    var url = URL.createObjectURL(file);
    return new Promise(function (ok, no) { var im = new Image(); im.onload = function () { ok(im); }; im.onerror = function () { no(new Error('That picture could not be read.')); }; im.src = url; }).then(function (im) {
      URL.revokeObjectURL(url);
      return shrink(im, edge, budget);
    }, function (e) { URL.revokeObjectURL(url); throw e; });
  }
  function shrink(im, edge, budget) {
    var w0 = im.naturalWidth || im.width, h0 = im.naturalHeight || im.height, out = '';
    budget = budget || Q.LIMITS.picture;
    for (var e = edge; e >= 48; e = Math.round(e * 0.75)) {
      var k = Math.min(1, e / Math.max(w0, h0)), cv = doc.createElement('canvas');
      cv.width = Math.max(1, Math.round(w0 * k)); cv.height = Math.max(1, Math.round(h0 * k));
      var g = cv.getContext('2d');
      g.drawImage(im, 0, 0, cv.width, cv.height);
      var d = g.getImageData(0, 0, cv.width, cv.height).data, alpha = false;
      for (var i = 3; i < d.length; i += 4 * 7) if (d[i] < 250) { alpha = true; break; }
      out = alpha ? cv.toDataURL('image/png') : cv.toDataURL('image/jpeg', 0.84);
      if (out.length <= budget) return out;
    }
    throw new Error('That picture is too detailed to put inside a code.');
  }
  function reshrink(src, edge, budget) { return new Promise(function (ok, no) { var im = new Image(); im.onload = function () { try { ok(shrink(im, edge, budget)); } catch (e) { no(e); } }; im.onerror = no; im.src = src; }); }

  /* ---------- exports ---------- */
  var OUT = UI.out = {};
  OUT.flat = function (spec, transparent) { if (!transparent) return spec; var s = clone(spec); s.bg = null; return s; };
  /* o.sticker: draw the code inside that sticker (LE.qr.stickers). */
  OUT.png = function (spec, px, o) {
    if (o && o.sticker) { var a = OUT.art(spec, o.sticker); return Q.canvas(spec, px || 1024, { markup: a.markup, aspect: a.aspect }).then(function (cv) { return toBlob(cv, 'image/png'); }); }
    return Q.canvas(spec, px || 1024, o).then(function (cv) { return toBlob(cv, 'image/png'); });
  };
  OUT.svg = function (spec, o) { return new Blob([o && o.sticker ? OUT.art(spec, o.sticker).markup : Q.svg(spec, o)], { type: 'image/svg+xml' }); };
  function vars() {
    if (LE.variables && LE.variables.ZipWriter) return Promise.resolve(LE.variables);
    if (!LE.lazy) LE.lazy = Q.lazy;
    return Q.lazy(Q.BASE + 'le-variables.js').then(function () { if (!LE.variables) throw new Error('The list reader did not load.'); return LE.variables; });
  }
  UI.vars = vars;
  var PAPER = { a4: [210, 297, 'A4'], letter: [215.9, 279.4, 'Letter'] };
  /* pdf(items, { paper, cols, marks, fill, title, ctl, onProgress }) → Blob. items: [{ spec, caption }]; fill repeats the
     first one until a page is full. One sheet page at a
     time (JPEG at 200 dpi through LE.variables.PdfWriter), so memory stays flat however long the list is. */
  OUT.pdf = function (items, o) {
    o = o || {};
    var P = PAPER[o.paper] || PAPER.a4, cols = Math.max(1, Math.min(8, Math.round(o.cols || 1))), m = 10, gap = cols > 1 ? 6 : 0, K = 200 / 25.4;
    var caps = items.some(function (it) { return it.caption; }), capOf = function (it) { return caps ? (it.caption || ' ') : undefined; };
    var a = items[0].sticker ? OUT.art(items[0].spec, items[0].sticker).aspect : Q.aspect(items[0].spec, { caption: capOf(items[0]) });
    var cw = cols === 1 ? Math.min(P[0] - 2 * m, 120) : (P[0] - 2 * m - (cols - 1) * gap) / cols, ch = cw / a;
    if (ch > P[1] - 2 * m) { ch = P[1] - 2 * m; cw = ch * a; }
    var rows = cols === 1 ? 1 : Math.max(1, Math.floor((P[1] - 2 * m + gap) / (ch + gap))), per = cols * rows;
    if (o.fill) { items = []; while (items.length < per) items.push(arguments[0][0]); }
    var x0 = (P[0] - (cols * cw + (cols - 1) * gap)) / 2, y0 = cols === 1 ? (P[1] - ch) / 2 : (P[1] - (rows * ch + (rows - 1) * gap)) / 2;
    return vars().then(function (V) {
      var W = new V.PdfWriter(), i = 0, ctl = o.ctl || {};
      function sheet() {
        if (i >= items.length || ctl.cancelled) return null;
        var cv = doc.createElement('canvas'), g = cv.getContext('2d'), n = 0;
        cv.width = Math.round(P[0] * K); cv.height = Math.round(P[1] * K);
        g.fillStyle = '#ffffff'; g.fillRect(0, 0, cv.width, cv.height);
        function cell() {
          if (n >= per || i >= items.length) return null;
          var it = items[i], c = n % cols, r = Math.floor(n / cols), x = (x0 + c * (cw + gap)) * K, y = (y0 + r * (ch + gap)) * K;
          return wait(ctl).then(function () { if (it.sticker) { var ar = OUT.art(it.spec, it.sticker); return Q.canvas(it.spec, Math.round(cw * K), { markup: ar.markup, aspect: ar.aspect }); } return Q.canvas(it.spec, Math.round(cw * K), { caption: capOf(it) }); }).then(function (code) {
            g.drawImage(code, Math.round(x), Math.round(y));
            if (o.marks !== false && cols > 1) marks(g, x, y, cw * K, ch * K, K);
            i++; n++;
            if (o.onProgress) o.onProgress(i, items.length);
            return cell();
          });
        }
        return Promise.resolve(cell()).then(function () { return toBlob(cv, 'image/jpeg', 0.93); }).then(function (jpg) {
          return W.addPage(jpg, cv.width, cv.height, P[0] / 25.4 * 72, P[1] / 25.4 * 72);
        }).then(sheet);
      }
      return Promise.resolve(sheet()).then(function () { if (ctl.cancelled) { W.abort(); throw cancelled(); } return W.finish(o.title || 'QR codes'); });
    });
  };
  function marks(g, x, y, w, h, K) {
    var len = 3 * K, off = 1 * K;
    g.save(); g.strokeStyle = '#6b6577'; g.lineWidth = Math.max(1, 0.15 * K); g.beginPath();
    [[x, y, -1, -1], [x + w, y, 1, -1], [x, y + h, -1, 1], [x + w, y + h, 1, 1]].forEach(function (p) {
      g.moveTo(p[0] + p[2] * off, p[1]); g.lineTo(p[0] + p[2] * (off + len), p[1]);
      g.moveTo(p[0], p[1] + p[3] * off); g.lineTo(p[0], p[1] + p[3] * (off + len));
    });
    g.stroke(); g.restore();
  }
  function cancelled() { var e = new Error('Cancelled.'); e.code = 'cancelled'; return e; }
  function wait(ctl) {
    if (!ctl || !ctl.paused) return new Promise(function (ok) { setTimeout(ok, 0); });
    return new Promise(function (ok) { var t = setInterval(function () { if (!ctl.paused || ctl.cancelled) { clearInterval(t); ok(); } }, 120); });
  }
  /* A design layer for the studio: the spec alone, the studio draws it (le-design.js). */
  OUT.layer = function (spec) { var w = 640, a = Q.aspect(spec); return { id: 'qr', type: 'svg', name: 'QR · ' + String(spec.text).slice(0, 30), qr: spec, x: Math.round((1080 - w) / 2), y: Math.round((1080 - w / a) / 2), w: w, h: Math.round(w / a) }; };
  /* A sticker as design layers, centred on a 1080 page (art, the code with its spec, the words). */
  OUT.stickerLayers = function (spec, sticker, page) {
    page = page || { w: 1080, h: 1080 };
    var a = Q.stickers.aspect(sticker), w = Math.round(Math.min(page.w * 0.6, page.h * 0.7 * a)), h = w / a;
    return Q.stickers.layers(sticker, spec, { x: Math.round((page.w - w) / 2), y: Math.round((page.h - h) / 2), w: w, id: 'qr-sticker' });
  };
  OUT.design = function (spec, sticker) { return { format: 'justedit-design', version: 1, name: sticker ? 'QR sticker' : 'QR code', pages: [{ width: 1080, height: 1080, background: '#FFFFFF', layers: sticker && Q.stickers ? OUT.stickerLayers(spec, sticker) : [OUT.layer(spec)] }] }; };
  function b64url(bytes) { var s = ''; for (var i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000)); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
  function deflate(bytes) {
    if (typeof CompressionStream === 'undefined') return Promise.resolve(null);
    var cs = new CompressionStream('deflate-raw'), w = cs.writable.getWriter();
    w.write(bytes); w.close();
    return new Response(cs.readable).arrayBuffer().then(function (b) { return new Uint8Array(b); }, function () { return null; });
  }
  /* studioLink(spec) → Promise<{ url, smaller, dropped }>: the studio's own template link (#d=…, docs/FORMAT-DESIGN.md).
     Links hold 30,000 characters, so a picture inside the code is made smaller until it fits, or left out and said so. */
  OUT.studioLink = function (spec, base, sticker) {
    var LIMIT = 29000, root = base || new URL((doc.documentElement.getAttribute('data-root') || '../') + 'studio/', location.href).href;
    function pack(s) {
      var bytes = new TextEncoder().encode(JSON.stringify(OUT.design(s, sticker)));
      return deflate(bytes).then(function (z) { return z ? 'z' + b64url(z) : 'j' + b64url(bytes); });
    }
    var tries = [[spec, 0]];
    function attempt(s, step) {
      return pack(s).then(function (p) {
        if (p.length <= LIMIT) return { url: root + '#d=' + p, smaller: step > 0, dropped: false };
        if ((!s.image && !s.picture) || step >= 5) { var bare = clone(s); delete bare.image; delete bare.picture; return pack(bare).then(function (p2) { return { url: root + '#d=' + p2, smaller: false, dropped: !!(s.image || s.picture) }; }); }
        var next = clone(s), edge = [200, 150, 110, 80, 60][step], jobs = [];
        ['image', 'picture'].forEach(function (k) { if (next[k]) jobs.push(reshrink(next[k].src, k === 'image' ? edge : edge * 1.6, 9000 - step * 1200).then(function (src) { next[k].src = src; }, function () { delete next[k]; })); });
        return Promise.all(jobs).then(function () { return attempt(next, step + 1); });
      });
    }
    return attempt(tries[0][0], 0);
  };
  /* copy(spec) → what reached the clipboard: 'both' (a PNG for anywhere, our design layer for the studio), 'png' or 'text'. */
  OUT.copy = function (spec, sticker) {
    return OUT.png(spec, 768, sticker ? { sticker: sticker } : null).then(function (png) {
      var CI = global.ClipboardItem, cb = navigator.clipboard;
      if (!CI || !cb || !cb.write) throw new Error('no clipboard');
      return new Promise(function (ok) { var r = new FileReader(); r.onload = function () { ok(r.result); }; r.readAsDataURL(png); }).then(function (uri) {
        var html = '<img alt="QR code" data-le-design="' + esc(JSON.stringify(Object.assign(OUT.layer(Q.isPlain(spec) ? spec : Q.clean(spec)), sticker ? { sticker: sticker } : {}))) + '" src="' + uri + '">';
        return cb.write([new CI({ 'image/png': png, 'text/html': new Blob([html], { type: 'text/html' }) })]).then(function () { return 'both'; }, function () {
          return cb.write([new CI({ 'image/png': png })]).then(function () { return 'png'; });
        });
      });
    }).catch(function () {
      return navigator.clipboard && navigator.clipboard.writeText ? navigator.clipboard.writeText(spec.text).then(function () { return 'text'; }) : Promise.reject(new Error('This browser does not allow copying pictures.'));
    });
  };
  /* The sticker that came with a copied code, cleaned, or null. */
  UI.stickerFromPaste = function (html) {
    try {
      var im = new DOMParser().parseFromString(String(html || '').slice(0, 2000000), 'text/html').querySelector('img[data-le-design]');
      var o = im ? JSON.parse(im.getAttribute('data-le-design')) : null;
      return o && o.sticker && typeof o.sticker === 'object' && Q.stickers ? Q.stickers.clean(o.sticker) : null;
    } catch (e) { return null; }
  };
  /* The design layer inside pasted HTML (the studio's paste handler calls this). Returns a clean spec or null. */
  UI.fromPaste = function (html) {
    try {
      var im = new DOMParser().parseFromString(String(html || '').slice(0, 2000000), 'text/html').querySelector('img[data-le-design]');
      var o = im ? JSON.parse(im.getAttribute('data-le-design')) : null;
      if (!o || !o.qr || typeof o.qr.text !== 'string' || !o.qr.text) return null;
      return Q.isPlain(o.qr) ? { text: String(o.qr.text).slice(0, Q.LIMITS.text), fg: Q.color.hex(o.qr.fg) || '#17131f', bg: Q.color.hex(o.qr.bg), ec: Q.clean(o.qr).ec } : Q.clean(o.qr);
    } catch (e) { return null; }
  };

  /* ---------- the editor ---------- */
  /* One editor for the tool page and the studio dialog: a large live preview with a scan badge, content types with
     smart forms, a row of ready-made looks, then folds where every choice is a real mini-render of the person's own
     code (dot shape, corners, colours, gradients, logo, frame or sticker, margin, strength). Help ids: data-le-help,
     texts in assets/data/help/qr.json. Stickers (assets/js/le-qr-sticker.js) load with the editor. */
  var SHAPE_NAMES = { square: 'Squares', rounded: 'Rounded', dots: 'Dots', diamond: 'Soft diamonds', vbars: 'Tall bars', hbars: 'Wide bars', connected: 'Connected' };
  var EYE_NAMES = { square: 'Square', rounded: 'Rounded', circle: 'Circle', leaf: 'Leaf', dot: 'Dot' };
  var FRAME_NAMES = { none: 'None', label: 'Label below', tab: 'Speech tab', badge: 'Badge', ticket: 'Ticket' };
  var EC_NAMES = { L: ['Light', '7% repair'], M: ['Standard', '15% repair'], Q: ['Strong', '25% repair'], H: ['Strongest', '30% repair'] };
  /* Colour pairs (dots, background) offered as tiles; all pass the contrast check. */
  var PALETTES = [['#17131f', '#ffffff', 'Ink'], ['#0b3d91', '#f5f8ff', 'Navy'], ['#14532d', '#f3f8f1', 'Forest'], ['#581c58', '#fbf5fb', 'Plum'], ['#7f1d1d', '#fff7f5', 'Maroon'],
    ['#0f766e', '#f0fdfa', 'Teal'], ['#4a2c17', '#fbf3e4', 'Coffee'], ['#27272a', '#f4f4f5', 'Graphite'], ['#1e1b4b', '#eef2ff', 'Indigo'], ['#111111', '#fff8db', 'Lemon']];
  var GRADS = [['solid', 'One colour'], ['#9f1239,#c2410c', 'Sunset'], ['#0e7490,#1d4ed8', 'Ocean'], ['#1e3a8a,#6d28d9', 'Midnight'], ['#065f46,#0e7490', 'Lagoon'], ['#7c2d12,#b45309', 'Amber'],
    ['#be185d,#6b21a8', 'Berry glow', 'radial'], ['#0f172a,#475569', 'Steel'], ['#14532d,#3f6212', 'Moss'], ['#9d174d,#1e3a8a', 'Dusk']];
  var EYE_COLORS = [['', 'Same as dots'], ['#dc2626', 'Red'], ['#ea580c', 'Orange'], ['#1d4ed8', 'Blue'], ['#047857', 'Green'], ['#7c3aed', 'Violet'], ['#db2777', 'Pink'], ['#111111', 'Black']];
  var LOGOS = ['wifi', 'phone', 'mail', 'pin', 'rupee', 'utensils', 'cup', 'bag', 'heart', 'star', 'camera', 'chat', 'user', 'calendar', 'link', 'play'];
  /* Small line icons for the content types (24-unit grid). */
  var TYPE_ICON = { link: 'M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1', text: 'M5 6h14M5 12h14M5 18h9',
    wifi: 'M2.5 8.8a14 14 0 0 1 19 0M5.6 12.3a9.5 9.5 0 0 1 12.8 0M8.8 15.7a5 5 0 0 1 6.4 0M12 19.4v.1', contact: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.5 21a7.5 7.5 0 0 1 15 0',
    email: 'M3 5.5h18v13H3zM3.5 6.5l8.5 6.5 8.5-6.5', phone: 'M8 2h8a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2zM11 18.5h2', sms: 'M4 5h16v11H10l-5 4v-4H4z',
    chat: 'M4 5h16v11H10l-5 4v-4H4zM8 10.5h8', location: 'M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21zM12 12a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z', event: 'M4 6h16v14H4zM4 10h16M8 3v5M16 3v5',
    pay: 'M7 4h10M7 8.5h10M7 4h3.5a4.5 4.5 0 0 1 0 9H7l8 7', whatsapp: 'M12 3.5a8.5 8.5 0 0 0-7.3 12.9L3.5 20.5l4.2-1.1A8.5 8.5 0 1 0 12 3.5zM9 9c0 3.3 2.7 6 6 6', social: 'M4 7.5h3.2L9 5h6l1.8 2.5H20V19H4zM12 16.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z',
    app: 'M12 3v12M7 10l5 5 5-5M4 20h16' };
  function ico(d) { return '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="' + d + '" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>'; }
  function guess(text) {
    if (/^upi:\/\/pay\?/i.test(text)) { var q = {}; text.replace(/^upi:\/\/pay\?/i, '').split('&').forEach(function (p) { var kv = p.split('='); try { q[kv[0]] = decodeURIComponent(kv[1] || ''); } catch (e) { q[kv[0]] = kv[1] || ''; } }); return ['pay', { upiId: q.pa || '', payee: q.pn || '', amount: q.am ? String(Number(q.am)) : '', note: q.tn || '', currency: 'INR' }]; }
    if (/^WIFI:/.test(text)) { var m = /S:((?:\\.|[^;])*)/.exec(text), p = /P:((?:\\.|[^;])*)/.exec(text), t = /T:([^;]*)/.exec(text); return ['wifi', { ssid: m ? m[1].replace(/\\(.)/g, '$1') : '', password: p ? p[1].replace(/\\(.)/g, '$1') : '', security: t ? t[1] : 'WPA', hidden: /H:true/.test(text) }]; }
    return /^https?:\/\//i.test(text) ? ['link', { url: text }] : ['text', { text: text }];
  }
  function stickersReady() { return Q.stickers ? Promise.resolve(Q.stickers) : Q.lazy(Q.BASE + 'le-qr-sticker.js').then(function () { return Q.stickers; }); }
  UI.stickersReady = stickersReady;
  /* What an export draws: the code alone, or the code inside its sticker. */
  OUT.art = function (spec, sticker) {
    if (sticker && Q.stickers) return { markup: Q.stickers.svg(sticker, spec), aspect: Q.stickers.aspect(sticker) };
    return { markup: Q.svg(spec), aspect: Q.aspect(spec) };
  };

  UI.editor = function (host, opts) {
    opts = opts || {};
    var page = opts.mode !== 'studio', P = page ? 'f-' : 'sxq-' + (++seq) + '-';
    var start = opts.spec || Q.withStyle('https://justedit.io/', 'ink');
    var keepPlain = !!opts.spec && Q.isPlain(opts.spec), st = Q.clean(start), g0 = opts.type ? [opts.type, opts.values || {}] : guess(st.text);
    var type = g0[0], values = {}, report = null, pending = null, syncs = [], gals = [], error = null, fieldErr = {}, touched = {}, brand = opts.brand || null;
    var sticker = opts.sticker || null, logoCache = {}, lookId = null;
    values[type] = g0[1];
    function fold(sec, id, title, help) {
      return '<details class="qr-sec le-fold" data-sec="' + sec + '" data-le-fold="qr-' + id + '"' + (opts.open === sec ? ' open' : '') + '><summary data-le-help="' + help + '"><span>' + title + '</span><em class="qr-sum" data-sum="' + sec + '"></em></summary><div class="qr-grid"></div></details>';
    }
    var root = el('<div class="qr-app" data-mode="' + (page ? 'page' : 'studio') + '">' +
      '<div class="qr-stage"><div class="qr-prev"><canvas' + (page ? ' id="cv"' : '') + ' width="640" height="640" role="img" aria-label="QR code preview"></canvas></div>' +
      '<div class="qr-badge" data-state="wait" data-le-help="qr-scan-check" aria-hidden="true"><i></i><b>Checking</b><span></span></div>' +
      '<p class="qr-status" role="status" aria-live="polite" data-state="wait">Checking…</p>' +
      '<div class="qr-anyway" hidden><span>This code did not pass the test scan, so people may not be able to use it. Use the fix above, or go ahead knowing it may not work.</span><button type="button" class="btn btn-sm" data-anyway>' + esc(opts.anyway || 'Download anyway') + '</button><button type="button" class="btn btn-sm" data-cancel>Cancel</button></div>' +
      '<div class="qr-actions"></div></div>' +
      '<div class="qr-controls">' +
      '<section class="qr-sec qr-sec-content"><h3>What the code holds</h3><div class="qr-tabs" role="group" aria-label="Content type"></div><div class="qr-fields"></div><p class="qr-hint" data-len></p></section>' +
      '<section class="qr-sec"><h3>Looks <small>your code, drawn in each</small></h3><div class="qr-presets" role="group" aria-label="Ready-made looks"></div></section>' +
      fold('style', 'dots', 'Dots and corners', 'qr-sec-dots') + fold('color', 'colours', 'Colours', 'qr-sec-colours') + fold('picture', 'logo', 'Logo or picture', 'qr-sec-logo') +
      fold('frame', 'frame', 'Frame or sticker', 'qr-sec-frame') + fold('advanced', 'advanced', 'Margin and strength', 'qr-sec-advanced') +
      '</div></div>');
    host.appendChild(root);
    var cv = root.querySelector('canvas'), status = root.querySelector('.qr-status'), anyway = root.querySelector('.qr-anyway'), badge = root.querySelector('.qr-badge');
    var tabs = root.querySelector('.qr-tabs'), fields = root.querySelector('.qr-fields'), lenNote = root.querySelector('[data-len]'), presetBox = root.querySelector('.qr-presets');
    function secBody(n) { return root.querySelector('[data-sec="' + n + '"] .qr-grid'); }
    function sum(n, text) { var e = root.querySelector('[data-sum="' + n + '"]'); if (e) e.textContent = text; }
    /* "More options" inside a section: the few basic choices stay in view, the rest sits in a plain fold that remembers its state
       (data-le-fold) and opens by itself when a choice inside it is in use (active()). Returns the body; .fold is the <details>. */
    var HELP = { dots: 'qr-sec-dots', colours: 'qr-sec-colours', logo: 'qr-picture', frame: 'qr-sec-frame' };
    function more(id, label, active) {
      var d = el('<details class="qr-more le-fold" data-le-fold="qr-' + id + '-more"><summary data-le-help="' + (HELP[id] || 'qr-sec-advanced') + '"><span>' + esc(label || 'More options') + '</span></summary><div class="qr-grid"></div></details>'), b = d.lastChild;
      b.fold = d;
      syncs.push(function () { var on = !!active(); if (on) { d.setAttribute('data-le-active', '1'); if (!d.open) d.open = true; } else d.removeAttribute('data-le-active'); });
      return b;
    }

    /* ---- small control builders; each registers a sync so presets and fixes refresh the form ---- */
    function wrap(label, inner, cls, help) { var w = el('<label class="qr-f ' + (cls || '') + '"><span>' + esc(label) + '</span></label>'); inner.setAttribute('data-k', Q.slug(label)); if (help) inner.setAttribute('data-le-help', help); w.appendChild(inner); return w; }
    function segCtl(label, list, get, set, help) {
      var w = el('<div class="qr-f qr-f-wide"><span>' + esc(label) + '</span><span class="seg qr-seg" role="group" data-k="' + Q.slug(label) + '" aria-label="' + esc(label) + '"' + (help ? ' data-le-help="' + help + '"' : '') + '></span></div>'), box = w.lastChild;
      list.forEach(function (it) { var b = el('<button type="button" data-v="' + esc(it[0]) + '">' + esc(it[1]) + '</button>'); b.onclick = function () { set(it[0]); changed(); }; box.appendChild(b); });
      syncs.push(function () { var v = String(get()); [].forEach.call(box.children, function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-v') === v ? 'true' : 'false'); }); });
      return w;
    }
    function colCtl(label, get, set, help) {
      var i = el('<input type="color" class="qr-color">');
      i.oninput = function () { set(i.value); changed(true); };
      i.onchange = function () { changed(); };
      syncs.push(function () { i.value = get() || '#ffffff'; });
      return wrap(label, i, 'qr-f-color', help);
    }
    function rngCtl(label, min, max, step, get, set, fmt, help) {
      var i = el('<input type="range" min="' + min + '" max="' + max + '" step="' + step + '">'), w = wrap(label, i, '', help), out = el('<output></output>');
      w.firstChild.appendChild(out);
      i.oninput = function () { set(Number(i.value)); out.textContent = ' ' + fmt(Number(i.value)); changed(true); };
      i.onchange = function () { changed(); };
      syncs.push(function () { i.value = get(); out.textContent = ' ' + fmt(Number(i.value)); });
      return w;
    }
    function chkCtl(label, get, set, help) {
      var w = el('<label class="check qr-f-wide"' + (help ? ' data-le-help="' + help + '"' : '') + '><input type="checkbox" role="switch"> <span>' + esc(label) + '</span></label>'), i = w.firstChild;
      i.onchange = function () { set(i.checked); changed(); };
      syncs.push(function () { i.checked = !!get(); });
      return w;
    }
    function fileCtl(label, onFile, help) {
      var w = el('<label class="btn btn-sm qr-file" tabindex="0" role="button"' + (help ? ' data-le-help="' + help + '"' : '') + '><input type="file" accept="image/png,image/jpeg,image/webp,image/gif" hidden><span>' + esc(label) + '</span></label>'), i = w.firstChild;
      w.onkeydown = function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); i.click(); } };
      i.onchange = function () { var fl = i.files && i.files[0]; i.value = ''; if (fl) onFile(fl); };
      return w;
    }
    function group(cond, kids) { var d = el('<div class="qr-grid qr-f-wide"></div>'); kids.forEach(function (k) { d.appendChild(k); }); syncs.push(function () { d.hidden = !cond(); }); return d; }
    function eye() { st.eye = st.eye || { outer: 'square', inner: 'square' }; return st.eye; }
    function eyeNow() { return st.eye || { outer: 'square', inner: 'square' }; }
    function grad() { return typeof st.fg === 'object' ? st.fg : null; }
    function solid() { return grad() ? grad().stops[0].color : st.fg; }

    /* ---- galleries: one button per choice, each a real render of this code with that choice ---- */
    function thumbText() { var t = st.text; return t && t.length <= 90 && !error ? t : 'https://justedit.io/'; }
    function base() { var s = clone(Q.clean(st)); s.text = thumbText(); delete s.picture; delete s.image; delete s.frame; return s; }
    function svgUri(markup) { return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(markup); }
    /* gallery(label, help, items, isOn, pick, o): items() → [{ v, name, help, spec | markup }]; o.cls for a wider tile. */
    function gallery(label, help, items, isOn, pick, o) {
      o = o || {};
      var w = el('<div class="qr-f qr-f-wide"><span>' + esc(label) + '</span><div class="qr-gal' + (o.cls ? ' ' + o.cls : '') + '" role="group" data-k="' + Q.slug(label) + '" aria-label="' + esc(label) + '" data-le-help="' + help + '"></div></div>'), box = w.lastChild;
      var G = { box: box, last: '', render: function () {
        var list = items(), key = JSON.stringify([list.map(function (it) { return it.v; }), o.live ? JSON.stringify(base()) : '', thumbText()]);
        if (G.last === key && box.children.length === list.length) return;
        G.last = key;
        box.innerHTML = '';
        list.forEach(function (it) {
          var b = el('<button type="button" class="qr-tile" data-v="' + esc(it.v) + '"' + (it.help ? ' data-le-help="' + it.help + '"' : '') + ' title="' + esc(it.title || it.name) + '"><img alt="" width="64" height="64" decoding="async"><span>' + esc(it.name) + '</span></button>');
          try { var m = it.markup || (it.spec ? Q.svg(it.spec, { plain: false }) : ''); if (m) b.firstChild.src = svgUri(m); else b.firstChild.remove(); } catch (e) { b.firstChild.remove(); }
          if (it.disabled) { b.disabled = true; b.title = it.disabled; }
          b.onclick = function () { pick(it.v); lookId = null; changed(); };
          box.appendChild(b);
        });
        G.sync();
      }, sync: function () { [].forEach.call(box.children, function (b) { b.setAttribute('aria-pressed', isOn(b.getAttribute('data-v')) ? 'true' : 'false'); }); } };
      gals.push(G);
      syncs.push(G.sync);
      return w;
    }
    function variant(patch) { var s = base(); Object.keys(patch).forEach(function (k) { if (patch[k] === undefined) delete s[k]; else s[k] = patch[k]; }); return s; }

    /* ---- dots and corners ---- */
    var S = secBody('style');
    S.appendChild(gallery('Dot shape', 'qr-dot-shape', function () { return Q.SHAPES.map(function (s) { return { v: s, name: SHAPE_NAMES[s], help: 'qr-shape-' + s, spec: variant({ shape: s }) }; }); }, function (v) { return (st.shape || 'square') === v; }, function (v) { st.shape = v; }, { live: true }));
    var Sm = more('dots', 'More options', function () { var e = eyeNow(); return e.outer !== 'square' || e.inner !== 'square'; });
    Sm.appendChild(gallery('Corner frames', 'qr-eye-outer', function () { return Q.EYES.outer.map(function (s) { var e = clone(eyeNow()); e.outer = s; if (Q.EYES.pairs[s].indexOf(e.inner) < 0) e.inner = Q.EYES.pairs[s][0]; return { v: s, name: EYE_NAMES[s], help: 'qr-eye-' + s, spec: variant({ eye: e }) }; }); }, function (v) { return eyeNow().outer === v; }, function (v) { eye().outer = v; if (Q.EYES.pairs[v].indexOf(eye().inner) < 0) eye().inner = Q.EYES.pairs[v][0]; }, { live: true }));
    Sm.appendChild(gallery('Corner centres', 'qr-eye-inner', function () { return Q.EYES.pairs[eyeNow().outer].map(function (s) { var e = clone(eyeNow()); e.inner = s; return { v: s, name: EYE_NAMES[s], help: 'qr-eye-centre-' + s, spec: variant({ eye: e }) }; }); }, function (v) { return eyeNow().inner === v; }, function (v) { eye().inner = v; }, { live: true }));
    Sm.appendChild(el('<p class="qr-hint qr-f-wide">Only corner centres that scan inside the chosen frame are offered.</p>'));
    S.appendChild(Sm.fold);

    /* ---- colours ---- */
    var Cc = secBody('color');
    function palettes() { var list = PALETTES.slice(); (brand && brand.colors || []).slice(0, 4).forEach(function (c, i) { c = Q.color.hex(c); if (c && Q.color.ratio(c, '#ffffff') >= 4.5) list.unshift([c, '#ffffff', i ? 'Brand ' + (i + 1) : 'Your brand']); }); return list; }
    Cc.appendChild(gallery('Colour pairs', 'qr-palette', function () { return palettes().map(function (p) { return { v: p[0] + ',' + p[1], name: p[2], help: 'qr-palette', spec: variant({ fg: p[0], bg: p[1] }) }; }); },
      function (v) { return !grad() && v === String(st.fg).toLowerCase() + ',' + String(st.bg).toLowerCase(); }, function (v) { var p = v.split(','); st.fg = p[0]; st.bg = p[1]; }, { live: true }));
    var Cm = more('colours', 'More options', function () { var e = eyeNow(); return !!grad() || !st.bg || !!(e.outerColor || e.innerColor); });
    Cm.appendChild(gallery('Gradient', 'qr-gradient', function () {
      return GRADS.map(function (g) { var fg = g[0] === 'solid' ? solid() : { type: g[2] || 'linear', angle: 45, stops: g[0].split(',') }; return { v: g[0], name: g[1], help: g[0] === 'solid' ? 'qr-gradient-solid' : 'qr-gradient', spec: variant({ fg: fg }) }; });
    }, function (v) { var g = grad(); return v === 'solid' ? !g : !!g && g.stops.map(function (s) { return s.color; }).join(',') === v; }, function (v) {
      if (v === 'solid') { st.fg = solid(); return; }
      var gg = GRADS.filter(function (x) { return x[0] === v; })[0];
      st.fg = { type: gg[2] || 'linear', angle: grad() ? grad().angle : 45, stops: v.split(',').map(function (c, i, a) { return { at: i / (a.length - 1), color: c }; }) };
    }, { live: true }));
    Cm.appendChild(gallery('Corner colour', 'qr-eye-color', function () { return EYE_COLORS.map(function (c) { var e = clone(eyeNow()); delete e.outerColor; delete e.innerColor; if (c[0]) { e.outerColor = c[0]; e.innerColor = c[0] === '#111111' ? '#111111' : Q.color.mix(c[0], '#000000', 0.35); } return { v: c[0] || 'same', name: c[1], help: 'qr-eye-color', spec: variant({ eye: e }) }; }); },
      function (v) { var e = eyeNow(); return v === 'same' ? !e.outerColor : e.outerColor === v; }, function (v) { var e = eye(); if (v === 'same') { delete e.outerColor; delete e.innerColor; } else { e.outerColor = v; e.innerColor = v === '#111111' ? v : Q.color.mix(v, '#000000', 0.35); } }, { live: true }));
    Cc.appendChild(el('<p class="qr-hint qr-f-wide">Your own colours</p>'));
    Cc.appendChild(group(function () { return !grad(); }, [colCtl('Dots', function () { return st.fg; }, function (v) { st.fg = v; }, 'qr-color-dots')]));
    Cm.appendChild(group(function () { return !!grad(); }, [
      colCtl('From', function () { return grad().stops[0].color; }, function (v) { grad().stops[0].color = v; }, 'qr-gradient'),
      colCtl('To', function () { var s = grad().stops; return s[s.length - 1].color; }, function (v) { var s = grad().stops; s[s.length - 1].color = v; }, 'qr-gradient'),
      group(function () { return grad().type === 'linear'; }, [rngCtl('Direction', 0, 360, 15, function () { return grad().angle; }, function (v) { grad().angle = v; }, function (v) { return v + '°'; }, 'qr-gradient-angle')])
    ]));
    Cc.appendChild(group(function () { return !!st.bg; }, [colCtl('Background', function () { return st.bg; }, function (v) { st.bg = v; }, 'qr-color-bg')]));
    Cm.appendChild(group(function () { return !!(eyeNow().outerColor || eyeNow().innerColor); }, [
      colCtl('Corner frames', function () { return eyeNow().outerColor || solid(); }, function (v) { eye().outerColor = v; }, 'qr-eye-color'),
      colCtl('Corner centres', function () { return eyeNow().innerColor || eyeNow().outerColor || solid(); }, function (v) { eye().innerColor = v; }, 'qr-eye-color')
    ]));
    Cm.appendChild(chkCtl('See-through background', function () { return !st.bg; }, function (on) { st.bg = on ? null : '#ffffff'; }, 'qr-transparent'));
    Cc.appendChild(Cm.fold);

    /* ---- logo or picture ---- */
    var Pc = secBody('picture');
    function addPicture(key, edge, budget) {
      return function (file) {
        loadPicture(file, edge, budget).then(function (src) {
          if (key === 'image') st.image = { src: src, size: 0.22, fit: 'contain', round: 0.2 }; else st.picture = { src: src, dim: 0.6 };
          logoNow = key === 'image' ? 'upload' : logoNow;
          changed();
        }).catch(function (e) { say(e.message); });
      };
    }
    var logoNow = st.image ? 'upload' : 'none';
    function logoSrc(id) { var k = id + solid(); if (!logoCache[k] && Q.stickers) logoCache[k] = Q.stickers.iconPng(id, solid(), '#ffffff', 120).then(function (s) { logoCache[k + ':v'] = s; G.last = ''; galsLater(); return s; }, function () { return null; }); return logoCache[k + ':v'] || null; }
    var logoGal = gallery('Centre logo', 'qr-logo', function () {
      var list = [{ v: 'none', name: 'None', help: 'qr-logo-none', spec: variant({}) }];
      if (st.image && logoNow === 'upload') list.push({ v: 'upload', name: 'Yours', help: 'qr-logo-upload', spec: variant({ image: st.image }) });
      if (Q.stickers) LOGOS.forEach(function (id) { var s = logoSrc(id); list.push({ v: id, name: Q.stickers.ICONS[id].name, help: 'qr-logo-icon', spec: s ? variant({ image: { src: s, size: 0.2, fit: 'contain', round: 0.25 } }) : null }); });
      return list;
    }, function (v) { return logoNow === v; }, function (v) {
      if (v === 'none') { delete st.image; logoNow = 'none'; return; }
      if (v === 'upload') { logoNow = 'upload'; return; }
      var s = logoSrc(v);
      if (s) { st.image = { src: s, size: 0.2, fit: 'contain', round: 0.25 }; logoNow = v; }
    }, { live: true }), G = gals[gals.length - 1];
    Pc.appendChild(logoGal);
    Pc.appendChild(el('<p class="qr-hint qr-f-wide">Your own logo or photo stays on this device. With a logo the code uses its strongest repair setting so it still scans.</p>'));
    Pc.appendChild(fileCtl('Choose a centre picture', addPicture('image', 240, 60000), 'qr-logo-upload'));
    Pc.appendChild(group(function () { return !!st.image; }, [
      rngCtl('Size', 10, 30, 1, function () { return Math.round(st.image.size * 100); }, function (v) { st.image.size = v / 100; }, function (v) { return v + '% of the code'; }, 'qr-logo-size'),
      segCtl('Fit', [['contain', 'Whole picture'], ['cover', 'Fill the space']], function () { return st.image.fit; }, function (v) { st.image.fit = v; }, 'qr-logo-fit'),
      rngCtl('Roundness', 0, 50, 5, function () { return Math.round(st.image.round * 100); }, function (v) { st.image.round = v / 100; }, function (v) { return v === 50 ? 'circle' : v + '%'; }, 'qr-logo-round'),
      (function () { var b = el('<button type="button" class="btn btn-sm" data-remove="image" data-le-help="qr-logo-none">Remove centre picture</button>'); b.onclick = function () { delete st.image; logoNow = 'none'; changed(); }; return b; })()
    ]));
    var Pm = more('logo', 'Or a photo behind the code', function () { return !!st.picture; });
    Pm.appendChild(el('<p class="qr-hint qr-f-wide">Or a photo behind the code. It is dimmed and the code is drawn as dots on top, so cameras can still read it.</p>'));
    Pm.appendChild(fileCtl('Choose a background picture', addPicture('picture', 420, 105000), 'qr-picture'));
    Pm.appendChild(group(function () { return !!st.picture; }, [
      rngCtl('Dimming', 35, 90, 5, function () { return Math.round(st.picture.dim * 100); }, function (v) { st.picture.dim = v / 100; }, function (v) { return v + '%'; }, 'qr-picture-dim'),
      (function () { var b = el('<button type="button" class="btn btn-sm" data-remove="picture" data-le-help="qr-picture">Remove background picture</button>'); b.onclick = function () { delete st.picture; changed(); }; return b; })()
    ]));
    Pc.appendChild(Pm.fold);

    /* ---- frame or sticker ---- */
    var Fr = secBody('frame');
    function frame() { return st.frame || { style: 'none' }; }
    Fr.appendChild(gallery('Frame', 'qr-frame', function () { return Q.FRAMES.map(function (s) { var fr = s === 'none' ? undefined : { style: s, text: (st.frame && st.frame.text) || 'Scan me', color: st.frame && st.frame.color }; return { v: s, name: FRAME_NAMES[s], help: 'qr-frame-' + s, spec: variant({ frame: fr }) }; }); },
      function (v) { return !sticker && frame().style === v; }, function (v) { sticker = null; if (v === 'none') delete st.frame; else st.frame = Object.assign({ text: 'Scan me' }, st.frame || {}, { style: v }); }, { live: true }));
    var stickBox = el('<div class="qr-f qr-f-wide qr-stickers"><span>Stickers</span><p class="qr-hint">Designed call-outs around your code. Each one is test-scanned as a whole.</p><div class="qr-stick-groups"></div></div>'), stickGroups = stickBox.querySelector('.qr-stick-groups');
    Fr.appendChild(stickBox);
    var stickG = { box: stickGroups, last: '', render: function () {
      if (!Q.stickers) return;
      var sp = base(), key = JSON.stringify(sp) + '|' + JSON.stringify(sticker && { c: sticker.color, t: sticker.text });
      if (stickG.last === key) return;
      stickG.last = key;
      stickGroups.innerHTML = '';
      var K = Q.stickers, gs = {};
      K.DESIGNS.forEach(function (d) { (gs[d.group] = gs[d.group] || []).push(d); });
      Object.keys(K.GROUPS).forEach(function (gk) {
        if (!gs[gk]) return;
        var sec = el('<div class="qr-stick-group"><b>' + esc(K.GROUPS[gk]) + '</b><div class="qr-gal qr-gal-stick" role="group" aria-label="' + esc(K.GROUPS[gk]) + '"></div></div>'), box = sec.lastChild;
        gs[gk].forEach(function (d) {
          var sk = { design: d.id };
          if (sticker && sticker.color && sticker.design === d.id) sk = sticker;
          var b = el('<button type="button" class="qr-tile qr-tile-stick" data-sticker="' + d.id + '" data-le-help="qr-sticker-' + d.id + '" title="' + esc(d.name) + '"><img alt="" width="72" height="88" decoding="async"><span>' + esc(d.name) + '</span></button>');
          try { b.firstChild.src = svgUri(K.svg(sk, sp)); } catch (e) { /* the code is too long for a thumbnail */ }
          b.onclick = function () { var keep = sticker || {}; sticker = K.clean({ design: d.id, color: keep.color && keep.custom ? keep.color : null }); if (keep.custom) sticker.custom = true; delete st.frame; changed(); };
          box.appendChild(b);
        });
        stickGroups.appendChild(sec);
      });
      stickG.sync();
    }, sync: function () { [].forEach.call(stickGroups.querySelectorAll('[data-sticker]'), function (b) { b.setAttribute('aria-pressed', sticker && sticker.design === b.getAttribute('data-sticker') ? 'true' : 'false'); }); } };
    gals.push(stickG);
    syncs.push(stickG.sync);
    /* Words for the frame or the sticker */
    var ftext = el('<input class="input" type="text" maxlength="32" id="' + P + 'cta">');
    ftext.oninput = function () { if (sticker) sticker.text = ftext.value.slice(0, 28); else if (st.frame) st.frame.text = ftext.value; changed(true); };
    ftext.onchange = function () { changed(); };
    syncs.push(function () { if (doc.activeElement !== ftext) ftext.value = sticker ? sticker.text : frame().text || ''; });
    var fsub = el('<input class="input" type="text" maxlength="40" id="' + P + 'cta2">');
    fsub.oninput = function () { if (sticker) { sticker.sub = fsub.value.slice(0, 40); changed(true); } };
    fsub.onchange = function () { changed(); };
    syncs.push(function () { if (doc.activeElement !== fsub) fsub.value = sticker ? sticker.sub || '' : ''; });
    var chips = el('<div class="qr-chips qr-f-wide" data-le-help="qr-frame-words"></div>');
    ['Scan me', 'Menu', 'Pay here', 'Join Wi-Fi', 'Follow us', 'Review us', 'Order here', 'Book now'].forEach(function (t) { var b = el('<button type="button" class="chip">' + esc(t) + '</button>'); b.onclick = function () { if (sticker) sticker.text = t; else if (st.frame) st.frame.text = t; changed(); }; chips.appendChild(b); });
    var swatches = el('<div class="qr-swatches qr-f-wide" role="group" aria-label="Sticker colour" data-le-help="qr-sticker-color"></div>');
    function drawSwatches() {
      if (!Q.stickers) return;
      var list = (brand && brand.colors || []).map(Q.color.hex).filter(Boolean).slice(0, 5).concat(Q.stickers.COLORS), seen = {};
      swatches.innerHTML = '';
      list.forEach(function (c) {
        if (seen[c]) return; seen[c] = 1;
        var b = el('<button type="button" class="qr-swatch" data-color="' + c + '" aria-label="' + c + '" style="--sw:' + c + '"></button>');
        b.onclick = function () { if (sticker) { sticker.color = c; sticker.custom = true; } else if (st.frame) { st.frame.color = c; delete st.frame.ink; } changed(); };
        swatches.appendChild(b);
      });
      var cur = sticker ? sticker.color : st.frame && st.frame.color;
      [].forEach.call(swatches.children, function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-color') === cur ? 'true' : 'false'); });
    }
    syncs.push(drawSwatches);
    var iconSel = el('<select class="select"></select>');
    iconSel.onchange = function () { if (sticker) { sticker.icon = iconSel.value || 'none'; changed(); } };
    syncs.push(function () {
      if (!Q.stickers) return;
      if (!iconSel.options.length) iconSel.innerHTML = '<option value="">No icon</option>' + Object.keys(Q.stickers.ICONS).map(function (k) { return '<option value="' + k + '">' + esc(Q.stickers.ICONS[k].name) + '</option>'; }).join('');
      iconSel.value = sticker && sticker.icon ? sticker.icon : '';
    });
    /* Designs with an icon slot: drawing them with and without an icon differs. */
    function hasIcon() { if (!sticker || !Q.stickers) return false; var K = Q.stickers; return K.geometry(Object.assign({}, sticker, { icon: 'star' })).art !== K.geometry(Object.assign({}, sticker, { icon: 'none' })).art; }
    var Fm = more('frame', 'More options', function () { return !!(sticker ? sticker.custom || sticker.sub : st.frame && st.frame.color); });
    Fm.appendChild(group(function () { return !!sticker && sticker.sub != null; }, [wrap('Second line', fsub, 'qr-f-wide', 'qr-sticker-sub')]));
    Fm.appendChild(el('<span class="qr-f qr-f-wide qr-lbl">Colour</span>')); Fm.appendChild(swatches);
    Fm.appendChild(group(function () { return !!sticker; }, [colCtl('Your colour', function () { return sticker.color; }, function (v) { sticker.color = v; sticker.custom = true; }, 'qr-sticker-color'), group(hasIcon, [wrap('Icon', iconSel, '', 'qr-sticker-icon')])]));
    Fm.appendChild(group(function () { return !sticker && !!st.frame; }, [colCtl('Frame colour', function () { return frame().color || solid(); }, function (v) { st.frame.color = v; delete st.frame.ink; }, 'qr-frame-color')]));
    Fr.appendChild(group(function () { return !!st.frame || !!sticker; }, [wrap('Words', ftext, 'qr-f-wide', 'qr-frame-words'), chips,
      group(function () { return !!sticker; }, [(function () { var b = el('<button type="button" class="btn btn-sm" data-remove="sticker" data-le-help="qr-frame-none">No sticker</button>'); b.onclick = function () { sticker = null; changed(); }; return b; })()]),
      Fm.fold
    ]));

    /* ---- margin and strength ---- */
    var A = secBody('advanced');
    A.appendChild(gallery('Margin', 'qr-margin', function () { return [2, 3, 4, 6].map(function (q) { return { v: String(q), name: q === 4 ? '4 (standard)' : String(q), help: 'qr-margin', spec: variant({ quiet: q }) }; }); }, function (v) { return String(st.quiet == null ? 4 : st.quiet) === v; }, function (v) { st.quiet = Number(v); }, { live: true }));
    A.appendChild(gallery('Damage it survives', 'qr-ec', function () { return ['L', 'M', 'Q', 'H'].map(function (e) { return { v: e, name: EC_NAMES[e][0], title: EC_NAMES[e][0] + ': ' + EC_NAMES[e][1], help: 'qr-ec-' + e, spec: variant({ ec: e }), disabled: st.image && e !== 'H' ? 'A centre logo needs the strongest setting.' : null }; }); }, function (v) { return (st.image ? 'H' : st.ec) === v; }, function (v) { st.ec = v; }, { live: true }));
    A.appendChild(el('<p class="qr-hint qr-f-wide">Stronger repair survives scratches, dirt and a logo, but adds squares. Light or Standard prints smallest.</p>'));
    A.appendChild(rngCtl('Rounded tile', 0, 25, 1, function () { return Math.round((st.radius || 0) * 100); }, function (v) { st.radius = v / 100; }, function (v) { return v + '%'; }, 'qr-radius'));

    /* ---- content ---- */
    Q.TYPES.forEach(function (t) { var b = el('<button type="button" class="chip qr-type" data-t="' + t.id + '" data-le-help="qr-type-' + t.id + '">' + ico(TYPE_ICON[t.id] || TYPE_ICON.text) + '<span>' + esc(t.name) + '</span></button>'); b.onclick = function () { type = t.id; values[type] = values[type] || clone(t.sample || {}); touched = {}; drawFields(); changed(); }; tabs.appendChild(b); });
    function drawFields() {
      var t = Q.TYPES.filter(function (x) { return x.id === type; })[0], v = values[type] = values[type] || {};
      [].forEach.call(tabs.children, function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-t') === type ? 'true' : 'false'); });
      fields.innerHTML = '';
      t.fields.forEach(function (fd) {
        var id = P + fd.k, c;
        if (fd.type === 'check') { c = el('<label class="check" data-le-help="qr-field-' + type + '"><input type="checkbox" role="switch" id="' + id + '"> <span>' + esc(fd.label) + '</span></label>'); c.firstChild.checked = !!v[fd.k]; c.firstChild.onchange = function () { v[fd.k] = c.firstChild.checked; changed(); }; fields.appendChild(c); return; }
        if (fd.type === 'select') c = el('<select class="select" id="' + id + '">' + fd.opts.map(function (o) { return '<option value="' + esc(o[0]) + '">' + esc(o[1]) + '</option>'; }).join('') + '</select>');
        else if (fd.type === 'textarea') c = el('<textarea class="textarea" rows="3" id="' + id + '" spellcheck="false"></textarea>');
        else c = el('<input class="input" id="' + id + '" type="' + (fd.type === 'number' ? 'text' : fd.type) + '"' + (fd.type === 'number' ? ' inputmode="decimal"' : '') + ' autocomplete="off" autocapitalize="off" spellcheck="false">');
        if (fd.max) c.maxLength = fd.max;
        if (fd.ph) c.placeholder = fd.ph;
        c.value = v[fd.k] == null ? (fd.type === 'select' ? fd.opts[0][0] : '') : v[fd.k];
        if (fd.type === 'select' && v[fd.k] == null) v[fd.k] = fd.opts[0][0];
        c.setAttribute('aria-describedby', id + '-err');
        c.oninput = c.onchange = function () { v[fd.k] = c.value; touched[fd.k] = 1; changed(true); };
        c.addEventListener('blur', function () { touched[fd.k] = 1; showFieldErrors(); });
        fields.appendChild(wrap(fd.label + (fd.req ? '' : ' (optional)'), c, '', 'qr-field-' + type));
        fields.appendChild(el('<small class="qr-err" id="' + id + '-err" data-err="' + fd.k + '" role="alert" hidden></small>'));
        if (fd.hint) fields.appendChild(el('<p class="qr-hint">' + esc(fd.hint) + '</p>'));
      });
    }
    function showFieldErrors() {
      [].forEach.call(fields.querySelectorAll('[data-err]'), function (s) {
        var k = s.getAttribute('data-err'), msg = touched[k] || values[type][k] ? fieldErr[k] : '', inp = doc.getElementById(P + k);
        s.hidden = !msg; s.textContent = msg || '';
        if (inp) { if (msg) inp.setAttribute('aria-invalid', 'true'); else inp.removeAttribute('aria-invalid'); }
      });
    }

    /* ---- looks ---- */
    var thumbKey = '';
    function drawPresets() {
      var text = thumbText();
      var key = text + '|' + (brand ? JSON.stringify(brand.colors) : '');
      if (key === thumbKey && presetBox.children.length) return;
      thumbKey = key;
      presetBox.innerHTML = '';
      Q.presets(brand).forEach(function (p) {
        var b = el('<button type="button" class="qr-preset" data-preset="' + p.id + '" data-le-help="qr-look" title="' + esc(p.name) + '"><img alt="" width="72" height="72"><span>' + esc(p.name) + '</span></button>'), look = clone(p.style);
        delete look.frame;
        try { b.firstChild.src = svgUri(Q.svg(Q.withStyle(text, look))); } catch (e) { /* too long for a thumbnail */ }
        b.onclick = function () {
          var keep = { text: st.text, ec: st.ec, image: st.image, picture: st.picture, quiet: st.quiet };
          st = Q.clean(Object.assign({}, p.style, keep));
          if (st.frame) sticker = null;
          lookId = p.id;
          keepPlain = false;
          changed();
        };
        presetBox.appendChild(b);
      });
      syncPresets();
    }
    function syncPresets() { [].forEach.call(presetBox.children, function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-preset') === lookId ? 'true' : 'false'); }); }
    syncs.push(syncPresets);
    var thumbsLater = debounce(drawPresets, 450);
    var galsLater = debounce(function () { gals.forEach(function (g) { var d = g.box.closest('details'); if (!d || d.open) g.render(); }); }, 160);
    root.addEventListener('toggle', function (e) { if (e.target.open) galsLater(); }, true);
    function summaries() {
      var e = eyeNow();
      sum('style', SHAPE_NAMES[st.shape || 'square'] + ' · ' + EYE_NAMES[e.outer]);
      sum('color', grad() ? 'Gradient' : (PALETTES.filter(function (p) { return p[0] === String(st.fg).toLowerCase() && p[1] === String(st.bg).toLowerCase(); })[0] || [0, 0, 'Custom'])[2]);
      sum('picture', st.image ? 'Logo' + (st.picture ? ' + photo' : '') : st.picture ? 'Photo behind' : 'None');
      sum('frame', sticker && Q.stickers ? (Q.stickers.DESIGNS.filter(function (d) { return d.id === sticker.design; })[0] || {}).name || 'Sticker' : FRAME_NAMES[frame().style]);
      sum('advanced', 'Margin ' + (st.quiet == null ? 4 : st.quiet) + ' · ' + EC_NAMES[st.image ? 'H' : st.ec][0]);
    }

    /* ---- draw, check, report ---- */
    function current() {
      if (keepPlain && typeof st.fg === 'string' && !st.shape && !st.eye && st.quiet == null && st.radius == null && !st.image && !st.picture && !st.frame) return { text: st.text, fg: st.fg, bg: st.bg, ec: st.ec };
      return Q.clean(st);
    }
    function stickerNow() { return sticker && Q.stickers ? Q.stickers.clean(sticker) : null; }
    var run = 0;
    function draw() {
      var spec = current(), mine = ++run, sk = stickerNow(), art;
      if (error && !spec.text) { paintStatus(); return; }
      try { art = OUT.art(spec, sk); } catch (e) { return; }
      var px = page ? 720 : 480;
      Q.canvas(spec, px, { markup: art.markup, aspect: art.aspect }).then(function (c) {
        if (mine !== run) return;
        cv.width = c.width; cv.height = c.height;
        cv.getContext('2d').drawImage(c, 0, 0);
        root.setAttribute('data-shape', art.aspect > 1.15 ? 'wide' : art.aspect < 0.87 ? 'tall' : 'square');
      }).catch(function () { /* the status line says why */ });
    }
    var checkLater = debounce(function () {
      var mine = run, spec = current(), sk = stickerNow();
      pending = (sk ? Q.stickers.check(sk, spec) : Q.check(spec)).then(function (r) { if (mine === run) { report = r; pending = null; paintStatus(); if (opts.onChange) opts.onChange(spec, r); } return r; });
    }, 220);
    function contrastWords(r) {
      if (r.contrast == null || r.contrast >= 4) return '';
      return 'Contrast ' + r.contrast.toFixed(1) + ':1. Cameras need the dots clearly darker than the background, about 4:1 or more: darken the dots, lighten the background, or tap the fix.';
    }
    function paintBadge(state, title, detail) {
      badge.setAttribute('data-state', state);
      badge.querySelector('b').textContent = title;
      badge.querySelector('span').textContent = detail || '';
    }
    function paintStatus() {
      var r = report, notes = r ? r.notes : [], top = notes.filter(function (n) { return n.level === 'fail'; })[0] || notes.filter(function (n) { return n.level === 'warn'; })[0];
      status.innerHTML = '';
      if (error) { status.setAttribute('data-state', 'fail'); status.textContent = error; paintBadge('fail', 'Not ready', 'Check the fields above'); return; }
      if (!r) { status.setAttribute('data-state', 'wait'); status.textContent = 'Checking…'; paintBadge('wait', 'Checking', ''); return; }
      status.setAttribute('data-state', top ? top.level : 'ok');
      var line = top ? top.text : r.decoded ? 'Scans. A test scan read it back at two sizes' + (r.sticker ? ', sticker and all.' : '.') : 'Looks fine. Try it with your phone before you print it.';
      status.appendChild(el('<span>' + esc(line) + '</span>'));
      if (top && top.fix) { var b = el('<button type="button" class="btn btn-sm" data-fix data-le-help="qr-fix">' + esc(top.fix.label) + '</button>'); b.onclick = function () { st = Q.clean(Q.applyFix(st, top.fix.patch)); keepPlain = false; changed(); }; status.appendChild(b); }
      var cw = top && top.code === 'contrast' ? contrastWords(r) : '';
      if (cw) status.appendChild(el('<small>' + esc(cw) + '</small>'));
      notes.filter(function (n) { return n !== top && (n.level === 'info' || n.level === 'warn'); }).slice(0, 2).forEach(function (n) { status.appendChild(el('<small>' + esc(n.text) + '</small>')); });
      var detail = (r.contrast != null ? 'Contrast ' + r.contrast.toFixed(1) + ':1' : '') + (r.version ? ' · ' + (r.version * 4 + 17) + ' squares across' : '');
      if (!r.ok) paintBadge('fail', 'Will not scan', detail);
      else if (top) paintBadge('warn', 'Scans, with a caution', detail);
      else paintBadge('ok', r.decoded ? 'Scans' : 'Looks fine', detail + (r.decoded ? ' · test-scanned' : ''));
      if (!top || top.level !== 'fail') anyway.hidden = true;
    }
    function changed(typing) {
      var e = Q.encode(type, values[type] || {});
      error = e.error || null;
      fieldErr = e.fields || {};
      st.text = e.error ? '' : e.text || '';
      lenNote.textContent = e.text ? e.text.length + ' of ' + Q.LIMITS.text + ' characters' + (e.error ? '. ' + e.error : '') : e.error && /characters/.test(e.error) ? e.error : '';
      showFieldErrors();
      if (error) root.setAttribute('data-error', ''); else root.removeAttribute('data-error');
      if (!typing) { st = Q.clean(st); if (!st.text) st.text = ''; syncs.forEach(function (f) { try { f(); } catch (x) { /* a control in a hidden group has nothing to show yet */ } }); }
      summaries();
      report = null;
      run++;
      status.setAttribute('data-state', error ? 'fail' : 'wait');
      status.textContent = error || 'Checking…';
      if (error) paintBadge('fail', 'Not ready', 'Check the fields above'); else paintBadge('wait', 'Checking', '');
      if (!error) { draw(); checkLater(); }
      thumbsLater();
      galsLater();
    }
    function settle() { return pending ? pending : report ? Promise.resolve(report) : new Promise(function (ok) { setTimeout(function () { ok(settle()); }, 60); }); }
    /* guard(fn): run fn(spec, report, sticker) only for a code that passed, or after an explicit "Download anyway". */
    function guard(fn) {
      if (error) { say(error); return Promise.resolve(false); }
      return settle().then(function (r) {
        if (r.ok) return fn(current(), r, stickerNow());
        anyway.hidden = false;
        anyway.querySelector('[data-anyway]').onclick = function () { anyway.hidden = true; fn(current(), r, stickerNow()); };
        anyway.querySelector('[data-cancel]').onclick = function () { anyway.hidden = true; };
        anyway.querySelector('[data-anyway]').focus();
        return false;
      });
    }
    drawFields();
    Q.ready().then(function () { changed(); drawPresets(); return stickersReady().then(function () { if (sticker) sticker = Q.stickers.clean(sticker); changed(); }, function () { /* stickers are optional */ }); })
      .catch(function () { error = 'The QR maker is not available offline yet. Connect once and it will be.'; paintStatus(); });
    var api = {
      el: root, actions: root.querySelector('.qr-actions'), spec: current, report: function () { return report; }, settle: settle, guard: guard, type: function () { return type; },
      sticker: stickerNow, art: function () { return OUT.art(current(), stickerNow()); },
      setSticker: function (sk) { sticker = sk ? (Q.stickers ? Q.stickers.clean(sk) : sk) : null; if (sticker) delete st.frame; changed(); },
      open: function (sec) { var d = root.querySelector('[data-sec="' + sec + '"]'); if (d) { d.open = true; galsLater(); } },
      style: function () { return Q.styleOf(st); }, set: function (spec) { st = Q.clean(spec); keepPlain = Q.isPlain(spec); var g = guess(st.text); type = g[0]; values[type] = g[1]; drawFields(); changed(); },
      setBrand: function (b) { brand = b; thumbKey = ''; drawPresets(); gals.forEach(function (g) { g.last = ''; }); changed(); }
    };
    return api;
  };

  /* ---------- Make many: one code per row of a list ---------- */
  /* plan(table, map, style) → [{ row, text, label, name, error }]. map: { type, fields: { key: column index }, label, file }.
     Cells are text: nothing in them is run, formulas arrive as their cached values (LE.variables), long cells are refused. */
  UI.plan = function (table, map, style, fixes) {
    var used = {}, fieldsOf = Q.TYPES.filter(function (t) { return t.id === map.type; })[0].fields;
    return table.rows.map(function (cells, i) {
      var v = {}, fx = (fixes && fixes[i]) || {};
      fieldsOf.forEach(function (fd) { var c = map.fields[fd.k]; v[fd.k] = fx[fd.k] != null ? fx[fd.k] : c == null || c < 0 ? '' : cells[c] || ''; });
      var e = Q.encode(map.type, v), it = { row: i + 1, values: v, text: e.text, error: e.error, label: map.label >= 0 ? String(cells[map.label] || '').slice(0, 60) : '' };
      if (!it.error) { var r = Q.inspect(Q.withStyle(e.text, style)), bad = r.notes.filter(function (n) { return n.level === 'fail'; })[0]; if (bad) it.error = bad.text; }
      var base = (map.file >= 0 && Q.slug(cells[map.file], 60)) || Q.fileName(e.text || 'row-' + (i + 1));
      var name = base, k = 1;
      while (used[name]) name = base + '-' + (++k);
      used[name] = 1;
      it.name = name;
      return it;
    });
  };
  /* make(items, style, { format: 'png' | 'svg' | 'pdf', px, paper, cols, verify, ctl, onProgress }) → Promise<{ blob, name, made, failed[] }> */
  UI.make = function (items, style, o) {
    o = o || {};
    var ctl = o.ctl || {}, failed = [], made = 0, good = [];
    function specOf(it) { return Q.withStyle(it.text, style); }
    function verify(it) {
      if (o.verify === false) return Promise.resolve(true);
      return Q.check(specOf(it), { quick: true }).then(function (r) { if (!r.ok) failed.push([it.row, it.name, (r.notes.filter(function (n) { return n.level === 'fail'; })[0] || {}).text || 'The test scan could not read it.']); return r.ok; });
    }
    return vars().then(function (V) {
      var zip = o.format === 'pdf' ? null : new V.ZipWriter(), i = 0;
      function next() {
        if (ctl.cancelled) { if (zip) zip.abort(); throw cancelled(); }
        if (i >= items.length) return null;
        var it = items[i++];
        return wait(ctl).then(function () { return verify(it); }).then(function (ok) {
          if (!ok) return null;
          if (!zip) { good.push({ spec: specOf(it), caption: it.label }); return null; }
          var cap = it.label ? { caption: it.label } : undefined;
          return (o.format === 'svg' ? Promise.resolve(OUT.svg(specOf(it), cap)) : OUT.png(specOf(it), o.px || 1024, cap)).then(function (b) { made++; return zip.add(it.name + '.' + (o.format === 'svg' ? 'svg' : 'png'), b); });
        }).then(function () { if (o.onProgress) o.onProgress(i, items.length, zip ? 'Making' : 'Checking'); return next(); });
      }
      return Promise.resolve(next()).then(function () {
        var rep = failed.length ? new Blob([V.csvReport([['Row', 'File', 'Problem']].concat(failed))], { type: 'text/csv' }) : null;
        if (zip) return (rep ? zip.add('left-out.csv', rep) : Promise.resolve()).then(function () { return { blob: zip.finish(), name: 'qr-codes.zip', made: made, failed: failed }; });
        if (!good.length) throw new Error('No row passed the test scan, so there is nothing to print.');
        return OUT.pdf(good, { paper: o.paper, cols: o.cols || 3, ctl: ctl, title: 'QR codes', onProgress: function (a, b) { if (o.onProgress) o.onProgress(a, b, 'Laying out'); } }).then(function (blob) { return { blob: blob, name: 'qr-codes.pdf', made: good.length, failed: failed }; });
      });
    });
  };
  function automap(columns, type, prev) {
    var t = Q.TYPES.filter(function (x) { return x.id === type; })[0], low = columns.map(function (c) { return c.toLowerCase(); }), m = {};
    var SYN = { url: ['url', 'link', 'web', 'site'], text: ['text', 'content', 'code', 'value'], ssid: ['ssid', 'network', 'wifi', 'wi-fi'], password: ['pass', 'key'], first: ['first', 'given', 'name'], last: ['last', 'surname', 'family'], org: ['company', 'org'], title: ['title', 'job', 'role'], phone: ['phone', 'mobile', 'tel', 'number'], email: ['email', 'mail'], to: ['email', 'mail', 'to'], upiId: ['upi', 'vpa', 'id'], payee: ['payee', 'name', 'shop'], amount: ['amount', 'price', 'total'], note: ['note', 'memo'], lat: ['lat'], lng: ['lng', 'lon'], link: ['link', 'url', 'chat'], start: ['start', 'date', 'when'], end: ['end'], location: ['where', 'venue', 'location', 'place'], message: ['message', 'text', 'body'], subject: ['subject'], security: ['security', 'type'], label: ['label', 'place'], address: ['address'] };
    t.fields.forEach(function (fd) {
      var words = [fd.k.toLowerCase()].concat(SYN[fd.k] || []), hit = -1;
      words.some(function (w) { hit = low.findIndex(function (c, i) { return c.indexOf(w) >= 0 && Object.keys(m).every(function (k) { return m[k] !== i; }); }); return hit >= 0; });
      m[fd.k] = hit;
    });
    if (t.fields.length === 1 && m[t.fields[0].k] < 0) m[t.fields[0].k] = prev >= 0 && prev < columns.length ? prev : 0;
    return m;
  }
  /* bulk(host, { style(), type() }) builds the "Make many" form. */
  UI.bulk = function (host, opts) {
    var id = 'qrb' + (++seq) + '-', table = null, map = null, items = [], fixes = {}, ctl = null, file = null;
    var root = el('<div class="qr-bulk">' +
      '<p class="qr-hint">One code per row, each in the look you have set above. Paste rows copied from a spreadsheet, or open a CSV, TSV or Excel file. The first row holds the column names. Cells are read as plain text and nothing is uploaded.</p>' +
      '<label class="qr-f qr-f-wide"><span>Paste your rows</span><textarea class="textarea" rows="4" spellcheck="false" id="' + id + 'paste" placeholder="name&#9;link&#10;Table 1&#9;https://example.com/t/1"></textarea></label>' +
      '<div class="qr-row"><label class="btn btn-sm qr-file"><input type="file" hidden accept=".csv,.tsv,.txt,.xlsx,.xlsm,.xls,.ods,text/csv"><span>Open a list file</span></label>' +
      '<label class="qr-f" data-sheets hidden><span>Sheet</span><select class="select" id="' + id + 'sheet"></select></label></div>' +
      '<div class="qr-bulk-map qr-grid" hidden></div><div class="qr-bulk-sum" role="status" aria-live="polite"></div><ul class="qr-bulk-bad"></ul>' +
      '<div class="qr-bulk-out qr-grid" hidden></div>' +
      '<div class="qr-bulk-run" hidden><progress max="1" value="0"></progress><span data-msg></span><button type="button" class="btn btn-sm" data-pause>Pause</button><button type="button" class="btn btn-sm" data-stop>Cancel</button></div></div>');
    host.appendChild(root);
    var paste = root.querySelector('textarea'), fileIn = root.querySelector('input[type=file]'), sheetBox = root.querySelector('[data-sheets]'), sheetSel = sheetBox.querySelector('select');
    var mapBox = root.querySelector('.qr-bulk-map'), sum = root.querySelector('.qr-bulk-sum'), badList = root.querySelector('.qr-bulk-bad'), outBox = root.querySelector('.qr-bulk-out'), runBox = root.querySelector('.qr-bulk-run');
    var out = { format: 'png', px: 1024, paper: 'a4', cols: 3 };
    function fail(e) { sum.textContent = e && e.message ? e.message : String(e); sum.setAttribute('data-state', 'fail'); }
    function useTable(t) {
      table = t; fixes = {};
      var type = map ? map.type : (opts.type && opts.type()) || 'link';
      map = { type: type, fields: automap(t.columns, type), label: -1, file: -1 };
      sheetBox.hidden = !(t.sheets && t.sheets.length > 1);
      if (!sheetBox.hidden) { sheetSel.innerHTML = t.sheets.map(function (s) { return '<option>' + esc(s) + '</option>'; }).join(''); sheetSel.value = t.sheet; }
      drawMap(); replan();
    }
    function colSelect(label, get, set, none) {
      var s = el('<select class="select"></select>');
      s.innerHTML = (none ? '<option value="-1">' + esc(none) + '</option>' : '') + table.columns.map(function (c, i) { return '<option value="' + i + '">' + esc(c) + '</option>'; }).join('');
      s.value = String(get());
      s.onchange = function () { set(Number(s.value)); replan(); };
      var w = el('<label class="qr-f"><span>' + esc(label) + '</span></label>'); w.appendChild(s); return w;
    }
    function drawMap() {
      mapBox.hidden = false; mapBox.innerHTML = '';
      var ts = el('<select class="select" id="' + id + 'type">' + Q.TYPES.map(function (t) { return '<option value="' + t.id + '">' + esc(t.name) + '</option>'; }).join('') + '</select>');
      ts.value = map.type;
      ts.onchange = function () { var keys = Object.keys(map.fields), prev = keys.length === 1 ? map.fields[keys[0]] : -1; map.type = ts.value; map.fields = automap(table.columns, map.type, prev); fixes = {}; drawMap(); replan(); };
      var w = el('<label class="qr-f"><span>Each row is a</span></label>'); w.appendChild(ts); mapBox.appendChild(w);
      Q.TYPES.filter(function (t) { return t.id === map.type; })[0].fields.forEach(function (fd) {
        mapBox.appendChild(colSelect(fd.label + ' column', function () { return map.fields[fd.k]; }, function (v) { map.fields[fd.k] = v; }, fd.req ? null : 'Not used'));
      });
      mapBox.appendChild(colSelect('Words under each code', function () { return map.label; }, function (v) { map.label = v; }, 'None'));
      mapBox.appendChild(colSelect('File names from', function () { return map.file; }, function (v) { map.file = v; }, 'The content'));
    }
    function ready() { return items.filter(function (it) { return !it.error; }); }
    function replan() {
      items = UI.plan(table, map, opts.style(), fixes);
      var bad = items.filter(function (it) { return it.error; }), ok = ready();
      sum.setAttribute('data-state', ok.length ? 'ok' : 'fail');
      sum.textContent = ok.length + (ok.length === 1 ? ' row is' : ' rows are') + ' ready' + (bad.length ? ', ' + bad.length + ' left out (fix them below, or carry on without them)' : '') + '.' + (table.warnings.length ? ' ' + table.warnings.join(' ') : '');
      badList.innerHTML = '';
      bad.slice(0, 40).forEach(function (it) {
        var li = el('<li data-row="' + it.row + '"><span><b>Row ' + it.row + '</b> ' + esc(it.error) + '</span><button type="button" class="btn btn-sm" data-fix>Fix here</button></li>');
        li.querySelector('[data-fix]').onclick = function () {
          var form = el('<div class="qr-grid"></div>');
          Q.TYPES.filter(function (t) { return t.id === map.type; })[0].fields.filter(function (fd) { return fd.type !== 'check' && fd.type !== 'select'; }).forEach(function (fd) {
            var inp = el('<input class="input" type="text" maxlength="' + (fd.max || 1200) + '">');
            inp.value = String(it.values[fd.k] || '').slice(0, 1200);
            inp.onchange = function () { fixes[it.row - 1] = fixes[it.row - 1] || {}; fixes[it.row - 1][fd.k] = inp.value; replan(); };
            var w = el('<label class="qr-f"><span>' + esc(fd.label) + '</span></label>'); w.appendChild(inp); form.appendChild(w);
          });
          li.appendChild(form); this.remove();
          form.querySelector('input').focus();
        };
        badList.appendChild(li);
      });
      if (bad.length > 40) badList.appendChild(el('<li>…and ' + (bad.length - 40) + ' more.</li>'));
      drawOut();
    }
    function drawOut() {
      outBox.hidden = !ready().length; outBox.innerHTML = '';
      if (outBox.hidden) return;
      var fmt = el('<div class="qr-f qr-f-wide"><span>Make</span><span class="seg qr-seg" role="group" aria-label="Output"></span></div>');
      [['png', 'PNG files (zip)'], ['svg', 'SVG files (zip)'], ['pdf', 'PDF sheet to print']].forEach(function (f) { var b = el('<button type="button" data-v="' + f[0] + '" aria-pressed="' + (out.format === f[0]) + '">' + f[1] + '</button>'); b.onclick = function () { out.format = f[0]; drawOut(); }; fmt.lastChild.appendChild(b); });
      outBox.appendChild(fmt);
      function pick(label, list, key) { var s = el('<select class="select">' + list.map(function (o) { return '<option value="' + o[0] + '">' + o[1] + '</option>'; }).join('') + '</select>'); s.value = String(out[key]); s.onchange = function () { out[key] = isNaN(Number(s.value)) ? s.value : Number(s.value); }; var w = el('<label class="qr-f"><span>' + label + '</span></label>'); w.appendChild(s); outBox.appendChild(w); }
      if (out.format === 'png') pick('Size', [[512, '512 px'], [1024, '1024 px'], [2048, '2048 px']], 'px');
      if (out.format === 'pdf') { pick('Paper', [['a4', 'A4'], ['letter', 'Letter']], 'paper'); pick('Across the page', [[2, '2'], [3, '3'], [4, '4'], [5, '5'], [6, '6']], 'cols'); }
      var go = el('<button type="button" class="btn btn-primary qr-f-wide" data-go>Make ' + ready().length + (ready().length === 1 ? ' code' : ' codes') + '</button>');
      go.onclick = start;
      outBox.appendChild(go);
    }
    function start() {
      var list = ready(), bar = runBox.querySelector('progress'), msg = runBox.querySelector('[data-msg]'), pause = runBox.querySelector('[data-pause]');
      ctl = { paused: false, cancelled: false };
      runBox.hidden = false; outBox.hidden = true;
      pause.textContent = 'Pause';
      pause.onclick = function () { ctl.paused = !ctl.paused; pause.textContent = ctl.paused ? 'Resume' : 'Pause'; };
      runBox.querySelector('[data-stop]').onclick = function () { ctl.cancelled = true; };
      UI.make(list, opts.style(), Object.assign({}, out, { ctl: ctl, onProgress: function (a, b, word) { bar.max = b; bar.value = a; msg.textContent = word + ' ' + a + ' of ' + b; } })).then(function (res) {
        save(res.blob, res.name);
        sum.setAttribute('data-state', res.failed.length ? 'warn' : 'ok');
        sum.textContent = res.made + (res.made === 1 ? ' code' : ' codes') + ' made.' + (res.failed.length ? ' ' + res.failed.length + ' did not pass the test scan and were left out (rows ' + res.failed.slice(0, 12).map(function (f) { return f[0]; }).join(', ') + (res.failed.length > 12 ? '…' : '') + ').' : '');
      }, function (e) { if (e.code === 'cancelled') { sum.textContent = 'Cancelled. Nothing was saved.'; sum.setAttribute('data-state', 'warn'); } else fail(e); }).then(function () { runBox.hidden = true; ctl = null; drawOut(); });
    }
    var parsePaste = debounce(function () {
      if (!paste.value.trim()) return;
      file = null;
      vars().then(function (V) { useTable(V.parseCSV(paste.value)); }).catch(fail);
    }, 350);
    paste.addEventListener('input', parsePaste);
    function openFile(sheet) { return vars().then(function (V) { return V.parseFile(file, sheet ? { sheet: sheet } : {}); }).then(useTable).catch(fail); }
    fileIn.onchange = function () { file = fileIn.files && fileIn.files[0]; fileIn.value = ''; if (file) { paste.value = ''; map = null; openFile(); } };
    sheetSel.onchange = function () { if (file) openFile(sheetSel.value); };
    return { el: root, restyle: function () { if (table) replan(); }, state: function () { return { items: items, map: map, table: table }; }, cap: function () { return vars().then(function (V) { return V.rowCap(); }); } };
  };
})(window);
