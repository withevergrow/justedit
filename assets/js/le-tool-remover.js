/* JustEdit: the background remover on its own page (/background-remover/). The same engine as the studio
   (le-bgremove.js, LE.bgRemove: its models, the on-demand download from Hugging Face first then this site, the device
   checks), loaded only when a photo is chosen. Touch-ups: a brush to erase or bring back parts, soft edges, a backdrop
   (none, a colour or the photo blurred). Download a PNG (or a JPG with a backdrop). "Open in Design Studio" hands the
   photo and its mask to the studio (meta.cutout, see le-studio.js boot), which opens it cut out, with every studio
   touch-up tool on that mask. The original photo is never changed and nothing is uploaded. */
(function () {
  'use strict';
  var root = document.querySelector('[data-tw="remover"]');
  var K = window.LETW;
  if (!root || !K) return;
  var app = root.querySelector('[data-tw-app]');
  var h = K.h, LE = window.LE = window.LE || {};
  var MAXWORK = 2048, MAXOUT = 8192, LARGE_MB = 20;
  /* A phone or tablet (iOS above all) has one hard limit this page must stay under: a canvas of more than about 16.7
     megapixels comes out blank, and all canvases together get a few hundred megabytes. A 48 megapixel photo is kept at
     16 there (9 on the small, older iPhones), every helper canvas is handed back as soon as it has been used, and undo
     keeps the mask's one channel, not four. */
  var MOBILE = (function () {
    try {
      var ua = navigator.userAgent || '', ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
      var side = Math.min(screen.width, screen.height), coarse = window.matchMedia('(pointer: coarse)').matches;
      if (!(ios || (coarse && side < 600) || (/Android/.test(ua) && navigator.maxTouchPoints > 0))) return 0;
      return ios && /iPhone|iPod/.test(ua) && side <= 375 && (window.devicePixelRatio || 1) <= 2 ? 9e6 : 16e6;
    } catch (e) { return 0; }
  })();
  function free(c) { try { if (c && c.getContext) { c.width = 0; c.height = 0; } } catch (e) { /* gone */ } }
  var BACKS = [['none', 'No background'], ['#FFFFFF', 'White'], ['#111113', 'Black'], ['#F5E6D3', 'Cream'], ['#DCEBFF', 'Pale blue'], ['#FFD9E2', 'Pink'], ['#D9F2E1', 'Mint'], ['blur', 'The photo, blurred']];
  var S = { file: null, img: null, w: 0, h: 0, mask: null, model: null, bg: 'none', feather: 0, tool: null, size: 40, undo: [], redo: [], ac: null, busy: false };

  var ERR = {
    'no-subject': ['No clear subject found', 'This works best with one person, pet or object that stands out. Nothing was changed. Try More detail, or open it in the Design Studio to cut it out by hand.'],
    memory: ['Not enough memory', '% ran out of memory on this photo. Nothing was changed. Try again runs it at a smaller working size.'],
    background: ['It stopped when you left', '% stops when this page is not in front, so your photo stays safe. Nothing was changed. You can try again.'],
    lost: ['The graphics card stopped', '% lost the graphics card before it finished. Nothing was changed.'],
    timeout: ['It took too long', '% did not finish in time. Nothing was changed.'],
    crash: ['It stopped last time. Try again?', '% stopped before it finished last time. Nothing has started.'],
    offline: ['You are offline', 'The background remover has not been downloaded on this device yet. Connect once to download it; after that it works offline.'],
    download: ['Download did not finish', '% could not be downloaded. Nothing was changed. Check your connection and try again.'],
    quota: ['Not enough free space', 'This download needs more free space than this device has. Free up some space, or choose Quick, which is small.'],
    unsupported: ['Not supported in this browser', 'This browser cannot run the background remover. A current Chrome, Edge, Safari or Firefox can.'],
    engine: ['The cut-out stopped', '% stopped before it finished. Nothing was changed.']
  };

  /* ---------- Start: the drop zone ---------- */
  app.innerHTML = '';
  var ui = h('<div class="tw-rm"></div>');
  app.appendChild(ui);
  var drop = K.drop({ title: 'Drop a photo here', sub: 'JPG, PNG, WebP or HEIC. Or paste one. It stays on this device.', button: 'Choose a photo', accept: 'image/*,.heic,.heif', paste: true,
    samples: [{ src: 'assets/photos/stock/portrait-lifestyle/portrait-lifestyle-001.webp', thumb: 'assets/photos/stock/portrait-lifestyle/portrait-lifestyle-001-t.webp', alt: 'a portrait' }, { src: 'assets/photos/stock/product-tech/product-tech-001.webp', thumb: 'assets/photos/stock/product-tech/product-tech-001-t.webp', alt: 'a product' }, { src: 'assets/photos/stock/pets/pets-002.webp', thumb: 'assets/photos/stock/pets/pets-002-t.webp', alt: 'a cat' }],
    onFiles: function (fs) { openFile(fs[0]); } });
  ui.appendChild(drop.el);

  var work = h('<div class="tw-work" hidden>' +
    '<div class="tw-view-col"><div class="tw-view is-checker" data-tw-view><canvas aria-label="Your photo with the background removed" role="img"></canvas><span class="tw-cursor" aria-hidden="true"></span>' +
      '<div class="tw-busy" data-tw-busy hidden><p data-tw-stage>Getting ready…</p><div class="tw-meter is-wait"><i></i></div><button type="button" class="btn btn-sm" data-tw-cancel>Cancel</button></div>' +
      '<button type="button" class="tw-chip tw-compare" data-tw-compare>Hold to see the original</button></div></div>' +
    '<div class="tw-tools">' +
      '<div class="tw-err" data-tw-err hidden role="alert"></div>' +
      '<div class="tw-sec"><h3 class="tw-sec-h">Background</h3><div class="tw-bgs" data-tw-bgs role="group" aria-label="Background"></div></div>' +
      '<div class="tw-sec"><h3 class="tw-sec-h">Touch up</h3><div class="tw-seg" role="group" aria-label="Brush" data-tw-brush>' +
        '<button type="button" data-tool="" aria-pressed="true">Look</button><button type="button" data-tool="erase" aria-pressed="false">Erase</button><button type="button" data-tool="keep" aria-pressed="false">Bring back</button></div>' +
        '<label class="tw-range tw-range-sm" data-tw-sizerow hidden><span>Brush size</span><input type="range" min="4" max="200" value="40" data-tw-size aria-label="Brush size"><output data-tw-sizeout>40</output></label>' +
        '<label class="tw-range tw-range-sm"><span>Soft edges</span><input type="range" min="0" max="30" value="0" data-tw-feather aria-label="Soft edges"><output data-tw-featherout>0</output></label>' +
        '<div class="tw-row"><button type="button" class="btn btn-sm" data-tw-undo disabled>Undo</button><button type="button" class="btn btn-sm" data-tw-redo disabled>Redo</button></div>' +
        '<p class="tw-note">Drag on the photo to erase or bring back parts. Hair, outlines, precise tools and a colour picker for plain backgrounds are in the Design Studio.</p></div>' +
      '<details class="tw-sec tw-fold" data-tw-qual><summary>Quality</summary><div class="tw-models" data-tw-models role="radiogroup" aria-label="Quality"></div><div class="tw-ask" data-tw-ask hidden></div></details>' +
      '<div class="tw-sec"><div class="tw-actions"><button type="button" class="btn btn-gold" data-tw-png>Download PNG</button><button type="button" class="btn" data-tw-new>Another photo</button></div>' +
        '<p class="tw-status" data-tw-status role="status" aria-live="polite"></p></div>' +
      '<div class="tw-studio"><button type="button" class="btn btn-lg tw-open" data-tw-studio><span>Open in Design Studio</span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg></button><p>Keeps this cut-out. Add text, a new background, shadows and more, with every touch-up tool.</p></div>' +
    '</div></div>');
  ui.appendChild(work);
  function q(s) { return work.querySelector(s); }
  var view = q('[data-tw-view]'), cv = view.querySelector('canvas'), cursor = view.querySelector('.tw-cursor'), busy = q('[data-tw-busy]'), status = q('[data-tw-status]');

  /* ---------- Opening a photo ---------- */
  function decode(file) {
    if (window.createImageBitmap) return createImageBitmap(file, { imageOrientation: 'from-image' }).catch(function () { return createImageBitmap(file); }).catch(imgEl);
    return imgEl();
    function imgEl() {
      return new Promise(function (res, rej) { var u = URL.createObjectURL(file), im = new Image(); im.onload = function () { im.leUrl = u; res(im); }; im.onerror = function () { URL.revokeObjectURL(u); rej(new Error('decode')); }; im.src = u; });
    }
  }
  function openFile(file) {
    if (!file || S.busy) return;
    if (!/^image\//.test(file.type || '') && !/\.(heic|heif|jpe?g|png|webp|avif|gif|bmp)$/i.test(file.name || '')) { showErr(['That is not a photo', 'Choose a JPG, PNG, WebP or HEIC picture.']); return; }
    var heic = /\.(heic|heif)$/i.test(file.name || '') || /hei[cf]/.test(file.type || '');
    var get = decode(file).catch(function () {
      if (!heic) throw new Error('decode');
      return K.load('assets/js/le-heic.js').then(function () { return LE.heic && LE.heic.toBlob ? LE.heic.toBlob(file) : Promise.reject(new Error('decode')); }).then(function (b) { file = new File([b], (file.name || 'photo').replace(/\.hei[cf]$/i, '.jpg'), { type: b.type || 'image/jpeg' }); return decode(file); });
    });
    get.then(function (img) {
      var w = img.width || img.naturalWidth, hh = img.height || img.naturalHeight;
      if (!w || !hh) throw new Error('decode');
      var k = Math.min(1, MAXOUT / Math.max(w, hh), MOBILE ? Math.sqrt(MOBILE / (w * hh)) : 1);
      var full = document.createElement('canvas'); full.width = Math.round(w * k); full.height = Math.round(hh * k);
      var fx = full.getContext('2d');
      if (k < 1) fx.imageSmoothingQuality = 'high';
      fx.drawImage(img, 0, 0, full.width, full.height);
      /* the decoded photo is in the canvas now: its other copy, and the last photo's canvases, leave memory at once */
      if (img.close) img.close();
      if (img.leUrl) { URL.revokeObjectURL(img.leUrl); img.removeAttribute('src'); }
      if (S.img !== full) free(S.img);
      free(S.mask);
      S.file = file; S.img = full; S.w = full.width; S.h = full.height; S.mask = null; S.undo = []; S.redo = [];
      drop.el.hidden = true; work.hidden = false; hideErr();
      setTool(''); draw(); cut();
      try { work.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); } catch (e) { /* old engines */ }
    }).catch(function () { showErr(['This photo could not be opened', 'Try another picture, or save it as a JPG or PNG first.']); });
  }

  /* ---------- The engine ---------- */
  function engine() {
    /* bg.ready: a run that ended the tab last time has been noted, before anything is picked or started */
    var noted = function (bg) { return Promise.resolve(bg.ready).then(function () { return bg; }, function () { return bg; }); };
    if (LE.bgRemove && LE.bgRemove.shared) return noted(LE.bgRemove);
    return K.load('assets/js/le-bgremove.js').then(function () { if (!LE.bgRemove) throw coded('engine'); return noted(LE.bgRemove); });
  }
  function coded(c) { var e = new Error(c); e.code = c; return e; }
  function choices(bg) { return bg.models().filter(function (m) { return m.listed && m.tier === 'standard'; }); }
  function pickModel(bg) {
    var list = choices(bg), past = function (id) { return bg.past ? bg.past(id).failed : false; };
    if (S.model && list.some(function (m) { return m.id === S.model; })) return Promise.resolve(S.model);
    return Promise.all(list.map(function (m) { return bg.isCached(m.id).then(function (c) { return c ? m.id : null; }, function () { return null; }); })).then(function (have) {
      var cached = have.filter(function (id) { return id && !past(id); });   /* what did not finish last time is never started by itself */
      var rec = bg.recommend ? bg.recommend({ people: false, cached: cached }) : null;
      /* Quietly only what is small or already here; anything larger waits for a tap. */
      var m = bg.model(rec);
      if (rec && !past(rec) && (cached.indexOf(rec) >= 0 || (m && m.downloadMB < LARGE_MB))) return rec;
      return cached[0] || 'u2netp';
    });
  }
  function drawModels(bg) {
    var box = q('[data-tw-models]');
    box.innerHTML = '';
    choices(bg).forEach(function (m) {
      var row = h('<label class="tw-model"><input type="radio" name="tw-model"><b></b><small></small></label>');
      var inp = row.querySelector('input');
      inp.value = m.id; inp.checked = m.id === S.model;
      row.querySelector('b').textContent = m.label;
      var p = bg.past ? bg.past(m.id) : {}, was = p.failed ? (p.crashed ? 'It stopped last time. You can try again. ' : 'Didn\u2019t finish last time. You can try again. ') : '';
      row.querySelector('small').textContent = was + (m.bestFor || '') + ' About ' + m.downloadMB + ' MB, once.';
      bg.isCached(m.id).then(function (c) { if (c) row.querySelector('small').textContent = was + (m.bestFor || '') + ' On this device.'; }, function () {});
      inp.addEventListener('change', function () { if (inp.checked && m.id !== S.model) { S.model = m.id; cut(m.id); } });
      box.appendChild(row);
    });
    box.appendChild(h('<p class="tw-note">The first use also downloads the AI engine (2 MB), once. Larger options for hair and busy photos run in the Design Studio. They need a graphics card this browser can use.</p>'));
  }
  /* Large downloads ask first, with the size. */
  function ask(m) {
    var box = q('[data-tw-ask]');
    return new Promise(function (res) {
      box.innerHTML = '';
      box.appendChild(h('<p><b>' + K.esc(m.label) + '</b> downloads about ' + m.downloadMB + ' MB once, then works offline.</p>'));
      var row = h('<div></div>'), yes = h('<button type="button" class="btn btn-gold btn-sm">Download and remove</button>'), no = h('<button type="button" class="btn btn-sm">Not now</button>');
      yes.onclick = function () { box.hidden = true; res(true); };
      no.onclick = function () { box.hidden = true; res(false); };
      row.appendChild(yes); row.appendChild(no); box.appendChild(row);
      box.hidden = false; q('[data-tw-qual]').open = true;
      try { yes.focus({ preventScroll: true }); } catch (e) { /* fine */ }
    });
  }
  /* o: { again: the person chose this knowing it stopped, maxSide: a smaller working size, instead: what Quick stands in for } */
  function cut(modelId, o) {
    if (!S.img || S.busy) return;
    o = o || {};
    hideErr();
    engine().then(function (bg) {
      return (modelId ? Promise.resolve(modelId) : pickModel(bg)).then(function (id) {
        S.model = id; drawModels(bg);
        var m = bg.model(id);
        if (!o.again && bg.past && bg.past(id).crashed) { fail(coded('crash')); return null; }
        return bg.isCached(id).then(function (have) {
          if (have || !m || m.downloadMB < LARGE_MB) return true;
          return ask(m);
        }).then(function (go) {
          if (!go) { say('Not downloaded. Nothing changed.'); return null; }
          return run(bg, id, m, o);
        });
      });
    }).catch(fail);
  }
  function run(bg, id, m, o) {
    if (o.again) bg.unload();   /* everything leaves memory before another try */
    S.busy = true; S.ac = new AbortController();
    busy.hidden = false; setStage('Getting ready…', null);
    /* on a phone the button can be a screen below the photo: bring the photo, which shows the progress, into view */
    if (view.getBoundingClientRect().bottom < 240 && view.scrollIntoView) view.scrollIntoView({ block: 'center', behavior: window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    var go = function () {
      return bg.cutout(S.img, { model: id, signal: S.ac.signal, maxSide: Math.min(o.maxSide || MAXWORK, Math.max(S.w, S.h)), onProgress: function (p) {
        if (p.stage === 'running') setStage('Finding the subject…', null);
        else if (p.total && !p.cached) setStage('Downloading ' + (m ? m.label : 'the model') + ' · ' + Math.min(99, Math.round(100 * (p.loaded || 0) / p.total)) + '%', (p.loaded || 0) / p.total);
        else setStage('Getting ready…', null);
      } });
    };
    var job = bg.gate ? bg.gate(id, { title: 'Remove background', run: go, again: o.again }) : go();
    if (LE.fb) LE.fb.stale(cv, Promise.resolve(job));
    return Promise.resolve(job).then(function (res) {
      S.busy = false; busy.hidden = true;
      if (!res || !res.mask) throw coded('engine');
      setMask(res.mask);
      if (LE.support && LE.support.reportSuccess && m) LE.support.reportSuccess(m.supportId);
      drawModels(bg);
      say('Background removed. Download it, or touch it up first.');
      /* never another quality or a smaller size without saying so */
      var other = o.instead && o.instead !== id ? bg.model(o.instead) : null;
      if (other) { showErr(['Quick was used', 'Quick was used instead of ' + other.label + '.']); ways([['Try ' + other.label + ' again', function () { cut(other.id, { again: true }); }], ['Keep this one', hideErr]]); }
      else if (res.retried || o.maxSide) { showErr(['A smaller size was used', m.label + ' ran at a smaller size, to fit in this device\u2019s memory.']); ways([['Try ' + m.label + ' again', function () { cut(id, { again: true }); }], ['Keep this one', hideErr]]); }
      try { q('[data-tw-png]').focus({ preventScroll: true }); } catch (e) { /* fine */ }
    }, function (e) { S.busy = false; busy.hidden = true; throw e; });
  }
  function setStage(t, f) {
    q('[data-tw-stage]').textContent = t;
    if (LE.fb && LE.fb.think && !busy.querySelector('.tw-orb')) { var orb = h('<span class="tw-orb"></span>'); LE.fb.think(busy.insertBefore(orb, busy.firstChild), '', 28); }   /* the thinking orb (docs/FEEDBACK.md) */
    var mtr = busy.querySelector('.tw-meter');
    mtr.classList.toggle('is-wait', f == null);
    mtr.querySelector('i').style.width = f == null ? '' : Math.round(f * 100) + '%';
  }
  q('[data-tw-cancel]').addEventListener('click', function () { if (S.ac) S.ac.abort(); });
  function fail(e) {
    S.busy = false; busy.hidden = true;
    if (e && (e.name === 'AbortError' || e.code === 'cancelled')) { say('Cancelled. Nothing changed.'); return; }
    if (e && e.name === 'QuotaExceededError') e.code = 'quota';
    var bg = LE.bgRemove, id = S.model || 'u2netp', m = bg && bg.model && bg.model(id), code = (e && e.code) || 'engine', t = ERR[code] || ERR.engine;
    showErr([t[0], t[1].replace('%', m ? m.label : 'It')]);
    if (!bg || !m || code === 'unsupported') return;
    drawModels(bg);   /* every option, where it was */
    if (code === 'no-subject') return;
    /* out of memory, or a run that ended the tab: the next try works at half the size */
    var was = code === 'memory' ? e.maxSide : code === 'crash' && bg.past ? bg.past(id).maxSide : 0;
    var small = was ? Math.max(256, Math.round(was / 2)) : 0;
    ways([['Try again', function () { cut(id, { again: true, maxSide: small }); }]].concat(id === 'u2netp' ? [] : [['Use Quick', function () { cut('u2netp', { again: true, instead: id }); }]], [['Cancel', hideErr]]));
  }
  function showErr(t) { var b = q('[data-tw-err]'); b.innerHTML = '<b></b><span></span>'; b.querySelector('b').textContent = t[0]; b.querySelector('span').textContent = t[1]; b.hidden = false; if (work.hidden) { work.hidden = false; drop.el.hidden = !S.img; } }
  /* Under the message: the way on. */
  function ways(list) {
    var row = h('<div class="tw-err-act"></div>');
    list.forEach(function (x) { var t = h('<button type="button" class="btn btn-sm"></button>'); t.textContent = x[0]; t.onclick = x[1]; row.appendChild(t); });
    q('[data-tw-err]').appendChild(row);
  }
  function hideErr() { q('[data-tw-err]').hidden = true; }
  function say(t) { status.textContent = t; }

  /* ---------- The mask (white, alpha = mask) at working size ---------- */
  function setMask(m) {
    var k = Math.min(1, MAXWORK / Math.max(S.w, S.h));
    var c = document.createElement('canvas'); c.width = Math.max(1, Math.round(S.w * k)); c.height = Math.max(1, Math.round(S.h * k));
    c.getContext('2d').drawImage(m, 0, 0, c.width, c.height);
    if (S.mask !== m) free(S.mask);
    S.mask = c; S.undo = []; S.redo = []; syncUndo(); draw();
  }

  /* ---------- Drawing ---------- */
  var show = { original: false };
  function compose(ctx, w, hh, o) {
    o = o || {};
    ctx.clearRect(0, 0, w, hh);
    if (!S.mask || show.original) { ctx.drawImage(S.img, 0, 0, w, hh); return; }
    if (S.bg === 'blur') {
      ctx.save(); ctx.filter = 'blur(' + Math.max(2, Math.round(Math.max(w, hh) * 0.02)) + 'px)'; ctx.drawImage(S.img, -w * 0.03, -hh * 0.03, w * 1.06, hh * 1.06); ctx.restore();
    } else if (S.bg !== 'none') { ctx.fillStyle = S.bg; ctx.fillRect(0, 0, w, hh); }
    /* Nothing underneath (a see-through PNG): the cut-out is made in place, with no second canvas of the photo's size. */
    var under = S.bg !== 'none' || (o.tint && S.tool === 'keep');
    var t = under ? document.createElement('canvas') : null;
    if (t) { t.width = w; t.height = hh; }
    var x = t ? t.getContext('2d') : ctx;
    x.save();
    x.drawImage(S.img, 0, 0, w, hh);
    x.globalCompositeOperation = 'destination-in';
    var f = S.feather * Math.max(w, hh) / 1080;
    if (f > 0.3) x.filter = 'blur(' + (f / 2).toFixed(2) + 'px)';
    x.drawImage(S.mask, 0, 0, w, hh);
    x.restore();
    if (!t) return;
    /* While brushing, the removed parts show faintly, so they can be found and brought back. */
    if (o.tint && S.tool === 'keep') { ctx.save(); ctx.globalAlpha = 0.3; ctx.drawImage(S.img, 0, 0, w, hh); ctx.restore(); }
    ctx.drawImage(t, 0, 0);
    free(t);
  }
  var drawQ = 0;
  function draw() {
    if (!S.img) return;
    cancelAnimationFrame(drawQ);
    drawQ = requestAnimationFrame(function () {
      var box = view.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1);
      var maxW = Math.max(200, box.width), maxH = Math.max(200, Math.min(window.innerHeight * 0.7, 900));
      var k = Math.min(maxW / S.w, maxH / S.h, 1 * Math.max(1, 1200 / Math.max(S.w, S.h)));
      var cw = Math.round(S.w * k), ch = Math.round(S.h * k);
      cv.style.width = cw + 'px'; cv.style.height = ch + 'px';
      cv.width = Math.round(cw * dpr); cv.height = Math.round(ch * dpr);
      compose(cv.getContext('2d'), cv.width, cv.height, { tint: true });
      view.classList.toggle('is-checker', !!S.mask && S.bg === 'none' && !show.original);
    });
  }
  if ('ResizeObserver' in window) new ResizeObserver(function () { draw(); }).observe(view);

  /* ---------- Backgrounds ---------- */
  var bgs = q('[data-tw-bgs]');
  BACKS.forEach(function (b) {
    var btn = h('<button type="button"></button>');
    btn.setAttribute('aria-label', b[1]); btn.title = b[1];
    btn.setAttribute('data-bg', b[0]);
    if (b[0] === 'none') btn.className = 'is-none'; else if (b[0] === 'blur') btn.className = 'is-blur'; else btn.style.background = b[0];
    btn.onclick = function () { setBg(b[0]); };
    bgs.appendChild(btn);
  });
  var custom = h('<button type="button" class="is-custom" aria-label="Pick any colour" title="Pick any colour"><input type="color" value="#ffcc66" tabindex="-1" aria-hidden="true"></button>');
  var ci = custom.querySelector('input');
  custom.onclick = function () { try { if (ci.showPicker) ci.showPicker(); else ci.click(); } catch (e) { ci.click(); } };
  ci.addEventListener('input', function () { setBg(ci.value.toUpperCase(), true); });
  bgs.appendChild(custom);
  function setBg(v, isCustom) {
    S.bg = v;
    [].forEach.call(bgs.children, function (b) { b.setAttribute('aria-pressed', String(isCustom ? b === custom : b.getAttribute('data-bg') === v)); });
    q('[data-tw-png]').textContent = v === 'none' ? 'Download PNG' : 'Download JPG';
    draw();
  }
  setBg('none');

  /* ---------- Brush ---------- */
  var brushSeg = q('[data-tw-brush]'), sizeIn = q('[data-tw-size]');
  brushSeg.addEventListener('click', function (e) { var b = e.target.closest('button'); if (b) setTool(b.getAttribute('data-tool')); });
  function setTool(t) {
    S.tool = t || null;
    [].forEach.call(brushSeg.children, function (b) { b.setAttribute('aria-pressed', String((b.getAttribute('data-tool') || null) === S.tool)); });
    q('[data-tw-sizerow]').hidden = !S.tool;
    view.classList.toggle('is-brush', !!S.tool);
    draw();
  }
  sizeIn.addEventListener('input', function () { S.size = +sizeIn.value; q('[data-tw-sizeout]').textContent = sizeIn.value; });
  var fIn = q('[data-tw-feather]');
  fIn.addEventListener('input', function () { S.feather = +fIn.value; q('[data-tw-featherout]').textContent = fIn.value; draw(); });
  function toMask(e) {
    var r = cv.getBoundingClientRect();
    return { x: (e.clientX - r.left) / r.width * S.mask.width, y: (e.clientY - r.top) / r.height * S.mask.height, k: S.mask.width / r.width };
  }
  var stroke = null;
  cv.addEventListener('pointerdown', function (e) {
    if (!S.tool || !S.mask || stroke || (e.pointerType === 'mouse' && e.button !== 0)) return;
    e.preventDefault();
    try { cv.setPointerCapture(e.pointerId); } catch (x) { /* fine */ }
    S.undo.push(snap()); if (S.undo.length > 20) S.undo.shift(); S.redo = []; syncUndo();
    stroke = { id: e.pointerId, last: toMask(e) };
    dab(stroke.last, stroke.last);
  });
  cv.addEventListener('pointermove', function (e) {
    var r = cv.getBoundingClientRect(), d = S.size;
    cursor.style.width = cursor.style.height = d + 'px';
    cursor.style.transform = 'translate(' + (e.clientX - view.getBoundingClientRect().left - d / 2) + 'px,' + (e.clientY - view.getBoundingClientRect().top - d / 2) + 'px)';
    void r;
    if (!stroke || e.pointerId !== stroke.id) return;
    var p = toMask(e); dab(stroke.last, p); stroke.last = p;
  });
  function endStroke(e) { if (stroke && (!e || e.pointerId === stroke.id)) { stroke = null; say(S.tool === 'erase' ? 'Erased. Undo puts it back.' : 'Brought back. Undo removes it again.'); } }
  cv.addEventListener('pointerup', endStroke); cv.addEventListener('pointercancel', endStroke);
  function dab(a, b) {
    var x = S.mask.getContext('2d'), r = S.size / 2 * a.k;
    x.save();
    x.globalCompositeOperation = S.tool === 'erase' ? 'destination-out' : 'source-over';
    x.strokeStyle = '#fff'; x.fillStyle = '#fff'; x.lineCap = 'round'; x.lineJoin = 'round'; x.lineWidth = r * 2;
    x.beginPath(); x.moveTo(a.x, a.y); x.lineTo(b.x + 0.01, b.y); x.stroke();
    x.restore();
    draw();
  }
  function syncUndo() { q('[data-tw-undo]').disabled = !S.undo.length; q('[data-tw-redo]').disabled = !S.redo.length; }
  /* An undo step is the mask's alpha only (the mask is white everywhere): a quarter of the memory of the whole picture. */
  function snap() {
    var d = S.mask.getContext('2d').getImageData(0, 0, S.mask.width, S.mask.height).data, a = new Uint8Array(d.length >> 2);
    for (var i = 0, j = 3; i < a.length; i++, j += 4) a[i] = d[j];
    return { w: S.mask.width, h: S.mask.height, a: a };
  }
  function step(from, to) {
    if (!from.length || !S.mask) return;
    var x = S.mask.getContext('2d');
    to.push(snap());
    var s = from.pop(), img = x.createImageData(s.w, s.h), d = img.data;
    for (var i = 0, j = 0; i < s.a.length; i++, j += 4) { d[j] = d[j + 1] = d[j + 2] = 255; d[j + 3] = s.a[i]; }
    x.putImageData(img, 0, 0); syncUndo(); draw();
  }
  q('[data-tw-undo]').addEventListener('click', function () { step(S.undo, S.redo); });
  q('[data-tw-redo]').addEventListener('click', function () { step(S.redo, S.undo); });
  work.addEventListener('keydown', function (e) {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !/^(INPUT|TEXTAREA)$/.test(e.target.tagName)) { e.preventDefault(); if (e.shiftKey) step(S.redo, S.undo); else step(S.undo, S.redo); }
  });

  /* Hold to compare. */
  var cmp = q('[data-tw-compare]');
  function hold(on) { show.original = on; cmp.setAttribute('aria-pressed', String(on)); draw(); }
  cmp.addEventListener('pointerdown', function (e) { e.preventDefault(); hold(true); });
  ['pointerup', 'pointerleave', 'pointercancel'].forEach(function (t) { cmp.addEventListener(t, function () { if (show.original) hold(false); }); });
  cmp.addEventListener('keydown', function (e) { if ((e.key === ' ' || e.key === 'Enter') && !show.original) { e.preventDefault(); hold(true); } });
  cmp.addEventListener('keyup', function (e) { if (e.key === ' ' || e.key === 'Enter') hold(false); });

  /* ---------- Out ---------- */
  q('[data-tw-png]').addEventListener('click', function () {
    if (!S.mask) { say(S.busy ? 'Still working on it…' : 'Remove the background first.'); return; }
    var c = document.createElement('canvas'); c.width = S.w; c.height = S.h;
    compose(c.getContext('2d'), S.w, S.h);
    var jpg = S.bg !== 'none', name = K.baseName(S.file && S.file.name) + (jpg ? '-new-background.jpg' : '-cut-out.png');
    c.toBlob(function (b) {
      free(c);
      if (!b) { say('That picture could not be made. Try a smaller photo.'); return; }
      K.save(b, name); say('Saved to Downloads: ' + name + ' (' + K.bytes(b.size) + ')');
    }, jpg ? 'image/jpeg' : 'image/png', 0.92);
  });
  q('[data-tw-new]').addEventListener('click', function () { if (S.ac) S.ac.abort(); free(S.img); free(S.mask); S.img = null; S.mask = null; S.undo = []; S.redo = []; work.hidden = true; drop.el.hidden = false; say(''); drop.pick(); });
  var studioBtn = q('[data-tw-studio]');
  studioBtn.addEventListener('click', function () {
    if (!S.img || studioBtn.getAttribute('aria-busy') === 'true') return;
    studioBtn.setAttribute('aria-busy', 'true');
    var photo = S.file && S.file.size < 60e6 && S.img.width === S.w ? Promise.resolve(S.file) : new Promise(function (res) { S.img.toBlob(res, 'image/jpeg', 0.95); });
    var mask = S.mask ? new Promise(function (res) { S.mask.toBlob(res, 'image/png'); }) : Promise.resolve(null);
    Promise.all([photo, mask]).then(function (r) {
      var meta = { name: (S.file && S.file.name) || 'photo.jpg', from: 'remover-page' };
      if (r[1]) meta.cutout = { mask: r[1], model: S.model || 'manual', feather: S.feather, backdrop: S.bg === 'none' ? { kind: 'transparent' } : S.bg === 'blur' ? { kind: 'blur' } : { kind: 'color', color: S.bg } };
      return K.handOff(r[0], meta);
    }).then(function () { K.open('studio/?tool=cutout'); }, function () {
      studioBtn.removeAttribute('aria-busy');
      say('This browser could not pass the photo to the studio. Opening the studio instead; choose the photo there.');
      setTimeout(function () { K.open('studio/?tool=cutout'); }, 1400);
    });
  });

  root.classList.add('is-ready');
  /* For tests and agents. */
  /* A photo on the page is work: a site update waits rather than reloading it away. */
  K.busy('Background remover', function () { return !!S.img; });
  window.LERemoverPage = { open: openFile, state: function () { return { photo: !!S.img, mask: !!S.mask, busy: S.busy, model: S.model, bg: S.bg, feather: S.feather, w: S.w, h: S.h, undo: S.undo.length }; },
    setMask: function (canvas) { setMask(canvas); }, setBg: setBg, setTool: setTool,
    /* how much of the photo is kept (the mask's alpha, summed) */
    maskSum: function () { if (!S.mask) return 0; var a = snap().a, n = 0; for (var i = 0; i < a.length; i++) n += a[i]; return n; } };
})();
