/* JustEdit: Photo to art on its own pages (/photo-to-sketch/, /photo-to-painting/, /photo-to-cartoon/). One script;
   each page opens on its own group of styles (data-tw-opts). The engine (le-art.js, LE.art) and the controls
   (le-art-ui.js) load when a photo is chosen. Nothing is uploaded and there is no model: it is all worked out on
   this device. The picture shown is the result; holding the chip shows the original. Download makes the full
   size in bands. "Open in Design Studio" takes the finished picture along. */
(function () {
  'use strict';
  var root = document.querySelector('[data-tw^="art"]'), K = window.LETW;
  if (!root || !K) return;
  var app = root.querySelector('[data-tw-app]'), h = K.h, LE = window.LE = window.LE || {}, opts = {};
  try { opts = JSON.parse(root.getAttribute('data-tw-opts') || '{}') || {}; } catch (e) { opts = {}; }
  var S = { files: [], file: null, img: null, w: 0, h: 0, sess: null, ui: null, o: null, busy: false, held: false, last: null, fmt: 'jpg', alpha: false, seq: 0, ms: 0 };

  app.innerHTML = '';
  var ui = h('<div class="tw-rm"></div>');
  app.appendChild(ui);
  var drop = K.drop({ title: 'Drop a photo here', sub: 'JPG, PNG, WebP or HEIC. Or paste one. It stays on this device.', button: 'Choose a photo', accept: 'image/*,.heic,.heif', paste: true, multiple: true,
    samples: [{ src: 'assets/photos/stock/portrait-lifestyle/portrait-lifestyle-010.webp', thumb: 'assets/photos/stock/portrait-lifestyle/portrait-lifestyle-010-t.webp', alt: 'a portrait with flowers' },
      { src: 'assets/photos/stock/pets/pets-003.webp', thumb: 'assets/photos/stock/pets/pets-003-t.webp', alt: 'a small dog' },
      { src: 'assets/photos/stock/architecture/architecture-002.webp', thumb: 'assets/photos/stock/architecture/architecture-002-t.webp', alt: 'a modern house' }],
    onFiles: function (fs) { S.files = [].slice.call(fs); openFile(S.files[0]); } });
  ui.appendChild(drop.el);
  var dropErr = h('<div class="tw-err" role="alert" hidden></div>');
  ui.appendChild(dropErr);

  var work = h('<div class="tw-work" hidden>' +
    '<div class="tw-view-col"><div class="tw-view" data-tw-view><canvas aria-label="Your photo as art" role="img"></canvas>' +
      '<div class="tw-busy" data-tw-busy hidden><p data-tw-stage>Making the full size…</p><div class="tw-meter"><i></i></div><button type="button" class="btn btn-sm" data-tw-cancel>Cancel</button></div>' +
      '<button type="button" class="tw-chip tw-compare" data-tw-compare>Hold to see the original</button></div>' +
      '<p class="art-view-note" data-tw-note role="status" aria-live="polite"></p></div>' +
    '<div class="tw-tools">' +
      '<div class="tw-err" data-tw-err hidden role="alert"></div>' +
      '<div class="tw-sec"><h3 class="tw-sec-h">Style</h3><div data-tw-ui></div></div>' +
      '<div class="tw-sec"><h3 class="tw-sec-h">Download as</h3><div class="tw-seg" role="group" aria-label="File type" data-tw-fmt>' +
        '<button type="button" data-fmt="jpg" aria-pressed="true">JPG, smaller file</button><button type="button" data-fmt="png" aria-pressed="false">PNG, sharpest</button></div>' +
        '<div class="tw-actions"><button type="button" class="btn btn-gold" data-tw-dl>Download</button><button type="button" class="btn" data-tw-new>Another photo</button></div>' +
        '<p class="tw-status" data-tw-status role="status" aria-live="polite"></p>' +
        '<div class="art-many" data-tw-many hidden><p data-tw-many-t></p><button type="button" class="btn" data-tw-all>Convert them all</button></div></div>' +
      '<div class="tw-studio"><button type="button" class="btn btn-lg tw-open" data-tw-studio><span>Open in Design Studio</span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg></button><p>Takes the finished picture along. Add words, a frame or a background, or put it on a card.</p></div>' +
    '</div></div>');
  ui.appendChild(work);
  function q(s) { return work.querySelector(s); }
  var cv = q('canvas'), busy = q('[data-tw-busy]'), status = q('[data-tw-status]'), note = q('[data-tw-note]'), dlBtn = q('[data-tw-dl]'), many = q('[data-tw-many]');
  function say(t) { status.textContent = t; }
  function showErr(t, where) { var b = where || q('[data-tw-err]'); b.innerHTML = '<b></b><span></span>'; b.querySelector('b').textContent = t[0]; b.querySelector('span').textContent = t[1]; b.hidden = false; }
  function hideErr() { q('[data-tw-err]').hidden = true; dropErr.hidden = true; }

  /* ---------- opening a photo ---------- */
  function decode(file) {
    function imgEl() { return new Promise(function (res, rej) { var u = URL.createObjectURL(file), im = new Image(); im.onload = function () { res(im); }; im.onerror = function () { URL.revokeObjectURL(u); rej(new Error('decode')); }; im.src = u; }); }
    if (window.createImageBitmap) return createImageBitmap(file, { imageOrientation: 'from-image' }).catch(function () { return createImageBitmap(file); }).catch(imgEl);
    return imgEl();
  }
  function engine() {
    var a = LE.art ? Promise.resolve() : K.load('assets/js/le-art.js'), b = LE.artUI ? Promise.resolve() : K.load('assets/js/le-art-ui.js');
    return Promise.all([a, b]).then(function () { if (!LE.art || !LE.artUI) throw new Error('engine'); });
  }
  function hasAlpha(c) {
    try {
      var t = document.createElement('canvas'), k = Math.min(1, 200 / Math.max(c.width, c.height)); t.width = Math.max(1, Math.round(c.width * k)); t.height = Math.max(1, Math.round(c.height * k));
      var x = t.getContext('2d'); x.drawImage(c, 0, 0, t.width, t.height); var d = x.getImageData(0, 0, t.width, t.height).data;
      for (var i = 3; i < d.length; i += 4) if (d[i] < 250) return true;
    } catch (e) { /* assume opaque */ }
    return false;
  }
  function load(file) {      /* -> { img: canvas, sess } */
    var heic = /\.(heic|heif)$/i.test(file.name || '') || /hei[cf]/.test(file.type || '');
    var get = decode(file).catch(function () {
      if (!heic) throw new Error('decode');
      return K.load('assets/js/le-heic.js').then(function () { return LE.heic && LE.heic.toBlob ? LE.heic.toBlob(file) : Promise.reject(new Error('decode')); }).then(function (b) { return decode(b); });
    });
    return get.then(function (img) {
      var w = img.width || img.naturalWidth, hh = img.height || img.naturalHeight;
      if (!w || !hh) throw new Error('decode');
      var full = document.createElement('canvas'); full.width = w; full.height = hh; full.getContext('2d').drawImage(img, 0, 0);
      if (img.close) img.close();
      return engine().then(function () { return LE.art.open(full); }).then(function (sess) { return { img: full, sess: sess }; });
    });
  }
  function openFile(file) {
    if (!file || S.busy) return Promise.resolve();
    hideErr();
    if (!/^image\//.test(file.type || '') && !/\.(heic|heif|jpe?g|png|webp|avif|gif|bmp)$/i.test(file.name || '')) { showErr(['That is not a photo', 'Choose a JPG, PNG, WebP or HEIC picture.'], dropErr); return Promise.resolve(); }
    drop.el.classList.add('is-busy');
    return load(file).then(function (r) {
      drop.el.classList.remove('is-busy');
      if (S.sess) S.sess.close();
      S.file = file; S.img = r.img; S.w = r.img.width; S.h = r.img.height; S.sess = r.sess; S.last = null; S.alpha = !/jpe?g$/i.test(file.type || '') && hasAlpha(r.img);
      if (S.alpha) setFmt('png');
      drop.el.hidden = true; work.hidden = false;
      if (!S.ui) {
        var first = opts.style || null;
        S.ui = LE.artUI.mount(q('[data-tw-ui]'), { group: opts.group || 'sketch', value: first ? { style: first } : null, onChange: function (o, live) { S.o = o; preview(live); } });
        S.o = S.ui.value();
      }
      S.ui.thumbs(S.sess);
      var n = S.files.length; many.hidden = n < 2;
      if (n > 1) q('[data-tw-many-t]').textContent = 'You chose ' + n + ' photos. This is the first. Pick a style here, then convert them all the same way.';
      say(''); note.textContent = '';
      try { work.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); } catch (e) { /* old engines */ }
      return preview(false);
    }, function (e) {
      drop.el.classList.remove('is-busy');
      showErr(e && e.message === 'engine' ? ['This tool did not load', 'Check your connection and choose the photo again.'] : ['This photo could not be opened', 'Try another picture, or save it as a JPG or PNG first.'], dropErr);
    });
  }

  /* ---------- the picture ---------- */
  function paint(im, size) {
    if (S.held) return;
    var w = size ? size[0] : im.width, hh = size ? size[1] : im.height, g;
    if (cv.width !== w || cv.height !== hh) { cv.width = w; cv.height = hh; }
    g = cv.getContext('2d');
    if (im.width === w && im.height === hh) { g.putImageData(im, 0, 0); return; }
    var t = document.createElement('canvas'); t.width = im.width; t.height = im.height; t.getContext('2d').putImageData(im, 0, 0);
    g.imageSmoothingQuality = 'high'; g.clearRect(0, 0, w, hh); g.drawImage(t, 0, 0, w, hh);
  }
  function preview(live) {
    if (!S.sess || !S.o) return Promise.resolve();
    var my = ++S.seq, t0 = Date.now(), th = !live && S.ui && S.ui.thumb();
    if (th) { var k0 = Math.min(1, 900 / Math.max(S.w, S.h)); paint(th, [Math.round(S.w * k0), Math.round(S.h * k0)]); }   /* the small picture at once, the real one follows */
    var job = S.sess.preview(S.o, { onRough: function (im, full) { if (my === S.seq) paint(im, full); } }).then(function (im) {
      if (my !== S.seq) return;
      S.last = im; S.ms = Date.now() - t0; paint(im);
      note.textContent = S.w.toLocaleString('en') + ' × ' + S.h.toLocaleString('en') + ' px. The download is made at full size.';
    }, function (e) { if (e && e.code !== 'cancelled' && my === S.seq) showErr(['That did not work', 'Try another style, or choose the photo again.']); });
    if (!live && LE.fb && LE.fb.stale) LE.fb.stale(cv, job);
    return job;
  }
  function hold(on) {
    if (!S.img || S.held === on) return;
    S.held = on; q('[data-tw-compare]').setAttribute('aria-pressed', on ? 'true' : 'false');
    if (on) { var g = cv.getContext('2d'); g.imageSmoothingQuality = 'high'; g.clearRect(0, 0, cv.width, cv.height); g.drawImage(S.img, 0, 0, cv.width, cv.height); }
    else if (S.last) paint(S.last);
  }
  var cmp = q('[data-tw-compare]');
  cmp.addEventListener('pointerdown', function (e) { e.preventDefault(); hold(true); });
  ['pointerup', 'pointercancel', 'pointerleave', 'blur'].forEach(function (ev) { cmp.addEventListener(ev, function () { hold(false); }); });
  cmp.addEventListener('keydown', function (e) { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); hold(true); } });
  cmp.addEventListener('keyup', function () { hold(false); });
  cmp.addEventListener('contextmenu', function (e) { e.preventDefault(); });

  /* ---------- full size ---------- */
  function setFmt(f) { S.fmt = f; [].forEach.call(q('[data-tw-fmt]').children, function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-fmt') === f ? 'true' : 'false'); }); }
  q('[data-tw-fmt]').addEventListener('click', function (e) { var b = e.target.closest('[data-fmt]'); if (b) setFmt(b.getAttribute('data-fmt')); });
  function nameOf(file, o) { return K.baseName((file && file.name) || 'photo') + '-' + o.style + '.' + S.fmt; }
  function full(sess, o, label) {     /* -> Promise of a Blob */
    S.busy = true; busy.hidden = false; q('[data-tw-stage]').textContent = label; var bar = busy.querySelector('i'); bar.style.width = '0%'; dlBtn.disabled = true;
    function end() { S.busy = false; busy.hidden = true; dlBtn.disabled = false; }
    return sess.render(o, { onProgress: function (p) { bar.style.width = Math.round(p * 100) + '%'; if (LE.fb && LE.fb.progress) LE.fb.progress(null, p); } }).then(function (c) {
      return new Promise(function (res, rej) {
        c.toBlob(function (b) { c.width = c.height = 1; end(); if (b) res(b); else rej(new Error('memory')); }, S.fmt === 'png' ? 'image/png' : 'image/jpeg', S.fmt === 'png' ? undefined : 0.92);
      });
    }, function (e) { end(); throw e; });
  }
  function failed(e) {
    if (e && e.code === 'cancelled') { say('Stopped.'); return; }
    showErr(['The full size could not be made', 'This device ran short of memory. Close other tabs and try again, or use a smaller photo.']);
  }
  function download() {
    if (!S.sess || S.busy) return Promise.resolve();
    hideErr(); var o = S.o, name = nameOf(S.file, o);
    return full(S.sess, o, 'Making the full size…').then(function (b) { K.save(b, name); say('Saved to Downloads: ' + name + ' (' + K.bytes(b.size) + ')'); return b; }, failed);
  }
  dlBtn.addEventListener('click', download);
  q('[data-tw-cancel]').addEventListener('click', function () { if (S.sess) S.sess.cancel(); if (S.run) S.run.stop = true; });
  /* several photos: the same style on each, one after another, so only one is in memory at a time */
  function all() {
    if (S.busy || S.files.length < 2) return Promise.resolve();
    hideErr(); var o = S.o, list = S.files.slice(), run = S.run = { stop: false }, done = 0;
    function next(i) {
      if (i >= list.length || run.stop) { say(run.stop ? 'Stopped after ' + done + ' of ' + list.length + '.' : 'Saved ' + done + ' pictures to Downloads.'); return; }
      var label = 'Photo ' + (i + 1) + ' of ' + list.length + '…';
      var get = list[i] === S.file ? Promise.resolve({ sess: S.sess, keep: true }) : load(list[i]);
      return get.then(function (r) {
        return full(r.sess, o, label).then(function (b) { K.save(b, nameOf(list[i], o)); done++; if (!r.keep) r.sess.close(); }, function (e) { if (!r.keep) r.sess.close(); if (e && e.code === 'cancelled') run.stop = true; });
      }, function () { /* a file that is not a picture is skipped */ }).then(function () { return next(i + 1); });
    }
    return Promise.resolve(next(0));
  }
  q('[data-tw-all]').addEventListener('click', all);
  q('[data-tw-new]').addEventListener('click', function () {
    if (S.busy) return;
    if (S.sess) S.sess.close(); S.sess = null; S.img = null; S.file = null; S.files = []; S.last = null; S.seq++;
    work.hidden = true; drop.el.hidden = false; say(''); drop.pick();
  });
  q('[data-tw-studio]').addEventListener('click', function () {
    if (!S.sess || S.busy) return;
    var o = S.o, name = nameOf(S.file, o), url = new URL(root.getAttribute('data-launch'), location.href);
    url.search = '';
    full(S.sess, o, 'Getting it ready for the studio…').then(function (b) { return K.handOff(b, { name: name, from: 'art-page' }); }).then(function () { location.href = url.href; }, failed);
  });

  root.classList.add('is-ready');
  K.busy('Photo to art', function () { return !!S.img; });
  window.LEArtPage = { open: openFile, download: download, all: all, hold: hold, state: function () { return { ready: !!S.last, busy: S.busy, w: S.w, h: S.h, options: S.o, ms: S.ms, files: S.files.length, fmt: S.fmt }; } };
})();
