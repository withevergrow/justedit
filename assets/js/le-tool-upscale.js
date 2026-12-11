/* JustEdit: the photo upscaler on its own page (/upscale-image/). The same engine as the studio's Upscale app
   (le-upscale.js, LE.upscale: AI detail with Real-ESRGAN, about 5 MB from Hugging Face first then this site, kept for
   offline use; or Standard, with no download), loaded only when a photo is chosen. The download rules are the studio's:
   nothing is fetched before the Upscale button is pressed, and the button names the size of a download first.
   "Open in Design Studio" hands the enlarged photo (or the original, before upscaling) to the studio (see le-studio.js
   boot). The original photo is never changed and nothing is uploaded. */
(function () {
  'use strict';
  var root = document.querySelector('[data-tw="upscale"]');
  var K = window.LETW;
  if (!root || !K) return;
  var app = root.querySelector('[data-tw-app]');
  var h = K.h, LE = window.LE = window.LE || {};
  var S = { file: null, img: null, w: 0, h: 0, factor: 2, method: 'auto', status: null, lim: null, busy: false, ac: null, out: null, res: null, alpha: false, zoom: false };
  function px(w, hh) { return w.toLocaleString('en') + ' × ' + hh.toLocaleString('en') + ' px'; }
  function mb(n) { return n >= 1e6 ? Math.round(n / 1e5) / 10 + ' MB' : Math.max(1, Math.round(n / 1e3)) + ' KB'; }
  function took(sec) { return sec < 10 ? 'a few seconds' : sec < 60 ? 'about ' + Math.round(sec / 10) * 10 + ' seconds' : 'about ' + Math.round(sec / 60) + ' minute' + (Math.round(sec / 60) === 1 ? '' : 's'); }

  app.innerHTML = '';
  var ui = h('<div class="tw-rm"></div>');
  app.appendChild(ui);
  var drop = K.drop({ title: 'Drop a photo here', sub: 'JPG, PNG, WebP or HEIC. Or paste one. It stays on this device.', button: 'Choose a photo', accept: 'image/*,.heic,.heif', paste: true,
    samples: [{ src: 'assets/photos/stock/portrait-lifestyle/portrait-lifestyle-001-t.webp', alt: 'a small portrait' }, { src: 'assets/photos/stock/product-tech/product-tech-001-t.webp', alt: 'a small product photo' }, { src: 'assets/photos/stock/pets/pets-002-t.webp', alt: 'a small photo of a cat' }],
    onFiles: function (fs) { openFile(fs[0]); } });
  ui.appendChild(drop.el);
  var dropErr = h('<div class="tw-err" role="alert" hidden></div>');
  ui.appendChild(dropErr);

  var work = h('<div class="tw-work" hidden>' +
    '<div class="tw-view-col"><div class="tw-view" data-tw-view><canvas aria-label="Your photo" role="img"></canvas>' +
      '<div class="tw-busy" data-tw-busy hidden><p data-tw-stage>Getting ready…</p><div class="tw-meter is-wait"><i></i></div><button type="button" class="btn btn-sm" data-tw-cancel>Cancel</button></div>' +
      '<button type="button" class="tw-chip tw-compare" data-tw-compare hidden>Hold to see the original</button>' +
      '<button type="button" class="tw-chip tw-zoom" data-tw-zoom aria-pressed="false">Zoom in</button></div></div>' +
    '<div class="tw-tools">' +
      '<div class="tw-err" data-tw-err hidden role="alert"></div>' +
      '<div class="tw-sec"><h3 class="tw-sec-h">Make it</h3><div class="tw-seg" role="group" aria-label="How much bigger" data-tw-factor>' +
        '<button type="button" data-factor="2" aria-pressed="true">2× bigger</button><button type="button" data-factor="4" aria-pressed="false">4× bigger</button></div>' +
        '<p class="tw-dims" data-tw-dims aria-live="polite"></p></div>' +
      '<div class="tw-sec"><h3 class="tw-sec-h">Method</h3><div class="tw-models" role="radiogroup" aria-label="Method">' +
        '<label class="tw-model" data-tw-m="ai"><input type="radio" name="tw-up-method" value="auto" checked><b>AI detail</b><small data-tw-ai>Checking this device…</small></label>' +
        '<label class="tw-model" data-tw-m="classic"><input type="radio" name="tw-up-method" value="classic"><b>Standard</b><small>Smooth enlargement with a light sharpen. Adds no new detail. Instant, nothing to download.</small></label></div></div>' +
      '<div class="tw-sec"><div class="tw-actions"><button type="button" class="btn btn-gold" data-tw-go>Upscale 2×</button><button type="button" class="btn" data-tw-dl hidden>Download</button><button type="button" class="btn" data-tw-new>Another photo</button></div>' +
        '<p class="tw-status" data-tw-status role="status" aria-live="polite"></p></div>' +
      '<div class="tw-studio"><button type="button" class="btn btn-lg tw-open" data-tw-studio><span>Open in Design Studio</span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg></button><p data-tw-studio-note>Takes this photo along. Crop it, retouch it, remove the background, or add text.</p></div>' +
    '</div></div>');
  ui.appendChild(work);
  function q(s) { return work.querySelector(s); }
  var view = q('[data-tw-view]'), cv = view.querySelector('canvas'), busy = q('[data-tw-busy]'), status = q('[data-tw-status]'), goBtn = q('[data-tw-go]'), dlBtn = q('[data-tw-dl]'), cmp = q('[data-tw-compare]'), zoomBtn = q('[data-tw-zoom]');
  function say(t) { status.textContent = t; }
  function showErr(t, where) { var b = where || q('[data-tw-err]'); b.innerHTML = '<b></b><span></span>'; b.querySelector('b').textContent = t[0]; b.querySelector('span').textContent = t[1]; b.hidden = false; }
  function hideErr() { q('[data-tw-err]').hidden = true; dropErr.hidden = true; }

  /* ---------- Opening a photo ---------- */
  function decode(file) {
    if (window.createImageBitmap) return createImageBitmap(file, { imageOrientation: 'from-image' }).catch(function () { return createImageBitmap(file); }).catch(imgEl);
    return imgEl();
    function imgEl() {
      return new Promise(function (res, rej) { var u = URL.createObjectURL(file), im = new Image(); im.onload = function () { res(im); }; im.onerror = function () { URL.revokeObjectURL(u); rej(new Error('decode')); }; im.src = u; });
    }
  }
  function hasAlpha(c) {
    try {
      var t = document.createElement('canvas'), k = Math.min(1, 256 / Math.max(c.width, c.height));
      t.width = Math.max(1, Math.round(c.width * k)); t.height = Math.max(1, Math.round(c.height * k));
      var x = t.getContext('2d'); x.drawImage(c, 0, 0, t.width, t.height);
      var d = x.getImageData(0, 0, t.width, t.height).data;
      for (var i = 3; i < d.length; i += 4) if (d[i] < 250) return true;
    } catch (e) { /* assume opaque */ }
    return false;
  }
  function engine() {
    if (LE.upscale) return Promise.resolve(LE.upscale);
    return K.load('assets/js/le-upscale.js').then(function () { if (!LE.upscale) throw new Error('engine'); return LE.upscale; });
  }
  function openFile(file) {
    if (!file || S.busy) return;
    hideErr();
    if (!/^image\//.test(file.type || '') && !/\.(heic|heif|jpe?g|png|webp|avif|gif|bmp)$/i.test(file.name || '')) { showErr(['That is not a photo', 'Choose a JPG, PNG, WebP or HEIC picture.'], dropErr); return; }
    var heic = /\.(heic|heif)$/i.test(file.name || '') || /hei[cf]/.test(file.type || '');
    var get = decode(file).catch(function () {
      if (!heic) throw new Error('decode');
      return K.load('assets/js/le-heic.js').then(function () { return LE.heic && LE.heic.toBlob ? LE.heic.toBlob(file) : Promise.reject(new Error('decode')); }).then(function (b) { file = new File([b], (file.name || 'photo').replace(/\.hei[cf]$/i, '.jpg'), { type: b.type || 'image/jpeg' }); return decode(file); });
    });
    return get.then(function (img) {
      var w = img.width || img.naturalWidth, hh = img.height || img.naturalHeight;
      if (!w || !hh) throw new Error('decode');
      var full = document.createElement('canvas'); full.width = w; full.height = hh;
      full.getContext('2d').drawImage(img, 0, 0);
      if (img.close) img.close();
      S.file = file; S.img = full; S.w = w; S.h = hh; S.out = null; S.res = null; S.lim = null; S.zoom = false;
      S.alpha = !/jpe?g$/i.test(file.type || '') && hasAlpha(full);
      drop.el.hidden = true; work.hidden = false;
      sync(); draw(); say('');
      try { work.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); } catch (e) { /* old engines */ }
      /* The engine's own small script; the model and the AI engine wait for the Upscale button. */
      return engine().then(function (U) {
        S.lim = U.limits(S.w, S.h);
        if (!S.lim[S.factor].ok && S.lim[2].ok) S.factor = 2;
        sync();
        return U.status().then(function (s) { S.status = s; sync(); }, function () {});
      }, function () { showErr(['The upscaler did not load', 'Check your connection and choose the photo again.']); });
    }, function () { showErr(['This photo could not be opened', 'Try another picture, or save it as a JPG or PNG first.'], dropErr); });
  }

  /* ---------- Choices (the same words and rules as the studio's Upscale app) ---------- */
  function aiState() {
    var s = S.status, U = LE.upscale;
    if (!s || !U) return { ok: true, text: 'Checking this device…' };
    if (s.ai !== 'ready' && s.ai !== 'download') return { ok: false, text: (s.reasons && s.reasons[0]) || 'Cannot run here.' };
    if (S.w * S.h > U.aiMaxPixels(s.ep)) return { ok: false, text: 'This photo is ' + Math.round(S.w * S.h / 1e5) / 10 + ' megapixels. The AI method takes up to ' + U.aiMaxPixels(s.ep) / 1e6 + '. Use Standard, or crop it first.' };
    var long = S.w * S.h > U.aiAutoPixels(s.ep);
    var where = s.ep === 'webgpu' ? 'on the graphics card' : 'on the processor', t = ' This photo takes ' + took(U.estimate(S.w, S.h, s.ep)) + '.' + (long ? ' Experimental at this size.' : '');
    if (s.ai === 'ready') return { ok: true, long: long, text: 'Rebuilds fine texture and cleans up blur. Ready. Runs offline ' + where + '.' + t };
    return { ok: true, long: long, text: 'Rebuilds fine texture and cleans up blur. Downloads ' + mb(s.modelBytes || s.downloadBytes) + ' once from ' + (s.source || 'this site') + (s.engineBytes ? ' (and the ' + mb(s.engineBytes) + ' AI engine from this site)' : '') + ', then works offline. Runs ' + where + '.' + t };
  }
  function sync() {
    var ai = aiState(), aiRow = q('[data-tw-m="ai"]'), aiIn = aiRow.querySelector('input'), stdIn = q('[data-tw-m="classic"] input');
    /* A photo larger than the AI method picks on its own: Standard is selected, AI is one tap away. */
    if (ai.long) { if (S.method === 'auto') S.method = 'classic'; } else if (S.method === 'ai') S.method = 'auto';
    if (!ai.ok && S.method !== 'classic') S.method = 'classic';
    q('[data-tw-ai]').textContent = ai.text;
    aiRow.classList.toggle('is-off', !ai.ok); aiIn.disabled = !ai.ok || S.busy; stdIn.disabled = S.busy;
    aiIn.checked = S.method !== 'classic'; stdIn.checked = S.method === 'classic';
    [].forEach.call(q('[data-tw-factor]').children, function (b) {
      var f = +b.getAttribute('data-factor');
      b.setAttribute('aria-pressed', String(f === S.factor));
      b.disabled = S.busy || !!(S.lim && !S.lim[f].ok);
    });
    var L = S.lim && S.lim[S.factor], dims = px(S.w, S.h) + ' now. ' + S.factor + '× makes it ' + px(S.w * S.factor, S.h * S.factor) + '.';
    if (S.lim) [2, 4].forEach(function (f) { if (!S.lim[f].ok) dims += ' ' + f + '×: ' + S.lim[f].why; });
    q('[data-tw-dims]').textContent = dims;
    var s = S.status;
    goBtn.textContent = S.out ? 'Upscale again' : 'Upscale ' + S.factor + '×' + (S.method !== 'classic' && s && s.ai === 'download' ? ' (download ' + mb(s.downloadBytes) + ')' : '');
    goBtn.disabled = S.busy || !!(L && !L.ok);
    goBtn.hidden = !!S.out;
    dlBtn.hidden = !S.out; dlBtn.classList.toggle('btn-gold', !!S.out);
    if (S.out) dlBtn.textContent = 'Download ' + (S.alpha ? 'PNG' : 'JPG');
    cmp.hidden = !S.out;
    zoomBtn.textContent = S.zoom ? 'Show it all' : 'Zoom in'; zoomBtn.setAttribute('aria-pressed', String(S.zoom));
    q('[data-tw-studio-note]').textContent = S.out ? 'Takes the enlarged photo along. Crop it, retouch it, remove the background, or add text.' : 'Takes this photo along. Crop it, retouch it, remove the background, or add text.';
  }
  function reset() { if (S.out) { S.out = null; S.res = null; say('Changed. Press Upscale to make a new one.'); } sync(); draw(); }
  q('[data-tw-factor]').addEventListener('click', function (e) { var b = e.target.closest('button'); if (!b || b.disabled || S.busy) return; var f = +b.getAttribute('data-factor'); if (f === S.factor) return; S.factor = f; reset(); });
  [].forEach.call(work.querySelectorAll('input[name="tw-up-method"]'), function (i) { i.addEventListener('change', function () { if (!i.checked || S.busy) return; S.method = i.value === 'classic' ? 'classic' : aiState().long ? 'ai' : 'auto'; reset(); }); });

  /* ---------- Drawing: the result (or the photo), fitted or at full detail around the centre ---------- */
  var show = { original: false }, drawQ = 0;
  function draw() {
    if (!S.img) return;
    cancelAnimationFrame(drawQ);
    drawQ = requestAnimationFrame(function () {
      var src = S.out && !show.original ? S.out : S.img;
      var W = S.out ? S.out.width : S.w, H = S.out ? S.out.height : S.h;
      var box = view.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1);
      var maxW = Math.max(200, box.width), maxH = Math.max(200, Math.min(window.innerHeight * 0.7, 900));
      var k = Math.min(maxW / W, maxH / H, Math.max(1, 480 / Math.max(W, H)));
      var cw = Math.max(1, Math.round(W * k)), ch = Math.max(1, Math.round(H * k));
      cv.style.width = cw + 'px'; cv.style.height = ch + 'px';
      cv.width = Math.round(cw * dpr); cv.height = Math.round(ch * dpr);
      var x = cv.getContext('2d'), r = src.width / W;
      x.imageSmoothingQuality = 'high';
      /* Zoomed: one picture dot of the result for each screen dot, around the centre; the original is stretched to match. */
      var sw = S.zoom ? Math.min(W, cw) : W, sh = S.zoom ? Math.min(H, ch) : H, sx = (W - sw) / 2, sy = (H - sh) / 2;
      x.clearRect(0, 0, cv.width, cv.height);
      x.drawImage(src, sx * r, sy * r, sw * r, sh * r, 0, 0, cv.width, cv.height);
      view.classList.toggle('is-checker', S.alpha);
      cv.setAttribute('aria-label', S.out && !show.original ? 'Your photo, enlarged' : 'Your photo');
    });
  }
  if ('ResizeObserver' in window) new ResizeObserver(function () { draw(); }).observe(view);
  zoomBtn.addEventListener('click', function () { S.zoom = !S.zoom; sync(); draw(); });
  function hold(on) { show.original = on; cmp.setAttribute('aria-pressed', String(on)); draw(); }
  cmp.addEventListener('pointerdown', function (e) { e.preventDefault(); hold(true); });
  ['pointerup', 'pointerleave', 'pointercancel'].forEach(function (t) { cmp.addEventListener(t, function () { if (show.original) hold(false); }); });
  cmp.addEventListener('keydown', function (e) { if ((e.key === ' ' || e.key === 'Enter') && !show.original) { e.preventDefault(); hold(true); } });
  cmp.addEventListener('keyup', function (e) { if (e.key === ' ' || e.key === 'Enter') hold(false); });

  /* ---------- Upscaling ---------- */
  function setStage(t, f) {
    q('[data-tw-stage]').textContent = t;
    if (LE.fb && LE.fb.think && !busy.querySelector('.tw-orb')) { var orb = h('<span class="tw-orb"></span>'); LE.fb.think(busy.insertBefore(orb, busy.firstChild), '', 28); }   /* the thinking orb (docs/FEEDBACK.md) */
    var m = busy.querySelector('.tw-meter');
    m.classList.toggle('is-wait', f == null);
    m.querySelector('i').style.width = f == null ? '' : Math.round(f * 100) + '%';
  }
  /* Under the message: the way on. Both methods stay where they were. */
  function ways(list) {
    var b = q('[data-tw-err]'), row = h('<div class="tw-err-act"></div>');
    list.forEach(function (x) { var t = h('<button type="button" class="btn btn-sm"></button>'); t.textContent = x[0]; t.onclick = x[1]; row.appendChild(t); });
    b.appendChild(row);
  }
  function run(how) {
    var method = typeof how === 'string' ? how : S.method;
    if (!S.img || S.busy) return Promise.resolve();
    hideErr(); say('');
    S.busy = true; S.ac = new AbortController(); S.out = null; S.res = null;
    busy.hidden = false; setStage('Getting ready…', null);
    /* on a phone the button can be a screen below the photo: bring the photo, which shows the progress, into view */
    if (view.getBoundingClientRect().bottom < 240 && view.scrollIntoView) view.scrollIntoView({ block: 'center', behavior: window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    sync(); draw();
    var img = S.img, factor = S.factor, job = engine().then(function (U) {
      return U.run(img, { factor: factor, method: method, signal: S.ac.signal, onProgress: function (p) {
        var f = Math.max(0, Math.min(1, p.fraction || 0));
        if (p.stage === 'download') setStage('Downloading the AI model, once only… ' + mb(p.loaded || 0) + ' of ' + mb(p.total || 0), p.total ? (p.loaded || 0) / p.total : null);
        else if (p.stage === 'start') setStage('Starting the AI engine…', null);
        else if (p.stage === 'upscale') setStage((p.tiles ? 'Adding detail… ' : 'Enlarging… ') + Math.round(f * 100) + '%', f);
      } });
    }).then(function (r) {
      S.busy = false; busy.hidden = true;
      if (img !== S.img) return;
      S.out = r.canvas; S.res = { method: r.method, ep: r.ep, ms: r.ms, note: r.note || '', factor: factor };
      sync(); draw();
      say(px(r.canvas.width, r.canvas.height) + '. ' + (r.method === 'ai' ? 'AI detail on the ' + (r.ep === 'webgpu' ? 'graphics card' : 'processor') : 'Standard') + ', ' + (r.ms / 1000).toFixed(1) + ' s.' + (r.note ? ' ' + r.note : ''));
      if (r.aiFailed) { showErr(['Standard was used', r.note]); ways([['Try AI detail again', function () { run(); }], ['Keep this one', hideErr]]); }
      if (LE.upscale) LE.upscale.status().then(function (s) { S.status = s; sync(); }, function () {});
      try { dlBtn.focus({ preventScroll: true }); } catch (e) { /* fine */ }
    }, function (e) {
      S.busy = false; busy.hidden = true; sync(); draw();
      if (e && (e.code === 'cancelled' || e.name === 'AbortError')) { say('Cancelled. Nothing changed.'); return; }
      var ai = method !== 'classic';
      showErr([ai ? 'AI detail did not finish' : 'The upscale did not finish', (e && e.code === 'memory' ? 'It ran out of memory on this photo.' : (e && e.code && e.message) || 'It stopped before it finished.') + ' Nothing was changed.']);
      ways([['Try again', function () { run(method); }]].concat(ai ? [['Use Standard', function () { run('classic'); }]] : [], [['Cancel', hideErr]]));
      if (LE.upscale) LE.upscale.status().then(function (s) { S.status = s; sync(); }, function () {});
    });
    return LE.fb ? LE.fb.stale(cv, job) : job;
  }
  goBtn.addEventListener('click', run);
  q('[data-tw-cancel]').addEventListener('click', function () { if (S.ac) S.ac.abort(); });

  /* ---------- Out ---------- */
  function blobOf(c) { return new Promise(function (res) { c.toBlob(res, S.alpha ? 'image/png' : 'image/jpeg', S.alpha ? undefined : 0.95); }); }
  function outName() { return K.baseName(S.file && S.file.name) + '-' + ((S.res && S.res.factor) || S.factor) + 'x.' + (S.alpha ? 'png' : 'jpg'); }
  dlBtn.addEventListener('click', function () {
    if (!S.out) { say('Upscale the photo first.'); return; }
    var name = outName();
    blobOf(S.out).then(function (b) {
      if (!b) { say('That picture could not be made. Try 2× instead.'); return; }
      K.save(b, name); say('Saved to Downloads: ' + name + ' (' + K.bytes(b.size) + ')');
    });
  });
  q('[data-tw-new]').addEventListener('click', function () { if (S.ac) S.ac.abort(); S.img = null; S.out = null; S.res = null; S.file = null; work.hidden = true; drop.el.hidden = false; say(''); drop.pick(); });
  var studioBtn = q('[data-tw-studio]');
  function studioUrl() { return new URL(root.getAttribute('data-launch') || '../studio/?tool=upscale', location.href).href; }
  studioBtn.addEventListener('click', function () {
    if (!S.img || S.busy || studioBtn.getAttribute('aria-busy') === 'true') return;
    studioBtn.setAttribute('aria-busy', 'true');
    var name = S.out ? outName() : (S.file && S.file.name) || 'photo.jpg';
    var photo = S.out ? blobOf(S.out) : S.file && S.file.size < 60e6 ? Promise.resolve(S.file) : blobOf(S.img);
    photo.then(function (b) {
      if (!b) throw new Error('blob');
      return K.handOff(b, { name: name, from: 'upscale-page' });
    }).then(function () { location.href = studioUrl(); }, function () {
      studioBtn.removeAttribute('aria-busy');
      say('This browser could not pass the photo to the studio. Opening the studio instead; choose the photo there.');
      setTimeout(function () { location.href = studioUrl(); }, 1400);
    });
  });

  root.classList.add('is-ready');
  /* A photo on the page is work: a site update waits rather than reloading it away. */
  K.busy('Photo upscaler', function () { return !!S.img; });
  /* For tests and agents. */
  window.LEUpscalePage = { open: openFile, run: run, studioUrl: studioUrl,
    setFactor: function (f) { S.factor = f === 4 ? 4 : 2; reset(); }, setMethod: function (m) { S.method = m === 'classic' ? 'classic' : 'auto'; reset(); },
    state: function () { return { photo: !!S.img, w: S.w, h: S.h, factor: S.factor, method: S.method, busy: S.busy, done: !!S.out, outW: S.out ? S.out.width : 0, outH: S.out ? S.out.height : 0, used: S.res ? S.res.method : null, ai: S.status ? S.status.ai : null, zoom: S.zoom }; } };
})();
