/* JustEdit recipe studio: the Download panel (format, quality with an estimated size, size, camera details, file name,
   Download, Copy image, Share) and the same choices for Batch. Loaded on demand, the first time Download or Batch is used
   (le-recipes-ui.js). Encoding goes through the engine's LE.exportImage, as the Design Studio's export does; camera details
   are copied back only on request (LE.metaCarry, le-meta-carry.js), otherwise the file carries none. Choices are kept on
   this device (localStorage).

     LE.recipesExport.open(ctx)        ctx: { base, look, file, source() -> Promise<canvas>, done(canvas), save(blob, name), say(text), returnFocus }
     LE.recipesExport.openBatch(ctx)   ctx: { onDone() }
     LE.recipesExport.prefs()          the choices as saved
     LE.recipesExport.encode(canvas, prefs, file) -> Promise<{ blob, ext, width, height }>
     LE.recipesExport.summary(prefs)   "JPG, quality 90%, original size"
     LE.recipesExport.formats()        -> Promise<[{ id, label, mime, ext, lossy }]> the ones this browser can write */
(function () {
  'use strict';
  var LE = window.LE;
  if (!LE || LE.recipesExport) return;
  var KEY = 'le-rx-export';
  var ALL = [
    { id: 'jpeg', label: 'JPG', mime: 'image/jpeg', ext: 'jpg', lossy: true, note: 'Smallest for photos. Works everywhere.' },
    { id: 'png', label: 'PNG', mime: 'image/png', ext: 'png', lossy: false, note: 'Lossless: every pixel kept. Larger files.' },
    { id: 'webp', label: 'WebP', mime: 'image/webp', ext: 'webp', lossy: true, note: 'Modern and small. Opens in every current browser.' },
    { id: 'avif', label: 'AVIF', mime: 'image/avif', ext: 'avif', lossy: true, note: 'The smallest files. Some older apps cannot open it.' }
  ];
  var SIZES = [['original', 'Original'], ['4096', '4096 px'], ['2048', '2048 px'], ['1080', '1080 px'], ['width', 'Custom width'], ['percent', 'Percent']];
  var DEF = { format: 'jpeg', quality: 90, size: 'original', width: 1600, percent: 50, keepMeta: false };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function $(id) { return document.getElementById(id); }

  function prefs() {
    var p = {};
    try { p = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { p = {}; }
    var o = {};
    Object.keys(DEF).forEach(function (k) { o[k] = p[k] != null ? p[k] : DEF[k]; });
    o.quality = Math.max(40, Math.min(100, Math.round(+o.quality) || 90));
    o.width = Math.max(16, Math.min(16384, Math.round(+o.width) || 1600));
    o.percent = Math.max(1, Math.min(100, Math.round(+o.percent) || 50));
    if (!SIZES.some(function (s) { return s[0] === o.size; })) o.size = 'original';
    if (!ALL.some(function (f) { return f.id === o.format; })) o.format = 'jpeg';
    o.keepMeta = o.keepMeta === true;
    return o;
  }
  function store(o) { try { localStorage.setItem(KEY, JSON.stringify(o)); } catch (e) { /* private mode: not kept */ } }

  var fmtJob = null;
  function formats() {
    if (!fmtJob) {
      fmtJob = Promise.all(ALL.map(function (f) {
        if (f.id === 'jpeg' || f.id === 'png') return Promise.resolve(f);
        return new Promise(function (ok) {
          var c = document.createElement('canvas'); c.width = 2; c.height = 2;
          try { c.toBlob(function (b) { ok(b && b.type === f.mime ? f : null); }, f.mime, 0.8); } catch (e) { ok(null); }
        });
      })).then(function (l) { return l.filter(Boolean); });
    }
    return fmtJob;
  }
  function fmt(id) { return ALL.filter(function (f) { return f.id === id; })[0] || ALL[0]; }

  /* The output size for a source of w x h (never larger than the source). */
  function outSize(o, w, h) {
    var tw = w;
    if (/^\d+$/.test(o.size)) { var k = Math.min(1, +o.size / Math.max(w, h)); tw = Math.round(w * k); }
    else if (o.size === 'width') tw = Math.min(w, o.width);
    else if (o.size === 'percent') tw = Math.round(w * o.percent / 100);
    tw = Math.max(1, tw);
    return { width: tw, height: Math.max(1, Math.round(h * tw / w)) };
  }
  function summary(o) {
    var f = fmt(o.format);
    var size = o.size === 'original' ? 'original size' : o.size === 'width' ? o.width + ' px wide' : o.size === 'percent' ? o.percent + '% size' : 'long edge ' + o.size + ' px';
    return f.label + (f.lossy ? ', quality ' + o.quality + '%' : '') + ', ' + size + (o.keepMeta ? ', camera details kept (JPG)' : ', no camera details');
  }
  function isJpegFile(file) { return !!file && (/jpe?g$/i.test(file.type || '') || /\.jpe?g$/i.test(file.name || '')); }
  var metaJob = null;
  function metaLib() {
    if (LE.metaCarry) return Promise.resolve();
    if (!metaJob) {
      var src = ((document.querySelector('script[src*="le-recipes-export.js"]') || {}).src || '').replace(/le-recipes-export\.js.*$/, 'le-meta-carry.js');
      metaJob = LE.lazy(src);
      metaJob.catch(function () { metaJob = null; });
    }
    return metaJob;
  }
  function encode(canvas, o, file) {
    var f = fmt(o.format), sz = outSize(o, canvas.width, canvas.height);
    return LE.exportImage(canvas, { format: f.id, quality: o.quality / 100, maxWidth: sz.width < canvas.width ? sz.width : 0 }).then(function (blob) {
      var ext = blob.type === f.mime ? f.ext : 'jpg';
      if (!(o.keepMeta && ext === 'jpg' && isJpegFile(file))) return { blob: blob, ext: ext, width: sz.width, height: sz.height };
      return metaLib().then(function () { return LE.metaCarry(file, blob); }, function () { return blob; }).then(function (b) { return { blob: b, ext: ext, width: sz.width, height: sz.height }; });
    });
  }
  function bytes(n) { return n >= 1048576 ? (n / 1048576).toFixed(n >= 10485760 ? 0 : 1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB'; }
  function safeName(s) { return String(s || '').replace(/[\\/:*?"<>|\u0000-\u001f]+/g, '-').replace(/\s+/g, ' ').trim().replace(/^\.+/, '').slice(0, 120); }

  /* ---------- The panel ---------- */
  var cur = null;
  function close() {
    if (!cur) return;
    var c = cur; cur = null;
    document.removeEventListener('keydown', c.onKey, true);
    c.root.classList.remove('is-on');
    setTimeout(function () { c.root.remove(); }, 200);
    if (c.ctx.done && c.canvas) c.ctx.done(c.canvas);
    if (c.ctx.returnFocus) try { c.ctx.returnFocus.focus({ preventScroll: true }); } catch (e) { /* gone */ }
  }
  function build(ctx, batch) {
    var o = prefs();
    var root = document.createElement('div');
    root.className = 'rx-dl';
    root.innerHTML =
      '<div class="rx-dl-scrim" data-close></div>' +
      '<section class="rx-dl-box" role="dialog" aria-modal="true" aria-labelledby="rx-dl-title">' +
        '<header class="rx-dl-head"><h2 id="rx-dl-title">' + (batch ? 'Download options for the batch' : 'Download photo') + '</h2>' +
        '<button type="button" class="btn btn-sm rx-dl-x" data-close>Close</button></header>' +
        '<div class="rx-dl-body">' +
          '<fieldset class="rx-dl-sec"><legend>Format</legend><div class="rx-dl-seg" id="rx-dl-fmt" role="radiogroup" aria-label="Format"></div><p class="rx-dl-note" id="rx-dl-fmt-note"></p></fieldset>' +
          '<div class="rx-dl-sec" id="rx-dl-q-sec"><div class="rx-sl-top"><label for="rx-dl-q">Quality</label><output id="rx-dl-q-v"></output></div>' +
            '<input type="range" id="rx-dl-q" min="40" max="100" step="1"></div>' +
          '<fieldset class="rx-dl-sec"><legend>Size</legend><div class="rx-dl-seg is-wrap" id="rx-dl-size" role="radiogroup" aria-label="Size"></div>' +
            '<div class="rx-dl-custom" id="rx-dl-w-row" hidden><label for="rx-dl-w">Width in pixels</label><input class="input" type="number" id="rx-dl-w" min="16" max="16384" step="1" inputmode="numeric"><span class="rx-dl-note" id="rx-dl-w-h"></span></div>' +
            '<div class="rx-dl-custom" id="rx-dl-p-row" hidden><label for="rx-dl-p">Percent of the original</label><input class="input" type="number" id="rx-dl-p" min="1" max="100" step="1" inputmode="numeric"></div>' +
            '<p class="rx-dl-note">The aspect ratio is kept. Photos are never enlarged.</p></fieldset>' +
          '<div class="rx-dl-sec"><label class="rx-dl-check"><input type="checkbox" id="rx-dl-meta" class="native"><span><b>Keep camera details</b><small id="rx-dl-meta-note"></small></span></label></div>' +
          (batch ? '<p class="rx-dl-note">Each photo keeps its own name, with the look’s name added. You get one zip file.</p>' :
          '<div class="rx-dl-sec"><label class="rx-label" for="rx-dl-name">File name</label><div class="rx-dl-name"><input class="input" id="rx-dl-name" maxlength="120" autocomplete="off" spellcheck="false"><span id="rx-dl-ext">.jpg</span></div></div>') +
          '<p class="rx-dl-note">Colours are saved in sRGB, the standard for screens, phones and the web.</p>' +
        '</div>' +
        '<footer class="rx-dl-foot">' +
          (batch ? '' : '<p class="rx-dl-est is-wait" id="rx-dl-est" aria-live="polite"><i class="le-sk rx-dl-sk" aria-hidden="true"></i><span>Preparing your photo at full size…</span></p>') +
          '<div class="rx-dl-acts">' +
            (batch ? '<button type="button" class="btn btn-gold" id="rx-dl-use">Use these settings</button>' :
            '<button type="button" class="btn btn-sm" id="rx-dl-copy" hidden disabled>Copy image</button><button type="button" class="btn btn-sm" id="rx-dl-share" hidden disabled>Share</button>' +
            /* busy (the app's button spinner) while the full-size photo is drawn, then ready */
            '<button type="button" class="btn btn-gold" id="rx-dl-go" disabled aria-busy="true">Download</button>') +
          '</div>' +
          '<p class="rx-dl-privacy">Works offline. Your bills, IDs, and photos never leave your device.</p>' +
        '</footer>' +
      '</section>';
    document.body.appendChild(root);
    var c = cur = { root: root, ctx: ctx, o: o, canvas: null, cache: {}, batch: batch };
    c.onKey = function (e) {
      if (e.key === 'Escape') { e.preventDefault(); close(); return; }
      if (e.key === 'Tab') {   /* keep the focus in the panel */
        var f = [].filter.call(root.querySelectorAll('button, input, [tabindex]'), function (n) { return !n.disabled && n.offsetParent !== null; });
        if (!f.length) return;
        if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
        else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
      }
    };
    document.addEventListener('keydown', c.onKey, true);
    [].forEach.call(root.querySelectorAll('[data-close]'), function (b) { b.addEventListener('click', close); });
    requestAnimationFrame(function () { root.classList.add('is-on'); });
    /* a phone: a sheet with a grip that follows the finger (IT.sheet, app.js) */
    if (window.IT && IT.sheet) IT.sheet(root.querySelector('.rx-dl-box'), { mq: '(max-width: 760px)', head: '.rx-dl-head', close: close });
    return c;
  }
  function seg(host, items, value, onPick) {
    host.innerHTML = items.map(function (it) {
      return '<button type="button" role="radio" class="rx-chip" data-v="' + esc(it[0]) + '" aria-checked="' + (it[0] === value) + '"' + (it[2] ? ' disabled' : '') + '>' + esc(it[1]) + '</button>';
    }).join('');
    [].forEach.call(host.querySelectorAll('button'), function (b) { b.addEventListener('click', function () { onPick(b.dataset.v); }); });
  }

  function wire(c, list) {
    var o = c.o, root = c.root, batch = c.batch, est = 0;
    var file = c.ctx.file;
    function src() { return c.canvas ? { w: c.canvas.width, h: c.canvas.height } : null; }
    function paint() {
      var f = fmt(o.format), s = src();
      seg($('rx-dl-fmt'), list.map(function (x) { return [x.id, x.label]; }), o.format, function (v) { o.format = v; changed(); });
      $('rx-dl-fmt-note').textContent = f.note;
      $('rx-dl-q-sec').hidden = !f.lossy;
      $('rx-dl-q').value = String(o.quality);
      $('rx-dl-q-v').textContent = o.quality + '%';
      var long = s ? Math.max(s.w, s.h) : 0;
      seg($('rx-dl-size'), SIZES.map(function (z) {
        var label = z[0] === 'original' && s ? 'Original, ' + s.w + ' × ' + s.h : z[1];
        return [z[0], label, /^\d+$/.test(z[0]) && long && +z[0] >= long];
      }), o.size, function (v) { o.size = v; changed(); });
      $('rx-dl-w-row').hidden = o.size !== 'width';
      $('rx-dl-p-row').hidden = o.size !== 'percent';
      if (document.activeElement !== $('rx-dl-w')) $('rx-dl-w').value = String(o.width);
      if (document.activeElement !== $('rx-dl-p')) $('rx-dl-p').value = String(o.percent);
      if (s) { var z = outSize(o, s.w, s.h); $('rx-dl-w-h').textContent = 'Height ' + z.height + ' px'; }
      var metaOk = f.id === 'jpeg' && (batch || isJpegFile(file));
      $('rx-dl-meta').checked = o.keepMeta && metaOk;
      $('rx-dl-meta').disabled = !metaOk;
      $('rx-dl-meta-note').textContent = metaOk ? 'Date, camera and, if the photo has it, the place it was taken. Off by default, so the file carries none of it.'
        : 'Off: the file carries no location, camera or time. Camera details can be kept only when the photo and the download are both JPG.';
      if (!batch) $('rx-dl-ext').textContent = '.' + f.ext;
    }
    function changed() { store(o); paint(); estimate(); }
    function estimate() {
      if (batch || !c.canvas) return;
      var t = ++est, s = src(), z = outSize(o, s.w, s.h), f = fmt(o.format);
      var key = [o.format, f.lossy ? o.quality : 0, z.width].join('|');
      var line = $('rx-dl-est');
      var put = function (n, approx) { if (t === est && cur === c) line.innerHTML = '<b>' + (approx ? 'About ' : '') + bytes(n) + '</b><span>' + z.width + ' × ' + z.height + ' px, ' + f.label + '</span>'; };
      if (c.cache[key]) { put(c.cache[key], true); return; }
      line.innerHTML = '<b>Working out the size…</b><span>' + z.width + ' × ' + z.height + ' px, ' + f.label + '</span>';
      clearTimeout(c.estT);
      c.estT = setTimeout(function () {
        if (t !== est || cur !== c) return;
        /* Large outputs are measured on a smaller copy and scaled by area: close enough, and quick. */
        var big = z.width * z.height > 3e6, probe = big ? LE.fit(c.canvas, 1600) : c.canvas;
        LE.exportImage(probe, { format: f.id, quality: o.quality / 100, maxWidth: !big && z.width < probe.width ? z.width : 0 }).then(function (b) {
          if (big) { var n = Math.round(b.size * (z.width * z.height) / (probe.width * probe.height)); probe.width = 0; probe.height = 0; c.cache[key] = n; put(n, true); }
          else { c.cache[key] = b.size; put(b.size, true); }
        }, function () { if (t === est) line.textContent = ''; });
      }, 180);
    }
    $('rx-dl-q').addEventListener('input', function () { o.quality = +$('rx-dl-q').value; $('rx-dl-q-v').textContent = o.quality + '%'; store(o); estimate(); });
    $('rx-dl-w').addEventListener('input', function () { var v = Math.round(+$('rx-dl-w').value); if (v >= 16) { o.width = Math.min(16384, v); store(o); paint(); estimate(); } });
    $('rx-dl-p').addEventListener('input', function () { var v = Math.round(+$('rx-dl-p').value); if (v >= 1 && v <= 100) { o.percent = v; store(o); paint(); estimate(); } });
    $('rx-dl-meta').addEventListener('change', function () { o.keepMeta = $('rx-dl-meta').checked; store(o); });
    paint();
    c.paint = paint; c.estimate = estimate;
    if (batch) {
      $('rx-dl-use').addEventListener('click', function () { store(o); var d = c.ctx.onDone; close(); if (d) d(); });
      setTimeout(function () { var b = root.querySelector('#rx-dl-fmt [aria-checked="true"]'); if (b) b.focus(); }, 30);
      return;
    }
    var name = $('rx-dl-name');
    name.value = safeName(c.ctx.base + (c.ctx.look ? '-' + c.ctx.look : ''));
    var go = $('rx-dl-go'), copy = $('rx-dl-copy'), share = $('rx-dl-share');
    copy.hidden = !(navigator.clipboard && navigator.clipboard.write && window.ClipboardItem);
    function out() { return encode(c.canvas, o, file); }
    function fname(ext) { return (safeName(name.value) || 'photo') + '.' + ext; }
    function busy(b, on) { b.disabled = on; b.setAttribute('aria-busy', String(on)); }
    go.addEventListener('click', function () {
      if (!c.canvas) return;
      busy(go, true);
      out().then(function (r) {
        c.ctx.save(r.blob, fname(r.ext));
        c.ctx.say('Photo saved to your downloads: ' + r.width + ' × ' + r.height + ' px.');
        close();
      }, function () { busy(go, false); c.ctx.say('That photo could not be saved.'); });
    });
    copy.addEventListener('click', function () {
      if (!c.canvas) return;
      busy(copy, true);
      var png = encode(c.canvas, Object.assign({}, o, { format: 'png', keepMeta: false }), null).then(function (r) { return r.blob; });
      var p;
      try { p = navigator.clipboard.write([new ClipboardItem({ 'image/png': png })]); } catch (e) { p = Promise.reject(e); }
      p.then(function () { copy.textContent = 'Copied'; c.ctx.say('Image copied. Paste it into another app.'); }, function () { c.ctx.say('This browser would not copy the image. Use Download instead.'); })
        .then(function () { busy(copy, false); });
    });
    var canShareFiles = false;
    try { canShareFiles = !!(navigator.share && navigator.canShare && navigator.canShare({ files: [new File([new Blob(['x'], { type: 'image/jpeg' })], 'x.jpg', { type: 'image/jpeg' })] })); } catch (e) { canShareFiles = false; }
    share.hidden = !canShareFiles;
    share.addEventListener('click', function () {
      if (!c.canvas) return;
      busy(share, true);
      out().then(function (r) {
        var f = new File([r.blob], fname(r.ext), { type: r.blob.type });
        if (!navigator.canShare({ files: [f] })) throw new Error('no');
        return navigator.share({ files: [f], title: name.value });
      }).catch(function (e) { if (!e || e.name !== 'AbortError') c.ctx.say('Sharing did not work here. Use Download instead.'); }).then(function () { busy(share, false); });
    });
    name.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); go.click(); } });
    setTimeout(function () { var b = root.querySelector('#rx-dl-fmt [aria-checked="true"]'); if (b) b.focus(); }, 30);
  }

  function open(ctx) {
    if (cur) close();
    var c = build(ctx, false);
    return formats().then(function (list) {
      if (cur !== c) return;
      if (!list.some(function (f) { return f.id === c.o.format; })) c.o.format = 'jpeg';
      wire(c, list);
      return ctx.source().then(function (canvas) {
        if (cur !== c) { if (ctx.done) ctx.done(canvas); return; }
        c.canvas = canvas;
        ['rx-dl-go', 'rx-dl-copy', 'rx-dl-share'].forEach(function (id) { $(id).disabled = false; $(id).removeAttribute('aria-busy'); });
        $('rx-dl-est').classList.remove('is-wait');
        c.paint(); c.estimate();
      }, function () {
        if (cur !== c) return;
        $('rx-dl-go').removeAttribute('aria-busy');
        $('rx-dl-est').classList.remove('is-wait');
        $('rx-dl-est').textContent = 'That photo could not be prepared.';
      });
    });
  }
  function openBatch(ctx) {
    if (cur) close();
    var c = build(ctx, true);
    return formats().then(function (list) {
      if (cur !== c) return;
      if (!list.some(function (f) { return f.id === c.o.format; })) c.o.format = 'jpeg';
      wire(c, list);
    });
  }

  LE.recipesExport = { open: open, openBatch: openBatch, close: close, prefs: prefs, encode: encode, summary: summary, formats: formats, outSize: outSize, isOpen: function () { return !!cur; } };
})();
