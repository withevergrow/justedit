/* JustEdit upload-size and photo tools: the pages written by scripts/build-seo-tools.js
   (compress-image-to-<n>kb, <a>-to-<b> converters, resize-signature, passport-size-photo-maker).
   Load after app.js and le-tool-ui.js. Exposes window.LESize. ES2018, no dependencies.

   LESize.encodeUnder(src, o) -> Promise<{ blob, q, w, h, under, scaled }>
       Saves src (an <img>, ImageBitmap or canvas) as JPEG (o.type) at most o.bytes bytes: the highest quality that fits
       (binary search, 8 steps), and when even quality o.minQ does not fit and the size is free, a smaller picture.
       o: { bytes, w, h (exact output size, cover-cropped unless o.crop), crop {x,y,w,h} in source pixels, maxEdge,
            type ('image/jpeg'), bg ('#FFFFFF'), minQ (0.5), draw(ctx, w, h) (custom painter) }
   LESize.kb(bytes) -> "19.6 KB" in decimal kilobytes (1 KB = 1,000 bytes), the way the size targets are counted.
   LESize.mount(kind, el, cfg) -> mounts one tool: 'target' | 'convert' | 'signature' | 'passport'. */
(function (global) {
  'use strict';
  var S = global.LESize = global.LESize || {};
  var doc = document;
  var $ = function (s, r) { return (r || doc).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || doc).querySelectorAll(s)); };
  var IT = global.IT || {};
  var T = global.LETool || {};

  /* ---------- Numbers ---------- */
  S.kb = function (b) {
    if (b == null || isNaN(b)) return '';
    if (b < 1000) return Math.round(b) + ' B';
    if (b < 1e6) { var k = b / 1000; return (k < 100 ? Math.round(k * 10) / 10 : Math.round(k)) + ' KB'; }
    return Math.round(b / 1e5) / 10 + ' MB';
  };
  S.mmToPx = function (mm, dpi) { return Math.round(mm / 25.4 * (dpi || 300)); };

  /* ---------- Canvas helpers ---------- */
  function dims(src) { return { w: src.naturalWidth || src.videoWidth || src.width || 1, h: src.naturalHeight || src.videoHeight || src.height || 1 }; }
  function canvas(w, h) { var c = doc.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; }
  /* an OffscreenCanvas where there is one: its convertToBlob is not deferred to idle time like toBlob, which matters for
     the dozen quick saves a size search makes */
  function work(w, h) {
    if (typeof OffscreenCanvas === 'function') { try { var o = new OffscreenCanvas(Math.max(1, Math.round(w)), Math.max(1, Math.round(h))); if (o.getContext('2d') && o.convertToBlob) return o; } catch (e) {} }
    return canvas(w, h);
  }
  function toBlob(c, type, q) {
    if (c.convertToBlob) return c.convertToBlob(q == null ? { type: type } : { type: type, quality: q }).catch(function () { return null; });
    return new Promise(function (res) {
      if (c.toBlob) c.toBlob(function (b) { res(b); }, type, q);
      else res(null);
    });
  }
  /* the part of the source that fills a w × h box: o.crop, else a centred cover crop */
  function coverRect(sw, sh, w, h) {
    var r = w / h, cw = sw, ch = sw / r;
    if (ch > sh) { ch = sh; cw = sh * r; }
    return { x: (sw - cw) / 2, y: (sh - ch) / 2, w: cw, h: ch };
  }
  function paint(src, w, h, o) {
    var c = o.dom ? canvas(w, h) : work(w, h), ctx = c.getContext('2d');
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
    ctx.fillStyle = o.bg || '#FFFFFF'; ctx.fillRect(0, 0, c.width, c.height);
    if (o.draw) { o.draw(ctx, c.width, c.height); return c; }
    var d = dims(src), r = o.crop || (o.fixed ? coverRect(d.w, d.h, w, h) : { x: 0, y: 0, w: d.w, h: d.h });
    /* big reductions in two halving steps keep thin lines (signatures, text) from breaking up */
    var from = src, fx = r.x, fy = r.y, fw = r.w, fh = r.h;
    while (fw > c.width * 2.5 && fh > c.height * 2.5) {
      var mid = work(fw / 2, fh / 2), m = mid.getContext('2d');
      m.imageSmoothingQuality = 'high'; m.drawImage(from, fx, fy, fw, fh, 0, 0, mid.width, mid.height);
      from = mid; fx = 0; fy = 0; fw = mid.width; fh = mid.height;
    }
    ctx.drawImage(from, fx, fy, fw, fh, 0, 0, c.width, c.height);
    return c;
  }
  S.paint = paint;
  /* Draws the part r {x,y,w,h} of src into ctx at dx, dy, dw × dh, shrinking in steps. A GPU canvas (most phones and
     desktops) reads four source pixels for each one it writes, whatever imageSmoothingQuality says, so one big shrink turns
     thin pen strokes into dashes. The uneven part of the shrink comes first, on a grid 2, 4, 8... times finer than ctx's own
     pixels; every step after it is an exact half, which averages each 2 × 2 block: even strokes, no gaps, no blur. */
  function drawShrunk(ctx, src, r, dx, dy, dw, dh) {
    var ratio = Math.max(r.w / dw, r.h / dh), z = 1;
    while (z * 2 < ratio) z *= 2;
    if (z === 1) { ctx.drawImage(src, r.x, r.y, r.w, r.h, dx, dy, dw, dh); return; }
    var x = Math.floor(dx), y = Math.floor(dy), w = Math.ceil(dx + dw) - x, h = Math.ceil(dy + dh) - y;
    var from = work(w * z, h * z), c = from.getContext('2d');
    c.imageSmoothingQuality = 'high';
    c.drawImage(src, r.x, r.y, r.w, r.h, (dx - x) * z, (dy - y) * z, dw * z, dh * z);
    for (z /= 2; z > 1; z /= 2) {
      var half = work(w * z, h * z), m = half.getContext('2d');
      m.imageSmoothingQuality = 'high'; m.drawImage(from, 0, 0, w * z, h * z);
      from = half;
    }
    ctx.drawImage(from, x, y, w, h);
  }

  S.encodeUnder = async function (src, o) {
    o = Object.assign({ type: 'image/jpeg', bg: '#FFFFFF', minQ: 0.5 }, o || {});
    var target = Math.max(1000, o.bytes || 100000);
    var d = o.crop ? { w: o.crop.w, h: o.crop.h } : dims(src);
    var fixed = !!(o.w && o.h);
    var w = fixed ? o.w : d.w, h = fixed ? o.h : d.h;
    var edge = o.maxEdge || 2400;
    if (!fixed && Math.max(w, h) > edge) { var f0 = edge / Math.max(w, h); w = Math.round(w * f0); h = Math.round(h * f0); }
    var oo = Object.assign({}, o, { fixed: fixed });
    var last = null;
    for (var round = 0; round < 14; round++) {
      var c = paint(src, w, h, oo);
      var best = null, lo = 0.05, hi = 0.95, low = null;
      /* one probe at 70%: far too big means fewer pixels first (one save per step, not a whole search) */
      var probe = await toBlob(c, o.type, 0.7);
      if (!probe) throw new Error('encode');
      if (!fixed && probe.size > target * 2.4 && Math.max(w, h) > 64) {
        var fp = Math.max(0.3, Math.min(0.92, Math.sqrt(target * 1.25 / probe.size)));
        w = Math.max(16, Math.round(w * fp)); h = Math.max(16, Math.round(h * fp));
        continue;
      }
      if (probe.size <= target) { best = { blob: probe, q: 0.7 }; lo = 0.7; } else hi = 0.7;
      var top = best ? await toBlob(c, o.type, 0.95) : null;
      if (top && top.size <= target) best = { blob: top, q: 0.95 };
      else {
        if (top) hi = 0.95;
        for (var i = 0; i < 6; i++) {
          var mid = (lo + hi) / 2, b = await toBlob(c, o.type, mid);
          if (b.size <= target) { best = { blob: b, q: mid }; lo = mid; } else { hi = mid; low = b; }
        }
      }
      if (best && (best.q >= o.minQ - 1e-6 || fixed || Math.max(w, h) <= 64)) {
        return { blob: best.blob, q: best.q, w: c.width, h: c.height, under: true, scaled: !fixed && (c.width !== d.w || c.height !== d.h) };
      }
      if (!best) {
        var floor = await toBlob(c, o.type, 0.05);
        last = { blob: floor, q: 0.05, w: c.width, h: c.height };
        if (fixed || Math.max(w, h) <= 32) return Object.assign(last, { under: floor.size <= target, scaled: false });
        var f = Math.max(0.35, Math.min(0.9, Math.sqrt(target / floor.size) * 0.9));
        w = Math.max(16, Math.round(w * f)); h = Math.max(16, Math.round(h * f));
      } else {
        /* fits only below minQ: a slightly smaller picture usually looks better than a blocky one */
        last = { blob: best.blob, q: best.q, w: c.width, h: c.height };
        w = Math.max(16, Math.round(w * 0.85)); h = Math.max(16, Math.round(h * 0.85));
      }
    }
    return Object.assign(last, { under: last.blob.size <= target, scaled: true });
  };

  /* ---------- Shared bits for the apps ---------- */
  var ICON_DL = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 4v11M7 10l5 5 5-5M5 20h14"/></svg>';
  var ICON_X = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>';
  var EXT = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
  function isImage(f) { return /^image\//.test(f.type) || /\.(jpe?g|png|webp|gif|bmp|avif|heic|heif)$/i.test(f.name); }
  function why(f, e) {
    if (/\.(heic|heif)$/i.test(f.name) || /hei[cf]/i.test(f.type)) return e && e.code === 'declined' ? 'This browser needs a small HEIC reader (1.4 MB) to open iPhone photos. Add the photo again and choose Download, or open this page in Safari.' : 'This HEIC photo could not be opened. It may be damaged, or not fully downloaded from iCloud.';
    if (/\.avif$/i.test(f.name) || /avif/i.test(f.type)) return 'This browser cannot open AVIF pictures. Try a current Chrome, Edge, Firefox or Safari.';
    return 'This file could not be opened. It may be damaged or in a format this browser cannot read.';
  }
  /* IT.loadPixels hands an iPhone photo over as pixels, so it is only ever compressed once. */
  function load(file) { var f = IT.loadPixels || IT.loadImage; return f ? f(file) : new Promise(function (res, rej) { var i = new Image(); i.onload = function () { res(i); }; i.onerror = rej; i.src = URL.createObjectURL(file); }); }
  function base(name) { return IT.baseName ? IT.baseName(name) : String(name).replace(/\.[^.]+$/, ''); }
  function say(m) { if (IT.say) IT.say(m); }
  function dl(blob, name) { if (IT.download) IT.download(blob, name, { quiet: true }); }
  /* Hand finished pictures to the PDF Studio (each becomes a page there). Same record as LE.handoff in le-engine.js:
     IndexedDB "localeditor" / "kv" / "handoff", read once by pdf-studio/?from=convert. */
  S.toStudio = function (files) {
    files = (files || []).filter(function (f) { return f && f.blob; }).slice(0, 200);
    if (!files.length) return Promise.resolve(false);
    var kv = global.LE && global.LE.safe && global.LE.safe.kv;
    if (!kv && !global.indexedDB) { say('The pictures could not be passed to the PDF Studio. Download them and open them there.'); return Promise.resolve(false); }
    return (kv ? kv.set('handoff', { blob: files[0].blob, meta: { name: files[0].name, files: files }, at: Date.now() }) : new Promise(function (res, rej) {
      var req = indexedDB.open('localeditor', 1);
      req.onupgradeneeded = function () { if (!req.result.objectStoreNames.contains('kv')) req.result.createObjectStore('kv'); };
      req.onerror = function () { rej(req.error); };
      req.onsuccess = function () {
        try {
          var tx = req.result.transaction('kv', 'readwrite');
          tx.objectStore('kv').put({ blob: files[0].blob, meta: { name: files[0].name, files: files }, at: Date.now() }, 'handoff');
          tx.oncomplete = function () { res(true); };
          tx.onerror = function () { rej(tx.error); };
        } catch (e) { rej(e); }
      };
    })).then(function () {
      try { localStorage.setItem('le-handoff-at', String(Date.now())); } catch (e) {}
      global.location.href = (doc.documentElement.getAttribute('data-root') || '../') + 'pdf-studio/?from=convert';
      return true;
    }).catch(function () { say('The pictures could not be passed to the PDF Studio. Download them and open them there.'); return false; });
  };
  /* a quiet "Make a PDF" button beside Download, enabled while results are ready */
  function studioButton(root, ready) {
    var dlb = $('#dl-all', root);
    if (!dlb || $('#to-pdf', root)) return $('#to-pdf', root);
    var b = doc.createElement('button');
    b.type = 'button'; b.className = 'btn btn-quiet'; b.id = 'to-pdf'; b.disabled = true;
    b.textContent = 'Make a PDF';
    b.title = 'Open these pictures in the PDF Studio, one page each';
    b.addEventListener('click', function () { var r = ready(); if (r.length) { b.disabled = true; S.toStudio(r).then(function (ok) { if (!ok) b.disabled = false; }); } });
    dlb.parentNode.insertBefore(b, dlb);
    return b;
  }
  function canWebp() { try { var c = canvas(1, 1); return c.toDataURL('image/webp').indexOf('data:image/webp') === 0; } catch (e) { return false; } }
  S.canWebp = canWebp;
  function num(el, def) { var v = parseFloat(String(el.value).replace(',', '.')); return isFinite(v) && v > 0 ? v : def; }
  function chipsOf(el, cb) { return T.chips ? T.chips(el, cb) : { get: function () { return ''; }, set: function () {} }; }

  /* =====================================================================
     1. Target size: compress-image-to-<n>kb
     ===================================================================== */
  function mountTarget(root, cfg) {
    var ui = T.app(root);
    var prefs = T.prefs('size-target', { size: 'keep', w: 0, h: 0 });
    var P = prefs.get();
    var drop = $('#drop', root), app = $('#app', root), list = $('#list', root), kbIn = $('#kb', root);
    var items = [], ver = 0, running = false, timer = 0, pending = false;
    var target = cfg.kb || 100;
    kbIn.value = String(target);
    var tchips = chipsOf($('#kbs', root), function (v) { kbIn.value = v; target = +v; schedule(); });
    tchips.set(String(target), true);
    kbIn.addEventListener('input', function () { var v = num(kbIn, 0); if (v >= 5 && v <= 5000) { target = v; tchips.set(String(v), true); schedule(); } });
    var size = P.size, wIn = $('#pw', root), hIn = $('#ph', root), custom = $('#custom', root);
    if (P.w) wIn.value = P.w; if (P.h) hIn.value = P.h;
    var schips = chipsOf($('#sizes', root), function (v) { size = v; custom.hidden = v !== 'custom'; prefs.set({ size: v }); schedule(); });
    schips.set(size, true); custom.hidden = size !== 'custom';
    [wIn, hIn].forEach(function (el) { el.addEventListener('input', function () { prefs.set({ w: num(wIn, 0), h: num(hIn, 0) }); if (size === 'custom') schedule(); }); });
    var input = T.drop(drop, { accept: 'image/*', multiple: true, paste: true, onFiles: add });

    function box() {
      if (size === 'keep') return null;
      if (size === 'custom') { var w = Math.round(num(wIn, 0)), h = Math.round(num(hIn, 0)); return w >= 16 && h >= 16 && w <= 8000 && h <= 8000 ? { w: w, h: h } : null; }
      var m = /^(\d+)x(\d+)$/.exec(size); return m ? { w: +m[1], h: +m[2] } : null;
    }
    function schedule() {
      if (!items.length) return;
      pending = true; items.forEach(function (it) { it.dl.disabled = true; it.li.classList.add('is-busy'); });
      stats(); clearTimeout(timer); timer = setTimeout(function () { timer = 0; run(true); }, 260);
    }
    function add(files) {
      var imgs = files.filter(isImage);
      if (!imgs.length) { say(files.length === 1 ? 'That file is not a picture' : 'None of those files are pictures'); return; }
      if (imgs.length < files.length) say('Skipped ' + (files.length - imgs.length) + ' file(s) that are not pictures');
      imgs.forEach(function (f) { var it = card(f); items.push(it); list.appendChild(it.li); });
      drop.classList.add('is-compact'); app.hidden = false; ui.state('working').step(2); T.notice($('#note', root), null);
      run();
    }
    function card(file) {
      var it = { file: file, ver: -1 };
      var li = doc.createElement('li'); li.className = 'tl-card is-busy'; li.style.setProperty('--i', String(items.length % 12));
      it.url0 = URL.createObjectURL(file);
      li.innerHTML = '<div class="tl-card-media"><img alt="" class="tl-sz-pic"><span class="tl-save is-flat">…</span></div>' +
        '<div class="tl-card-body"><div class="tl-card-top"><p class="tl-card-name"></p><div class="tl-card-actions"><button type="button" class="tl-ibtn" data-a="dl" disabled>' + ICON_DL + '</button><button type="button" class="tl-ibtn tl-danger" data-a="rm">' + ICON_X + '</button></div></div><p class="tl-card-meta"></p></div>';
      it.li = li; it.pic = $('img', li); it.pic.src = it.url0; it.badge = $('.tl-save', li); it.meta = $('.tl-card-meta', li);
      $('.tl-card-name', li).textContent = file.name; $('.tl-card-name', li).title = file.name;
      it.meta.textContent = S.kb(file.size) + ' · waiting…';
      it.dl = $('[data-a="dl"]', li); it.rm = $('[data-a="rm"]', li);
      it.dl.setAttribute('aria-label', 'Download ' + file.name); it.rm.setAttribute('aria-label', 'Remove ' + file.name);
      it.dl.addEventListener('click', function () { if (it.blob && !pending) { dl(it.blob, outName(it)); say('Saved ' + outName(it)); } });
      it.rm.addEventListener('click', function () { remove(it); });
      return it;
    }
    function outName(it) {
      if (it.r && it.r.kept) return it.file.name;
      return base(it.file.name) + '-' + String(target).replace('.', '_') + 'kb.jpg';
    }
    function remove(it) {
      URL.revokeObjectURL(it.url0); if (it.url1) URL.revokeObjectURL(it.url1);
      it.li.remove(); items.splice(items.indexOf(it), 1);
      if (!items.length) reset(); else stats();
    }
    function reset() {
      items.forEach(function (it) { URL.revokeObjectURL(it.url0); if (it.url1) URL.revokeObjectURL(it.url1); });
      items = []; list.innerHTML = ''; app.hidden = true; drop.classList.remove('is-compact');
      ui.state('empty').step(1).progress(false); T.notice($('#note', root), null); stats();
    }
    async function run(bump) {
      if (bump) ver++;
      if (running) return; running = true;
      try {
        for (;;) {
          var my = ver, todo = items.filter(function (it) { return it.ver !== my; });
          for (var i = 0; i < todo.length; i++) { if (ver !== my) break; ui.progress(items.length - todo.length + i, items.length); await one(todo[i], my); }
          if (ver === my) break;
        }
      } finally { running = false; if (!timer) pending = false; stats(); }
    }
    async function one(it, my) {
      it.li.classList.add('is-busy'); it.li.classList.remove('is-error');
      it.meta.textContent = S.kb(it.file.size) + ' · fitting under ' + target + ' KB…';
      try {
        if (!it.img) it.img = await load(it.file);
        var b = box(), bytes = Math.floor(target * 1000);
        var same = !b && it.file.size <= bytes;
        var r = same ? { blob: it.file, q: 1, w: it.img.naturalWidth || it.img.width, h: it.img.naturalHeight || it.img.height, under: true, scaled: false, kept: true } : await S.encodeUnder(it.img, { bytes: bytes, w: b && b.w, h: b && b.h });
        if (items.indexOf(it) < 0 || ver !== my) return;
        it.blob = r.blob; it.ver = my; it.r = r;
        if (it.url1) URL.revokeObjectURL(it.url1);
        it.url1 = URL.createObjectURL(r.blob); it.pic.src = it.url1; it.pic.alt = 'Result: ' + it.file.name;
        it.badge.textContent = r.under ? 'Under ' + target + ' KB' : 'Over ' + target + ' KB';
        it.badge.classList.toggle('is-flat', !r.under);
        it.meta.innerHTML = '';
        var a = doc.createElement('s'); a.textContent = S.kb(it.file.size);
        var bb = doc.createElement('b'); bb.textContent = S.kb(r.blob.size);
        if (r.kept) it.meta.append(a, ' · ' + r.w + ' × ' + r.h + ' px', doc.createElement('br'), 'Already under ' + target + ' KB, left as it was.');
        else it.meta.append(a, ' → ', bb, ' · ' + r.w + ' × ' + r.h + ' px · quality ' + Math.round(r.q * 100) + '%');
        if (r.kept) {}
        else if (!r.under) it.meta.append(doc.createElement('br'), 'This pixel size cannot get under ' + target + ' KB. Pick “Keep shape” or a smaller size.');
        else if (r.scaled) it.meta.append(doc.createElement('br'), 'Made smaller in pixels so it stays sharp.');
        it.dl.disabled = false;
      } catch (e) {
        it.ver = my; it.blob = null; it.dl.disabled = true; it.li.classList.add('is-error');
        it.badge.textContent = 'Can’t open'; it.badge.classList.add('is-flat'); it.meta.textContent = why(it.file);
      }
      it.li.classList.remove('is-busy');
    }
    function stats() {
      var done = items.filter(function (it) { return it.blob && it.ver === ver; });
      var busy = pending || (running && items.some(function (it) { return it.ver !== ver; }));
      var btn = $('#dl-all', root); btn.disabled = busy || !done.length;
      btn.textContent = done.length > 1 ? 'Download ' + done.length + ' photos' : 'Download';
      var tp = studioButton(root, function () { return items.filter(function (it) { return it.blob && it.ver === ver; }).map(function (it) { return { blob: it.blob, name: outName(it), type: it.blob.type || 'image/jpeg' }; }); });
      if (tp) tp.disabled = btn.disabled;
      var sum = $('#sum', root), n = items.length;
      if (!n) { sum.textContent = ''; $('#res', root).hidden = true; return; }
      if (busy) { sum.innerHTML = '<span>Fitting <b>' + n + ' photo' + (n > 1 ? 's' : '') + '</b> under ' + target + ' KB…</span>'; ui.state('working'); return; }
      ui.progress(false);
      var ok = done.filter(function (it) { return it.r && it.r.under; }).length;
      sum.innerHTML = '<span><b>' + ok + ' of ' + n + '</b> under ' + target + ' KB</span>';
      var big = done.reduce(function (m, it) { return Math.max(m, it.blob.size); }, 0);
      $('#res', root).hidden = !done.length;
      if (T.countUp) T.countUp($('#res-v', root), big, function (v) { return S.kb(v); });
      $('#res-d', root).textContent = ok === n ? '✓ Every file fits' : (n - ok) + ' file(s) too big';
      $('#res-m', root).style.setProperty('--v', String(Math.min(1, big / (target * 1000))));
      $('#res-f', root).textContent = 'Largest file of ' + n + ' · limit ' + target + ' KB (' + (target * 1000).toLocaleString('en-IN') + ' bytes)';
      if (root.getAttribute('data-state') === 'working') { ui.state('ready'); T.announce(ok + ' of ' + n + ' under ' + target + ' KB'); }
    }
    $('#dl-all', root).addEventListener('click', function () {
      var ready = items.filter(function (it) { return it.blob && it.ver === ver; });
      ready.forEach(function (it, i) { setTimeout(function () { dl(it.blob, outName(it)); }, i * 350); });
      ui.state('done').step(3);
      T.notice($('#note', root), { kind: 'done', title: 'Saved ' + ready.length + ' photo' + (ready.length > 1 ? 's' : ''), text: 'Each one is under ' + target + ' KB, counted as ' + (target * 1000).toLocaleString('en-IN') + ' bytes. Check your Downloads folder.', actions: [{ label: 'Add more photos', onClick: function () { input.click(); } }] });
      if (IT.celebrate) IT.celebrate(ready.length > 1 ? 'Downloading ' + ready.length + ' photos' : 'Downloaded');
    });
    $('#clear', root).addEventListener('click', reset);
    S._target = { items: function () { return items; }, set: function (kb) { kbIn.value = kb; target = kb; tchips.set(String(kb), true); schedule(); } };
  }

  /* =====================================================================
     2. Format converters: png-to-jpg, webp-to-png …
     ===================================================================== */
  function mountConvert(root, cfg) {
    var ui = T.app(root);
    var webp = canWebp();
    var prefs = T.prefs('convert-' + cfg.slug, { q: 92, bg: '#FFFFFF' });
    var P = prefs.get();
    var drop = $('#drop', root), app = $('#app', root), list = $('#list', root), q = $('#q', root), qv = $('#qv', root), bg = $('#bg', root);
    var to = cfg.to, items = [], ver = 0, running = false, timer = 0, pending = false;
    q.value = P.q; qv.textContent = P.q + '%'; bg.value = P.bg;
    var wb = $('#fmt [data-v="image/webp"]', root);
    if (!webp && wb) { wb.disabled = true; wb.title = 'This browser cannot save WebP'; if (to === 'image/webp') { to = 'image/png'; $('#webp-note', root).hidden = false; } }
    var fchips = chipsOf($('#fmt', root), function (v) { to = v; sync(); schedule(); });
    fchips.set(to, true);
    function sync() { $('#q-row', root).hidden = to === 'image/png'; $('#bg-row', root).hidden = to !== 'image/jpeg'; $('#dl-all', root).setAttribute('data-to', EXT[to]); }
    sync();
    q.addEventListener('input', function () { qv.textContent = q.value + '%'; schedule(); });
    q.addEventListener('change', function () { prefs.set({ q: +q.value }); });
    bg.addEventListener('input', function () { prefs.set({ bg: bg.value }); schedule(); });
    var input = T.drop(drop, { accept: cfg.accept || 'image/*,.heic,.heif', multiple: true, paste: true, onFiles: add, heic: 'keep' });
    function schedule() {
      if (!items.length) return;
      pending = true; items.forEach(function (it) { it.dl.disabled = true; it.li.classList.add('is-busy'); });
      stats(); clearTimeout(timer); timer = setTimeout(function () { timer = 0; run(true); }, 220);
    }
    function add(files) {
      var imgs = files.filter(isImage);
      if (!imgs.length) { say('Please choose picture files'); return; }
      imgs.forEach(function (f) { var it = card(f); items.push(it); list.appendChild(it.li); });
      drop.classList.add('is-compact'); app.hidden = false; ui.state('working').step(2); T.notice($('#note', root), null);
      run();
    }
    function card(file) {
      var it = { file: file, ver: -1 };
      var li = doc.createElement('li'); li.className = 'tl-card tl-rows-card is-busy'; li.style.setProperty('--i', String(items.length % 12));
      li.innerHTML = '<div class="tl-card-media tl-sz-check"><img alt=""><span class="tl-save is-flat">…</span></div>' +
        '<div class="tl-card-body"><div class="tl-card-top"><p class="tl-card-name"></p><div class="tl-card-actions"><button type="button" class="tl-ibtn" data-a="dl" disabled>' + ICON_DL + '</button><button type="button" class="tl-ibtn tl-danger" data-a="rm">' + ICON_X + '</button></div></div><p class="tl-card-meta"></p></div>';
      it.li = li; it.pic = $('img', li); it.badge = $('.tl-save', li); it.meta = $('.tl-card-meta', li);
      $('.tl-card-name', li).textContent = file.name; $('.tl-card-name', li).title = file.name;
      it.meta.textContent = S.kb(file.size) + ' · waiting…';
      it.dl = $('[data-a="dl"]', li); it.rm = $('[data-a="rm"]', li);
      it.dl.setAttribute('aria-label', 'Download ' + file.name); it.rm.setAttribute('aria-label', 'Remove ' + file.name);
      it.dl.addEventListener('click', function () { if (it.blob && !pending) { dl(it.blob, outName(it)); say('Saved ' + outName(it)); } });
      it.rm.addEventListener('click', function () { if (it.url) URL.revokeObjectURL(it.url); it.li.remove(); items.splice(items.indexOf(it), 1); if (!items.length) reset(); else stats(); });
      return it;
    }
    function outName(it) { return base(it.file.name) + '.' + EXT[it.type || to]; }
    function reset() {
      items.forEach(function (it) { if (it.url) URL.revokeObjectURL(it.url); });
      items = []; list.innerHTML = ''; app.hidden = true; drop.classList.remove('is-compact');
      ui.state('empty').step(1).progress(false); T.notice($('#note', root), null); stats();
    }
    async function run(bump) {
      if (bump) ver++;
      if (running) return; running = true;
      try {
        for (;;) {
          var my = ver, todo = items.filter(function (it) { return it.ver !== my; });
          for (var i = 0; i < todo.length; i++) { if (ver !== my) break; ui.progress(items.length - todo.length + i, items.length); await one(todo[i], my); }
          if (ver === my) break;
        }
      } finally { running = false; if (!timer) pending = false; stats(); }
    }
    async function one(it, my) {
      it.li.classList.add('is-busy'); it.li.classList.remove('is-error');
      try {
        /* A HEIC photo arrives as a canvas (about 50 MB for 12 megapixels), so a big batch reads it again when a setting
           changes instead of keeping every one in memory. An <img> the browser manages itself is kept. */
        var src = it.img || await load(it.file);
        if (!src.getContext || items.length <= 4) it.img = src;
        var d = dims(src), c = canvas(d.w, d.h), ctx = c.getContext('2d');
        if (to === 'image/jpeg') { ctx.fillStyle = bg.value || '#FFFFFF'; ctx.fillRect(0, 0, d.w, d.h); }
        ctx.drawImage(src, 0, 0, d.w, d.h);
        if (src.getContext && it.img !== src) src.width = src.height = 0;
        var blob = await toBlob(c, to, to === 'image/png' ? undefined : q.value / 100);
        if (!blob) throw new Error('encode');
        if (items.indexOf(it) < 0 || ver !== my) return;
        it.blob = blob; it.type = blob.type || to; it.ver = my;
        if (it.url) URL.revokeObjectURL(it.url);
        it.url = URL.createObjectURL(blob); it.pic.src = it.url; it.pic.alt = EXT[it.type].toUpperCase() + ' preview of ' + it.file.name;
        it.badge.textContent = EXT[it.type].toUpperCase();
        it.badge.classList.remove('is-flat');
        it.meta.innerHTML = '';
        var a = doc.createElement('span'); a.textContent = S.kb(it.file.size) + ' → ';
        var b = doc.createElement('b'); b.textContent = S.kb(blob.size);
        it.meta.append(a, b, ' · ' + d.w + ' × ' + d.h + ' px');
        it.dl.disabled = false;
      } catch (e) {
        it.ver = my; it.blob = null; it.dl.disabled = true; it.li.classList.add('is-error');
        it.badge.textContent = 'Can’t open'; it.badge.classList.add('is-flat'); it.meta.textContent = why(it.file, e);
      }
      it.li.classList.remove('is-busy');
    }
    function stats() {
      var done = items.filter(function (it) { return it.blob && it.ver === ver; });
      var busy = pending || (running && items.some(function (it) { return it.ver !== ver; }));
      var btn = $('#dl-all', root); btn.disabled = busy || !done.length;
      btn.textContent = done.length > 1 ? 'Download ' + done.length + ' files' + (T.zips && T.zips(done.length) ? ' (ZIP)' : '') : 'Download ' + EXT[to].toUpperCase();
      var tp = studioButton(root, function () { return items.filter(function (it) { return it.blob && it.ver === ver; }).map(function (it) { return { blob: it.blob, name: outName(it), type: it.blob.type }; }); });
      if (tp) tp.disabled = btn.disabled;
      var n = items.length, sum = $('#sum', root);
      if (!n) { sum.textContent = ''; return; }
      if (busy) { sum.innerHTML = 'Converting <b>' + n + '</b> to ' + EXT[to].toUpperCase() + '…'; ui.state('working'); return; }
      ui.progress(false);
      sum.innerHTML = '<span><b>' + done.length + ' of ' + n + '</b> ready as ' + EXT[to].toUpperCase() + '</span>';
      if (root.getAttribute('data-state') === 'working') { ui.state('ready'); T.announce(done.length + ' ready as ' + EXT[to].toUpperCase()); }
    }
    $('#dl-all', root).addEventListener('click', function () {
      var ready = items.filter(function (it) { return it.blob && it.ver === ver; });
      T.saveAll(ready.map(function (it) { return { blob: it.blob, name: outName(it) }; }), 'justedit-' + EXT[to] + '.zip');
      ui.state('done').step(3);
      T.notice($('#note', root), { kind: 'done', title: 'Saved ' + ready.length + ' file' + (ready.length > 1 ? 's' : ''), text: T.zips(ready.length) ? 'They are together in one ZIP file in your Downloads folder. Open it to see your pictures.' : 'Check your Downloads folder.', actions: [{ label: 'Convert more', onClick: function () { input.click(); } }] });
      if (IT.celebrate) IT.celebrate('Converted');
    });
    $('#clear', root).addEventListener('click', reset);
  }

  /* =====================================================================
     3. Signature: trim, clean, size, KB limit
     ===================================================================== */
  /* Otsu's threshold on the luminance histogram: the split between paper and ink */
  function otsu(hist, total) {
    var sum = 0, i; for (i = 0; i < 256; i++) sum += i * hist[i];
    var sB = 0, wB = 0, best = 0, t = 160;
    for (i = 0; i < 256; i++) {
      wB += hist[i]; if (!wB) continue; var wF = total - wB; if (!wF) break;
      sB += i * hist[i]; var mB = sB / wB, mF = (sum - sB) / wF, v = wB * wF * (mB - mF) * (mB - mF);
      if (v > best) { best = v; t = i; }
    }
    return t;
  }
  /* cleans a signature photo: paper to white, ink to a solid colour, trimmed to the ink with a margin */
  S.cleanSignature = function (src, o) {
    o = o || {};
    var d = dims(src), scale = Math.min(1, 1800 / Math.max(d.w, d.h));
    var w = Math.max(1, Math.round(d.w * scale)), h = Math.max(1, Math.round(d.h * scale));
    var c = canvas(w, h), ctx = c.getContext('2d');
    ctx.fillStyle = '#FFFFFF'; ctx.fillRect(0, 0, w, h); ctx.drawImage(src, 0, 0, w, h);
    var im = ctx.getImageData(0, 0, w, h), p = im.data, n = w * h, lum = new Uint8Array(n), hist = new Uint32Array(256);
    for (var i = 0, j = 0; i < n; i++, j += 4) { var l = (p[j] * 0.299 + p[j + 1] * 0.587 + p[j + 2] * 0.114) | 0; lum[i] = l; hist[l]++; }
    /* uneven light: compare each pixel with its local paper level (a coarse max filter) */
    var auto = otsu(hist, n), thr = o.threshold != null ? o.threshold : Math.min(235, auto + 12);
    var ink = o.ink === 'blue' ? [16, 44, 140] : o.ink === 'black' ? [17, 17, 17] : null;
    var minX = w, minY = h, maxX = -1, maxY = -1, soft = 24;
    for (var y = 0; y < h; y++) {
      for (var x = 0; x < w; x++) {
        var k = y * w + x, q = k * 4, L = lum[k];
        if (L >= thr) { p[q] = p[q + 1] = p[q + 2] = 255; continue; }
        var a = Math.min(1, (thr - L) / soft);
        if (a > 0.5) { if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y; }
        var r = ink ? ink[0] : Math.max(0, p[q] * 0.7), g = ink ? ink[1] : Math.max(0, p[q + 1] * 0.7), b = ink ? ink[2] : Math.max(0, p[q + 2] * 0.7);
        p[q] = Math.round(255 - (255 - r) * a); p[q + 1] = Math.round(255 - (255 - g) * a); p[q + 2] = Math.round(255 - (255 - b) * a);
      }
    }
    ctx.putImageData(im, 0, 0);
    if (maxX < 0) return { canvas: c, box: { x: 0, y: 0, w: w, h: h }, threshold: thr, auto: auto, empty: true };
    var pad = Math.round(Math.max(maxX - minX, maxY - minY) * 0.06) + 4;
    var bx = Math.max(0, minX - pad), by = Math.max(0, minY - pad), bw = Math.min(w, maxX + pad + 1) - bx, bh = Math.min(h, maxY + pad + 1) - by;
    return { canvas: c, box: { x: bx, y: by, w: bw, h: bh }, threshold: thr, auto: auto, empty: false };
  };
  /* fits the trimmed ink into a w × h box (contain, centred, white around it) */
  function containDraw(src, box) {
    return function (ctx, w, h) {
      var pad = 0.06, aw = w * (1 - pad * 2), ah = h * (1 - pad * 2), s = Math.min(aw / box.w, ah / box.h);
      var dw = box.w * s, dh = box.h * s;
      drawShrunk(ctx, src, box, (w - dw) / 2, (h - dh) / 2, dw, dh);
    };
  }
  function mountSignature(root) {
    var ui = T.app(root);
    var prefs = T.prefs('resize-signature', { size: '140x60', kb: 20, ink: 'keep' });
    var P = prefs.get();
    var drop = $('#drop', root), app = $('#app', root), stage = $('#stage', root), out = $('#out', root);
    var thrIn = $('#thr', root), thrV = $('#thrv', root), kbIn = $('#kb', root);
    var size = P.size, kb = P.kb, ink = P.ink, file = null, img = null, clean = null, result = null, timer = 0, busy = false, again = false;
    kbIn.value = kb;
    var sc = chipsOf($('#sizes', root), function (v) { size = v; $('#custom', root).hidden = v !== 'custom'; prefs.set({ size: v }); schedule(); });
    sc.set(size, true); $('#custom', root).hidden = size !== 'custom';
    var kc = chipsOf($('#kbs', root), function (v) { kb = +v; kbIn.value = v; prefs.set({ kb: kb }); schedule(); });
    kc.set(String(kb), true);
    kbIn.addEventListener('input', function () { var v = num(kbIn, 0); if (v >= 2 && v <= 2000) { kb = v; kc.set(String(v), true); prefs.set({ kb: v }); schedule(); } });
    var ic = chipsOf($('#inks', root), function (v) { ink = v; prefs.set({ ink: v }); schedule(true); });
    ic.set(ink, true);
    thrIn.addEventListener('input', function () { thrV.textContent = thrIn.value; schedule(true); });
    $$('#pw, #ph', root).forEach(function (el) { el.addEventListener('input', function () { if (size === 'custom') schedule(); }); });
    var input = T.drop(drop, { accept: 'image/*', multiple: false, paste: true, onFiles: function (fs) { var f = fs.filter(isImage)[0]; if (!f) { say('Please choose a photo of your signature'); return; } open(f); } });
    async function open(f) {
      file = f; clean = null;
      try { img = await load(f); } catch (e) { T.notice($('#note', root), { kind: 'error', title: 'Could not open the photo', text: why(f) }); return; }
      drop.classList.add('is-compact'); app.hidden = false; ui.state('working').step(2); T.notice($('#note', root), null);
      thrIn.dataset.auto = ''; schedule(true);
    }
    function box() {
      if (size === 'trim') return null;
      if (size === 'custom') { var w = Math.round(num($('#pw', root), 0)), h = Math.round(num($('#ph', root), 0)); return w >= 16 && h >= 16 && w <= 4000 && h <= 4000 ? { w: w, h: h } : null; }
      var m = /^(\d+)x(\d+)$/.exec(size); return m ? { w: +m[1], h: +m[2] } : null;
    }
    function schedule(reclean) {
      if (!img) return;
      if (reclean) clean = null;
      $('#dl', root).disabled = true; stage.classList.add('is-busy');
      clearTimeout(timer); timer = setTimeout(go, 200);
    }
    async function go() {
      if (busy) { again = true; return; }
      busy = true;
      try {
        if (!clean) {
          var auto = !thrIn.dataset.auto;
          clean = S.cleanSignature(img, { threshold: auto ? null : +thrIn.value, ink: ink === 'keep' ? null : ink });
          if (auto) { thrIn.value = clean.threshold; thrV.textContent = clean.threshold; thrIn.dataset.auto = '1'; }
        }
        var b = box(), bytes = Math.floor(kb * 1000);
        var tw = b ? b.w : clean.box.w, th = b ? b.h : clean.box.h;
        result = await S.encodeUnder(clean.canvas, { bytes: bytes, w: tw, h: th, draw: containDraw(clean.canvas, clean.box) });
        var u = URL.createObjectURL(result.blob);
        if (out.dataset.url) URL.revokeObjectURL(out.dataset.url);
        out.dataset.url = u; out.src = u; out.alt = 'Cleaned signature, ' + result.w + ' × ' + result.h + ' pixels';
        $('#meta', root).innerHTML = '';
        var bb = doc.createElement('b'); bb.textContent = S.kb(result.blob.size);
        $('#meta', root).append(bb, ' · ' + result.w + ' × ' + result.h + ' px · JPG');
        $('#res', root).hidden = false;
        if (T.countUp) T.countUp($('#res-v', root), result.blob.size, function (v) { return S.kb(v); });
        $('#res-d', root).textContent = result.under ? '✓ Under ' + kb + ' KB' : 'Over ' + kb + ' KB';
        $('#res-m', root).style.setProperty('--v', String(Math.min(1, result.blob.size / bytes)));
        $('#res-f', root).textContent = clean.empty ? 'No ink was found: try moving the paper slider to the right.' : 'Limit ' + kb + ' KB (' + bytes.toLocaleString('en-IN') + ' bytes)';
        $('#dl', root).disabled = false; stage.classList.remove('is-busy');
        ui.state('ready');
        T.announce('Signature ready, ' + S.kb(result.blob.size));
      } catch (e) {
        T.notice($('#note', root), { kind: 'error', title: 'Could not make the signature', text: 'This browser could not save the picture. Try a smaller photo.' });
      } finally { busy = false; if (again) { again = false; go(); } }
    }
    $('#dl', root).addEventListener('click', function () {
      if (!result) return;
      var name = base(file.name) + '-signature-' + result.w + 'x' + result.h + '.jpg';
      dl(result.blob, name); ui.state('done').step(3);
      T.notice($('#note', root), { kind: 'done', title: 'Saved your signature', text: name + ', ' + S.kb(result.blob.size) + '. Check your Downloads folder.', actions: [{ label: 'Use another photo', onClick: function () { input.click(); } }] });
      if (IT.celebrate) IT.celebrate('Downloaded');
    });
    $('#reset-thr', root).addEventListener('click', function () { thrIn.dataset.auto = ''; schedule(true); });
    $('#clear', root).addEventListener('click', function () { img = null; file = null; clean = null; result = null; app.hidden = true; drop.classList.remove('is-compact'); ui.state('empty').step(1); T.notice($('#note', root), null); });
    S._sig = { result: function () { return result; }, clean: function () { return clean; } };
  }

  /* =====================================================================
     4. Passport-size photo: crop to a preset, plain background, print sheet
     ===================================================================== */
  /* head: fraction of the photo height from chin to crown that the guide marks; top: gap above the crown */
  var PRESETS = {
    '35x45': { w: 35, h: 45, label: '35 × 45 mm', head: 0.76, top: 0.08 },
    '51x51': { w: 50.8, h: 50.8, label: '2 × 2 in', head: 0.6, top: 0.13 },
    '50x70': { w: 50, h: 70, label: '50 × 70 mm', head: 0.5, top: 0.14 },
    '33x48': { w: 33, h: 48, label: '33 × 48 mm', head: 0.66, top: 0.09 }
  };
  S.PRESETS = PRESETS;
  /* the print sheet: as many copies as fit (or n), 2 mm apart, with thin cut lines, centred */
  S.sheet = function (photo, preset, paper, n, dpi) {
    dpi = dpi || 300;
    var mm = function (v) { return v / 25.4 * dpi; };
    var P = paper === 'a4' ? { w: 210, h: 297 } : { w: 101.6, h: 152.4 };
    var W = Math.round(mm(P.w)), H = Math.round(mm(P.h)), gap = mm(2), margin = mm(paper === 'a4' ? 8 : 4);
    var pw = mm(preset.w), ph = mm(preset.h);
    var cols = Math.max(1, Math.floor((W - margin * 2 + gap) / (pw + gap))), rows = Math.max(1, Math.floor((H - margin * 2 + gap) / (ph + gap)));
    var max = cols * rows, count = Math.max(1, Math.min(max, n || max));
    var usedRows = Math.ceil(count / cols), usedCols = Math.min(cols, count);
    var c = canvas(W, H), ctx = c.getContext('2d');
    ctx.fillStyle = '#FFFFFF'; ctx.fillRect(0, 0, W, H);
    var x0 = (W - (usedCols * pw + (usedCols - 1) * gap)) / 2, y0 = margin;
    ctx.imageSmoothingQuality = 'high';
    for (var i = 0; i < count; i++) {
      var cx = x0 + (i % cols) * (pw + gap), cy = y0 + Math.floor(i / cols) * (ph + gap);
      ctx.drawImage(photo, Math.round(cx), Math.round(cy), Math.round(pw), Math.round(ph));
      ctx.strokeStyle = '#B8B8B8'; ctx.lineWidth = Math.max(1, dpi / 300);
      ctx.strokeRect(Math.round(cx) - 0.5, Math.round(cy) - 0.5, Math.round(pw) + 1, Math.round(ph) + 1);
    }
    return { canvas: c, count: count, max: max, cols: cols, rows: usedRows };
  };
  function mountPassport(root) {
    var ui = T.app(root);
    var prefs = T.prefs('passport-photo', { preset: '35x45', bg: '#FFFFFF', paper: '4x6', kb: 0 });
    var P = prefs.get();
    var drop = $('#drop', root), app = $('#app', root), frame = $('#frame', root), pic = $('#pic', root), zoom = $('#zoom', root);
    var preset = PRESETS[P.preset] ? P.preset : '35x45', bgc = P.bg, paper = P.paper, kb = P.kb;
    var file = null, img = null, cut = null, st = { x: 0, y: 0, s: 1 }, fit = 1, rendered = null;
    var pc = chipsOf($('#presets', root), function (v) { preset = v; prefs.set({ preset: v }); layout(true); });
    pc.set(preset, true);
    var bc = chipsOf($('#bgs', root), function (v) { bgc = v; prefs.set({ bg: v }); paintPic(); });
    bc.set(bgc, true);
    var sc = chipsOf($('#papers', root), function (v) { paper = v; prefs.set({ paper: v }); sheetInfo(); });
    sc.set(paper, true);
    var kc = chipsOf($('#kbs', root), function (v) { kb = +v; prefs.set({ kb: kb }); });
    kc.set(String(kb), true);
    var input = T.drop(drop, { accept: 'image/*', multiple: false, paste: true, onFiles: function (fs) { var f = fs.filter(isImage)[0]; if (!f) { say('Please choose a photo'); return; } open(f); } });
    async function open(f) {
      file = f; cut = null; $('#cut-state', root).textContent = '';
      try { img = await load(f); } catch (e) { T.notice($('#note', root), { kind: 'error', title: 'Could not open the photo', text: why(f) }); return; }
      drop.classList.add('is-compact'); app.hidden = false; ui.state('ready').step(2); T.notice($('#note', root), null);
      $('#bg-cut', root).disabled = false;
      layout(true); paintPic();
    }
    function pr() { return PRESETS[preset]; }
    function minZoom() { return cut ? 0.6 : 1; }
    /* the frame keeps the preset's shape; the photo sits under it, panned and zoomed */
    function layout(reset) {
      var p = pr();
      frame.style.aspectRatio = p.w + ' / ' + p.h;
      $('#guide', root).style.setProperty('--head', String(p.head)); $('#guide', root).style.setProperty('--top', String(p.top));
      $('#size-l', root).textContent = p.label + ' · ' + S.mmToPx(p.w) + ' × ' + S.mmToPx(p.h) + ' px at 300 dpi';
      if (!img) return;
      requestAnimationFrame(function () {
        var fw = frame.clientWidth, fh = frame.clientHeight, d = dims(img);
        fit = Math.max(fw / d.w, fh / d.h);
        if (reset) { st.s = 1; zoom.value = 1; st.x = 0; st.y = 0; }
        clamp(); place(); sheetInfo();
      });
    }
    function clamp() {
      var fw = frame.clientWidth, fh = frame.clientHeight, d = dims(img), k = fit * st.s;
      /* zoomed out past the frame (only with a plain background): the photo moves inside the frame instead */
      var mx = Math.abs(d.w * k - fw) / 2, my = Math.abs(d.h * k - fh) / 2;
      if (!cut) { mx = Math.max(0, (d.w * k - fw) / 2); my = Math.max(0, (d.h * k - fh) / 2); }
      st.x = Math.max(-mx, Math.min(mx, st.x)); st.y = Math.max(-my, Math.min(my, st.y));
    }
    function place() { var k = fit * st.s; pic.style.transform = 'translate(-50%, -50%) translate(' + st.x + 'px,' + st.y + 'px) scale(' + k + ')'; }
    function paintPic() {
      if (!img) return;
      var d = dims(img), c = canvas(d.w, d.h), ctx = c.getContext('2d');
      if (cut) { ctx.fillStyle = bgc; ctx.fillRect(0, 0, d.w, d.h); ctx.drawImage(cut, 0, 0, d.w, d.h); }
      else ctx.drawImage(img, 0, 0, d.w, d.h);
      rendered = c;
      pic.width = d.w; pic.height = d.h; pic.getContext('2d').drawImage(c, 0, 0);
      $('#bg-row', root).classList.toggle('is-off', !cut);
      /* With a plain background the photo may be zoomed out past the frame: the colour fills the space, so a photo
         cropped close to the hair can get room above the head. With the original background it must cover the frame. */
      zoom.min = String(minZoom());
      frame.style.backgroundColor = cut ? bgc : '';
      if (st.s < minZoom()) { st.s = minZoom(); zoom.value = st.s; }
      if (fit) { clamp(); place(); }
    }
    zoom.addEventListener('input', function () { st.s = +zoom.value; clamp(); place(); });
    /* drag to move, wheel or pinch-free zoom slider; keyboard arrows on the frame */
    var drag = null;
    frame.addEventListener('pointerdown', function (e) { if (!img) return; drag = { x: e.clientX, y: e.clientY, sx: st.x, sy: st.y }; frame.setPointerCapture(e.pointerId); frame.classList.add('is-drag'); });
    frame.addEventListener('pointermove', function (e) { if (!drag) return; st.x = drag.sx + e.clientX - drag.x; st.y = drag.sy + e.clientY - drag.y; clamp(); place(); });
    var end = function () { drag = null; frame.classList.remove('is-drag'); };
    frame.addEventListener('pointerup', end); frame.addEventListener('pointercancel', end);
    frame.addEventListener('wheel', function (e) { if (!img) return; e.preventDefault(); st.s = Math.max(minZoom(), Math.min(4, st.s * (e.deltaY < 0 ? 1.06 : 1 / 1.06))); zoom.value = st.s; clamp(); place(); }, { passive: false });
    frame.addEventListener('keydown', function (e) {
      var m = { ArrowLeft: [8, 0], ArrowRight: [-8, 0], ArrowUp: [0, 8], ArrowDown: [0, -8] }[e.key];
      if (m && img) { e.preventDefault(); st.x += m[0]; st.y += m[1]; clamp(); place(); }
      if ((e.key === '+' || e.key === '=') && img) { st.s = Math.min(4, st.s + 0.1); zoom.value = st.s; clamp(); place(); }
      if (e.key === '-' && img) { st.s = Math.max(minZoom(), st.s - 0.1); zoom.value = st.s; clamp(); place(); }
    });
    window.addEventListener('resize', function () { if (img) layout(false); });
    /* the crop in source pixels, from what the frame shows */
    S._passportCrop = function () {
      var fw = frame.clientWidth, fh = frame.clientHeight, d = dims(img), k = fit * st.s;
      var cw = fw / k, ch = fh / k, cx = d.w / 2 - st.x / k, cy = d.h / 2 - st.y / k;
      return { x: cx - cw / 2, y: cy - ch / 2, w: cw, h: ch };
    };
    function photo() {
      var p = pr(), w = S.mmToPx(p.w), h = S.mmToPx(p.h), r = S._passportCrop();
      var src = rendered || img, d = dims(src);
      if (r.x >= -0.5 && r.y >= -0.5 && r.x + r.w <= d.w + 0.5 && r.y + r.h <= d.h + 0.5) return paint(src, w, h, { crop: r, bg: bgc });
      /* zoomed out: the whole photo is drawn where the frame shows it, on the background colour (a source rectangle
         outside the picture draws nothing in some Safari versions, so the destination is placed instead) */
      return paint(src, w, h, { bg: bgc, draw: function (ctx, W) { var k = W / r.w; ctx.drawImage(src, 0, 0, d.w, d.h, -r.x * k, -r.y * k, d.w * k, d.h * k); } });
    }
    S._passportPhoto = photo;
    function sheetInfo() {
      if (!img) return;
      var s = S.sheet(canvas(1, 1), pr(), paper, 0, 30);
      $('#sheet-n', root).textContent = s.max + ' photos fit on ' + (paper === 'a4' ? 'A4' : '4 × 6 in') + ' paper';
    }
    $('#bg-cut', root).addEventListener('click', async function () {
      var btn = this; if (!img) return;
      btn.disabled = true; btn.setAttribute('aria-busy', 'true');
      var stateEl = $('#cut-state', root);
      try {
        if (!global.LE || !LE.bgRemove) {
          stateEl.textContent = 'Loading the background remover…';
          await new Promise(function (res, rej) { var s = doc.createElement('script'); s.src = (doc.documentElement.getAttribute('data-root') || '') + 'assets/js/le-bgremove.js'; s.onload = res; s.onerror = rej; doc.head.appendChild(s); });
        }
        var B = LE.bgRemove, id = 'u2net_human_seg-int8';
        if (B.isCached && !(await B.isCached(id)) && B.isCached('u2netp') && (await B.isCached('u2netp'))) id = 'u2netp';
        var r = await B.cutout(img, { model: id, onProgress: function (p) { var f = p && !p.stage && !p.cached && p.fraction != null ? p.fraction : null; stateEl.textContent = f != null && f < 1 ? 'Downloading the people model once: ' + Math.round(f * 100) + '%' : 'Finding the person…'; } });
        cut = B.applyMask(img, r.mask, dims(img).w, dims(img).h);
        stateEl.textContent = 'Background replaced. Pick a colour below. Zoom can now go below 1 to add space around the head.';
        if (bgc === '#FFFFFF' || !bgc) bc.set('#FFFFFF', true);
        paintPic();
      } catch (e) {
        var code = e && e.code;
        stateEl.textContent = code === 'offline' ? 'You are offline, and the people model is not on this device yet. Connect once and try again.' : code === 'no-subject' ? 'No person was found. Try a photo with your face and shoulders.' : code === 'memory' ? 'This device ran out of memory. Try a smaller photo.' : 'The background could not be replaced on this device. Stand in front of a plain light wall instead.';
      } finally { btn.disabled = false; btn.removeAttribute('aria-busy'); }
    });
    $('#bg-keep', root).addEventListener('click', function () { cut = null; $('#cut-state', root).textContent = 'Original background kept.'; paintPic(); });
    $('#dl', root).addEventListener('click', async function () {
      if (!img) return;
      var c = photo(), name = base(file.name) + '-photo-' + preset + '.jpg', blob;
      if (kb > 0) { var r = await S.encodeUnder(c, { bytes: kb * 1000, w: c.width, h: c.height, crop: { x: 0, y: 0, w: c.width, h: c.height } }); blob = r.blob; if (!r.under) say('It could not get under ' + kb + ' KB at this size'); }
      else blob = await toBlob(c, 'image/jpeg', 0.92);
      dl(blob, name); ui.state('done').step(3);
      T.notice($('#note', root), { kind: 'done', title: 'Saved your photo', text: name + ', ' + c.width + ' × ' + c.height + ' px, ' + S.kb(blob.size) + '.' });
      if (IT.celebrate) IT.celebrate('Downloaded');
    });
    $('#dl-sheet', root).addEventListener('click', async function () {
      if (!img) return;
      var s = S.sheet(photo(), pr(), paper, 0, 300);
      var blob = await toBlob(s.canvas, 'image/jpeg', 0.94);
      var name = base(file.name) + '-print-' + (paper === 'a4' ? 'a4' : '4x6') + '-' + s.count + 'up.jpg';
      dl(blob, name); ui.state('done').step(3);
      T.notice($('#note', root), { kind: 'done', title: 'Saved the print sheet', text: s.count + ' photos on ' + (paper === 'a4' ? 'A4' : '4 × 6 in') + ' paper at 300 dpi. Print at 100% (actual size), not “fit to page”.' });
    });
    $('#clear', root).addEventListener('click', function () { img = null; cut = null; app.hidden = true; drop.classList.remove('is-compact'); ui.state('empty').step(1); T.notice($('#note', root), null); });
  }

  S.mount = function (kind, el, cfg) {
    el = el || $('#tool');
    if (kind === 'target') return mountTarget(el, cfg || {});
    if (kind === 'convert') return mountConvert(el, cfg || {});
    if (kind === 'signature') return mountSignature(el, cfg || {});
    if (kind === 'passport') return mountPassport(el, cfg || {});
  };
})(window);
