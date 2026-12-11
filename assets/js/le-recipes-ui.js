/* JustEdit recipe studio (/recipes/studio/): a full-screen photo editor built on recipes.
   One photo on a large canvas (zoom, fit, a before/after split and hold to compare), and a panel with tabs:
   Looks (every recipe drawn on the person's photo, grouped), Adjust (the engine's `adjust` operation), Crop and rotate,
   Steps (the recipe as it stands: switch, reorder, strength), Save and share (.jerecipe file, link, device, Design Studio)
   and Batch (the same recipe on many photos, as a zip).

   What is on screen is always exactly the recipe that is saved: the look's strength and each step's strength are folded into
   the step values (toward each value's "no change" point) and an Expert look's effects are scaled the same way, so the file
   is a plain .jerecipe (docs/FORMAT-WORKFLOW.md) whose own strength is 100.

   Expert looks (format 2.0, le-recipes-v2.js) carry effect entries that only the effect renderer draws. It is loaded on demand
   (le-fx-boot.js) the first time one is shown. Before this, the page drew them with the 1.x engine, which has nothing to run
   for an effect list, so "after" equalled "before" and the compare looked broken. */
(function () {
  'use strict';
  var LE = window.LE;
  if (!LE || !LE.recipes) return;
  var R = LE.recipes;
  var R2 = LE.recipes2 || null;
  function $(id) { return document.getElementById(id); }
  function isX(wf) { return !!(R2 && wf && R2.isV2(wf)); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function clone(v) { return v == null ? v : JSON.parse(JSON.stringify(v)); }
  function say(msg) { if (window.IT && IT.say) IT.say(msg, 3200); }
  function save(blob, name) {
    if (window.IT && IT.download) { IT.download(blob, name); return; }
    var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click();
  }
  function release(cv) { if (cv && cv.getContext && cv !== ST.photo && cv !== ST.photoFull) { cv.width = 0; cv.height = 0; } }
  var ROOT = document.documentElement.getAttribute('data-root') || '../';
  var still = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  function phone() { return window.matchMedia ? matchMedia('(max-width: 760px)').matches : false; }

  /* A tiny script loader for the effect renderer when this page has none (le-objects.js is not loaded here). */
  if (typeof LE.lazy !== 'function') {
    var lazyJobs = {};
    LE.lazy = function (src) {
      if (!lazyJobs[src]) {
        lazyJobs[src] = new Promise(function (res, rej) {
          var s = document.createElement('script');
          s.src = src; s.async = true;
          s.onload = function () { res(); };
          s.onerror = function () { s.remove(); delete lazyJobs[src]; rej(new Error('Could not load ' + src)); };
          document.head.appendChild(s);
        });
      }
      return lazyJobs[src];
    };
  }

  var ST = {
    photo: null, photoFull: null, photoName: '', photoKey: '', sample: false,
    look: null, mode: null, rows: [], fx: [], strength: 100, adj: {}, geo: { rot: 0, flipH: false, flipV: false, aspect: 'original' },
    name: '', savedId: null, shared: null, view: 'after', split: 50, zoom: 0, tab: 'looks', group: 'popular', q: '',
    undo: [], redo: [], dirty: false
  };

  /* ---------- Covers and sample photos ---------- */
  var PK = R.packs || null;
  var COLLAGE = /^(arch|books|garden|nature|paper|people|screen|sky|soft|still|street|travel)-\d{2}$/;
  var STOCK = /^([a-z]+(?:-[a-z]+){0,2})-\d{2,3}$/;
  function coverOk(id) { return !!id && ((PK && PK.isCover(id)) || COLLAGE.test(id) || STOCK.test(id)); }
  function coverUrl(id) {
    if (PK && PK.isCover(id)) return PK.coverUrl(id, ROOT);
    if (COLLAGE.test(id)) return ROOT + 'assets/photos/collage/' + id + '.jpg';
    return ROOT + 'assets/photos/stock/' + STOCK.exec(id)[1] + '/' + id + '.webp';
  }
  var SAMPLES = [
    { id: 'people-07', label: 'Portrait' }, { id: 'travel-05', label: 'Travel' }, { id: 'street-03', label: 'Street' },
    { id: 'nature-02', label: 'Landscape' }, { id: 'garden-05', label: 'Garden' }, { id: 'arch-03', label: 'City' }
  ];
  /* The small 360 x 270 WebP of a sample (scripts/make-recipe-samples.js): the look cards and the sample buttons draw from
     it, about 15 KB instead of the 110 KB photo. The full photo opens only when a sample is chosen. */
  function sampleUrl(id) { return ROOT + 'assets/photos/collage/small/' + id + '.webp'; }
  function loadImg(url) {
    return new Promise(function (ok, no) {
      var img = new Image();
      img.decoding = 'async';
      img.onload = function () { (img.decode ? img.decode().catch(function () {}) : Promise.resolve()).then(function () { ok(img); }); };
      img.onerror = no;
      img.src = url;
    });
  }
  function fetchCover(id) {
    return fetch(coverUrl(id)).then(function (r) { if (!r.ok) throw new Error('missing'); return r.blob(); })
      .then(function (b) { return new File([b], id + (b.type === 'image/webp' ? '.webp' : '.jpg'), { type: b.type || 'image/jpeg' }); });
  }

  /* ---------- The library, grouped ---------- */
  var SIGNATURE = ['teal-dream', 'subway-gold', 'press-print', 'velvet-night', 'autumn-ember', 'frost-light', 'amber-glow', 'bleach-steel', 'teal-orange', 'golden-hour', 'x-teal-orange', 'x-filmic-fade', 'x-35mm-print', 'x-noir'];
  var GROUPS = [
    { id: 'popular', label: 'Popular' }, { id: 'film', label: 'Film' }, { id: 'portrait', label: 'Portrait' },
    { id: 'bw', label: 'Black and white' }, { id: 'expert', label: 'Expert' }, { id: 'more', label: 'More' }, { id: 'mine', label: 'Yours' }, { id: 'all', label: 'All' }
  ];
  function library() { return R.builtins.concat(R2 ? R2.builtins : []); }
  function inGroup(wf, g) {
    var c = wf.metadata.category;
    if (g === 'all') return true;
    if (g === 'popular') return SIGNATURE.indexOf(wf.metadata.id) >= 0;
    if (g === 'expert') return isX(wf);
    if (g === 'film' || g === 'portrait' || g === 'bw') return c === g;
    if (g === 'more') return !isX(wf) && ['film', 'portrait', 'bw'].indexOf(c) < 0;
    if (/^cat:/.test(g)) return c === g.slice(4);
    return false;
  }
  function listFor(g) {
    if (g === 'mine') return LE.userRecipes.all();
    var l = library().filter(function (wf) { return inGroup(wf, g); });
    if (g === 'popular') l.sort(function (a, b) { return SIGNATURE.indexOf(a.metadata.id) - SIGNATURE.indexOf(b.metadata.id); });
    return l;
  }
  function findLook(id) {
    var mine = LE.userRecipes.get(id);
    if (mine) return { wf: mine, mine: true };
    var wf = library().filter(function (r) { return r.metadata.id === id; })[0];
    return wf ? { wf: wf, mine: false } : null;
  }

  /* ---------- Rendering: 1.x steps with the engine, then 2.0 effects with the renderer ---------- */
  var fxJob = null;
  function fxReady() {
    if (!fxJob) {
      fxJob = LE.fxBoot ? LE.fxBoot.load() : Promise.reject(new Error('The effect renderer is not on this page.'));
      fxJob.catch(function () { fxJob = null; });
    }
    return fxJob;
  }
  /* The full effect list of an Expert look (built-in looks point at the effect packs). */
  function fullLook(wf) { return isX(wf) ? (R2.fill(wf)) : Promise.resolve(wf); }
  /* Draws `wf` (already composed, strength 100) on `src`. Resolves { canvas, notes }. Never rejects. */
  function render(src, wf) {
    var steps = (wf.steps || []).filter(function (s) { return s.enabled !== false; });
    var first = steps.length ? R.apply(src, { metadata: wf.metadata, steps: steps, parameters: [], compatibility: wf.compatibility }, { strength: 100 }) : Promise.resolve({ canvas: copyCanvas(src), notices: [] });
    return first.then(function (res) {
      var notes = (res.notices || []).filter(function (n) { return n.level !== 'optimized' || /desktop/.test(n.message); }).map(function (n) { return n.message; });
      var fx = (wf.fx || []).filter(function (e) { return e.on !== false; });
      if (!fx.length) return { canvas: res.canvas, notes: notes };
      return fxReady().then(function (FX) {
        var r = R2.resolve({ fx: fx }, FX);
        var entries = r.entries.filter(function (e) { return !['depth', 'face', 'segments'].some(function (m) { return R2.needsMap(e, m); }); });
        if (entries.length < r.entries.length) notes.push('Some effects need a map of the photo (face, depth or people) and are drawn in the Design Studio only.');
        notes = notes.concat(r.notes);
        return Promise.resolve(FX.needs ? FX.needs(entries) : null).then(function () {
          var out = FX.apply(res.canvas, { fx: entries, box: { w: res.canvas.width, h: res.canvas.height } });
          if (out !== res.canvas) release(res.canvas);
          return { canvas: out, notes: notes };
        });
      }, function () {
        notes.push('The effects of this look could not be drawn here. Open it in the Design Studio.');
        return { canvas: res.canvas, notes: notes };
      });
    }).catch(function (err) { return { canvas: copyCanvas(src), notes: [(err && err.message) || 'This recipe could not be drawn.'] }; });
  }
  function copyCanvas(src) { var c = document.createElement('canvas'); c.width = src.width; c.height = src.height; c.getContext('2d').drawImage(src, 0, 0); return c; }

  /* ---------- Folding strength into values ---------- */
  function round(v, step) { var s = step || 0.01; return Math.round(Math.round(v / s) * s * 10000) / 10000; }
  function foldParams(op, params, k) {
    var out = {};
    Object.keys(params || {}).forEach(function (key) {
      var v = params[key];
      var spec = typeof v === 'number' ? R.paramSpec(op, key) : null;
      if (spec && spec.type === 'number' && spec.identity != null && k !== 1) {
        v = spec.identity + (v - spec.identity) * k;
        v = Math.min(spec.max, Math.max(spec.min, round(v, spec.step)));
      }
      out[key] = v;
    });
    return out;
  }
  function scalable(s) {
    return Object.keys(s.parameters || {}).some(function (k) { var sp = typeof s.parameters[k] === 'number' && R.paramSpec(s.operation, k); return sp && sp.identity != null; });
  }

  /* ---------- Adjust: one `adjust` step with the engine's own ranges ---------- */
  var ADJ = [
    { group: 'Light', items: [['exposure', 'Exposure'], ['brightness', 'Brightness'], ['contrast', 'Contrast'], ['highlights', 'Highlights'], ['shadows', 'Shadows'], ['white', 'Whites'], ['black', 'Blacks'], ['gamma', 'Midtones']] },
    { group: 'Colour', items: [['temperature', 'Warmth'], ['tint', 'Tint'], ['vibrance', 'Vibrance'], ['saturation', 'Saturation'], ['hue', 'Hue shift'], ['red', 'Red'], ['green', 'Green'], ['blue', 'Blue']] },
    { group: 'Detail', items: [['clarity', 'Clarity'], ['sharpness', 'Sharpen']] },
    { group: 'Effects', items: [['fade', 'Fade'], ['vignette', 'Vignette'], ['grain', 'Grain']] },
    { group: 'Split tone', items: [['splitShadowHue', 'Shadow colour'], ['splitShadowAmount', 'Shadow amount'], ['splitHighlightHue', 'Highlight colour'], ['splitHighlightAmount', 'Highlight amount'], ['splitBalance', 'Balance']] }
  ];
  function adjSpec(key) {
    var sp = R.paramSpec('adjust', key);
    var id = sp.identity != null ? sp.identity : (/Hue$/.test(key) ? (key === 'splitShadowHue' ? 210 : 40) : 0);
    return { min: sp.min, max: sp.max, step: sp.step || 1, rest: id };
  }
  function adjText(key, v) {
    if (key === 'exposure') return (v > 0 ? '+' : '') + v.toFixed(2);
    if (key === 'gamma') return v.toFixed(2);
    if (key === 'vignette') return Math.round(v * 100) + '';
    if (/Hue$/.test(key)) return Math.round(v) + '°';
    var n = Math.round(v * 100) / 100;
    return (n > 0 && R.paramSpec('adjust', key).min < 0 ? '+' : '') + n;
  }
  function adjStep() {
    var p = {};
    Object.keys(ST.adj).forEach(function (k) { if (ST.adj[k] !== adjSpec(k).rest || /Hue$/.test(k)) p[k] = ST.adj[k]; });
    /* A split-tone colour without an amount changes nothing. */
    if (p.splitShadowHue != null && !p.splitShadowAmount) delete p.splitShadowHue;
    if (p.splitHighlightHue != null && !p.splitHighlightAmount) delete p.splitHighlightHue;
    if (!Object.keys(p).length) return null;
    return { id: 'my-adjust', operation: 'adjust', label: 'My adjustments', enabled: ST.adjOn !== false, parameters: p };
  }

  /* ---------- Crop and rotate ---------- */
  var ASPECTS = [['original', 'Original', 0], ['square', 'Square', 1], ['4-5', '4:5', 4 / 5], ['3-2', '3:2', 3 / 2], ['16-9', '16:9', 16 / 9], ['9-16', '9:16', 9 / 16]];
  function geoSteps(src) {
    var g = ST.geo, out = [];
    if (g.rot) out.push({ id: 'my-rotate', operation: 'rotate', label: 'Rotate', parameters: { degrees: g.rot } });
    if (g.flipH) out.push({ id: 'my-flip-h', operation: 'flip', label: 'Flip horizontal', parameters: { axis: 'horizontal' } });
    if (g.flipV) out.push({ id: 'my-flip-v', operation: 'flip', label: 'Flip vertical', parameters: { axis: 'vertical' } });
    var a = ASPECTS.filter(function (x) { return x[0] === g.aspect; })[0];
    if (a && a[2] && src) {
      var w = src.width, h = src.height;
      if (g.rot % 180) { var t = w; w = h; h = t; }
      var r = w / h, cw = 1, ch = 1;
      if (r > a[2]) cw = a[2] / r; else ch = r / a[2];
      if (cw < 0.995 || ch < 0.995) out.push({ id: 'my-crop', operation: 'crop', label: 'Crop ' + a[1], parameters: { x: round((1 - cw) / 2, 0.0001), y: round((1 - ch) / 2, 0.0001), w: round(cw, 0.0001), h: round(ch, 0.0001) } });
    }
    return out;
  }

  /* ---------- The recipe as it stands ---------- */
  function lookStrength() { return ST.strength / 100; }
  function compose(src) {
    var base = ST.look;
    var meta = base ? clone(base.metadata) : { id: 'my-recipe', name: 'My recipe', description: '', author: 'You', category: 'personal', difficulty: 'beginner', tags: [], license: 'Free to use and share' };
    meta.name = String(ST.name || '').trim().slice(0, 80) || meta.name;
    var steps = geoSteps(src || ST.photo).concat(ST.rows.map(function (r) {
      var s = clone(r.step);
      s.parameters = foldParams(s.operation, s.parameters, r.k * lookStrength());
      return s;
    }));
    var a = adjStep();
    if (a) steps.push(a);
    var fx = ST.fx.map(function (e) { var c = clone(e); c.amount = Math.round(Math.max(0, Math.min(1, (e.amount == null ? 1 : e.amount) * lookStrength())) * 10000) / 10000; return c; });
    var wf = {
      format: 'justedit-recipe', version: fx.length ? '2.0' : '1.1', metadata: meta,
      compatibility: { minimumEditorVersion: fx.length ? '2.0' : '1.1', mobileSupported: true },
      parameters: [{ id: 'intensity', label: 'Strength', type: 'slider', min: 0, max: 100, default: 100 }],
      steps: steps, export: (base && base.export) || { format: 'jpeg', quality: 90 }
    };
    if (fx.length) wf.fx = fx;
    return wf;
  }
  /* For saving and sharing: validated; a recipe needs at least one step or effect switched on. */
  function current() {
    var wf = compose();
    if (!wf.steps.length && !(wf.fx && wf.fx.length)) return null;
    if (!wf.steps.length) wf.steps = [];
    var v = R.validate(wf);
    return v.ok ? v.workflow : null;
  }

  /* ---------- Undo ---------- */
  function snap() { return JSON.stringify({ look: ST.look, mode: ST.mode, rows: ST.rows, fx: ST.fx, strength: ST.strength, adj: ST.adj, adjOn: ST.adjOn, geo: ST.geo, name: ST.name }); }
  var lastSnap = null;
  function commit() {
    var s = snap();
    if (s === lastSnap) return;
    if (lastSnap != null) { ST.undo.push(lastSnap); if (ST.undo.length > 80) ST.undo.shift(); ST.redo.length = 0; }
    lastSnap = s;
    ST.dirty = true;
    paintUndo();
  }
  function restore(s) {
    var o = JSON.parse(s);
    var geoChanged = JSON.stringify(o.geo) !== JSON.stringify(ST.geo);
    ST.look = o.look; ST.mode = o.mode; ST.rows = o.rows; ST.fx = o.fx; ST.strength = o.strength; ST.adj = o.adj; ST.adjOn = o.adjOn; ST.geo = o.geo; ST.name = o.name;
    lastSnap = s;
    paintAll();
    if (geoChanged) renderBefore(); else renderAfter();
  }
  function undo() { if (!ST.undo.length) return; ST.redo.push(lastSnap); restore(ST.undo.pop()); paintUndo(); }
  function redo() { if (!ST.redo.length) return; ST.undo.push(lastSnap); restore(ST.redo.pop()); paintUndo(); }
  function paintUndo() { $('rx-undo').disabled = !ST.undo.length; $('rx-redo').disabled = !ST.redo.length; }

  /* ---------- Busy feedback ----------
     A control that starts something slow answers at once: aria-busy (a .btn swaps its label for the app's small spinner,
     a look card runs its skeleton sweep again) until the change is on screen. */
  function busyOn(el) {
    if (!el) return function () {};
    el.setAttribute('aria-busy', 'true');
    el.classList.add('is-busy');
    return function () { el.removeAttribute('aria-busy'); el.classList.remove('is-busy'); };
  }
  /* Opening a photo: the drop zone shows that it is working (no photo is on screen yet), or the working overlay covers the
     photo it replaces. */
  var opening = { n: 0, shim: null };
  function openingOn() {
    if (opening.n++) return;
    document.body.classList.add('rx-opening');
    $('rx-dropzone').setAttribute('aria-busy', 'true');
    $('rx-dropzone').querySelector('.btn').classList.add('is-loading');
    $('rx-dz-title').textContent = 'Opening your photo…';
    $('rx-dz-sub').textContent = 'It opens on this device. Nothing is uploaded.';
    if (ST.photo && document.body.classList.contains('rx-has-photo')) opening.shim = working('Opening your photo on this device', 120);
  }
  function openingOff(photoShown) {
    /* the new photo is on screen: the overlay over the old one goes now, even while a sample's fetch is still counted */
    if (photoShown && opening.shim) { opening.shim.stop(); opening.shim = null; }
    if (!opening.n || --opening.n) return;
    document.body.classList.remove('rx-opening');
    $('rx-dropzone').removeAttribute('aria-busy');
    $('rx-dropzone').querySelector('.btn').classList.remove('is-loading');
    $('rx-dz-title').textContent = 'Open a photo to start';
    $('rx-dz-sub').textContent = 'Drop it here, paste it, or choose one. Every look is shown on it.';
    if (opening.shim) { opening.shim.stop(); opening.shim = null; }
  }

  /* ---------- Photo ---------- */
  /* Decodes a photo upright. Phone cameras store a portrait photo sideways with an EXIF orientation. Browsers now turn it
     while decoding even when asked not to (the "none" option LE.load asks for is gone), and LE.load then turned it a
     second time, so a portrait photo opened on its side, in landscape, and every card and the download followed it.
     `from-image` is the standard way to ask for the upright picture. A one-time probe (a 2 x 1 JPEG marked "turn right")
     checks that this browser honours it; where it does not, or for what it cannot read (HEIC, SVG), LE.load decodes. */
  var orientJob = null;
  function decoderTurns() {
    if (!orientJob) {
      orientJob = new Promise(function (ok) {
        if (!window.createImageBitmap) { ok(false); return; }
        var c = document.createElement('canvas'); c.width = 2; c.height = 1;
        c.getContext('2d').fillRect(0, 0, 2, 1);
        c.toBlob(function (b) {
          if (!b) { ok(false); return; }
          b.arrayBuffer().then(function (buf) {
            var j = new Uint8Array(buf);
            var app1 = new Uint8Array([0xFF, 0xE1, 0x00, 0x22, 0x45, 0x78, 0x69, 0x66, 0x00, 0x00, 0x4D, 0x4D, 0x00, 0x2A, 0x00, 0x00, 0x00, 0x08, 0x00, 0x01,
              0x01, 0x12, 0x00, 0x03, 0x00, 0x00, 0x00, 0x01, 0x00, 0x06, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00]);
            var f = new Blob([j.subarray(0, 2), app1, j.subarray(2)], { type: 'image/jpeg' });
            return createImageBitmap(f, { imageOrientation: 'from-image' }).then(function (bmp) {
              var turned = bmp.height > bmp.width;
              if (bmp.close) bmp.close();
              ok(turned);
            });
          }).catch(function () { ok(false); });
        }, 'image/jpeg', 0.9);
      });
    }
    return orientJob;
  }
  function loadPhoto(file) {
    return decoderTurns().then(function (turns) {
      if (!turns) return LE.load(file);
      return createImageBitmap(file, { imageOrientation: 'from-image' }).then(function (bmp) {
        var c = document.createElement('canvas'); c.width = bmp.width; c.height = bmp.height;
        c.getContext('2d').drawImage(bmp, 0, 0);
        if (bmp.close) bmp.close();
        return c;
      }, function () { return LE.load(file); });
    });
  }
  var PREVIEW_MAX = 1600;
  function usePhoto(file, opts) {
    opts = opts || {};
    if (!file || (file.type && !/^image\//.test(file.type))) { say('Choose an image file.'); return Promise.resolve(false); }
    stage.classList.add('is-busy');
    openingOn();
    return loadPhoto(file).then(function (cv) {
      if (!cv || !cv.width || !cv.height) throw new Error('empty');
      var old = [ST.photo, ST.photoFull];
      ST.photoFull = Math.max(cv.width, cv.height) > 4096 ? LE.fit(cv, 4096) : cv;
      if (ST.photoFull !== cv) { cv.width = 0; cv.height = 0; }
      ST.photo = Math.max(ST.photoFull.width, ST.photoFull.height) > PREVIEW_MAX ? LE.fit(ST.photoFull, PREVIEW_MAX) : ST.photoFull;
      old.forEach(function (c) { if (c && c !== ST.photo && c !== ST.photoFull) { c.width = 0; c.height = 0; } });
      ST.photoName = file.name || 'photo.jpg';
      ST.photoFile = file;
      ST.photoKey = 'p' + Date.now();
      ST.sample = !!opts.sample;
      ST.zoom = 0;
      dropPhotoThumbs();
      var first = !document.body.classList.contains('rx-has-photo');
      document.body.classList.add('rx-has-photo');
      $('rx-photo-name').textContent = ST.sample ? 'Sample photo' : ST.photoName;
      openingOff(true);
      renderBefore({ fresh: true });
      if (first && LE.motion) LE.motion.reveal(box);
      paintLooks();
      if (!opts.quiet) say(ST.sample ? 'Sample photo opened.' : 'Photo opened. It stays on this device.');
      /* Phone: the looks are why the photo was opened, so the Looks sheet comes up with it (it was closed, with the
         Looks tab still marked, and nothing said where the looks went). */
      if (phone() && !opts.quiet && !document.body.classList.contains('rx-sheet-on')) setTab(ST.tab === 'looks' || !ST.look ? 'looks' : ST.tab);
      return true;
    }).catch(function () { openingOff(); stage.classList.remove('is-busy'); say('That image could not be read. Try a JPG, PNG or WebP photo.'); return false; });
  }
  function openSample(id, quiet) {
    stage.classList.add('is-busy');
    openingOn();
    return fetchCover(id).then(function (f) { return usePhoto(f, { sample: true, quiet: quiet }); }, function () {
      var c = LE.sample('scene');
      return LE.toBlob(c, 'image/jpeg', 0.9).then(function (b) { return usePhoto(new File([b], 'sample.jpg', { type: 'image/jpeg' }), { sample: true, quiet: quiet }); });
    }).then(function (ok) { openingOff(); return ok; }, function () { openingOff(); return false; });
  }

  /* ---------- Canvas, compare and zoom ---------- */
  var stage = $('rx-stage');
  var view = $('rx-view');
  var box = $('rx-compare');
  var cvBefore = box.querySelector('canvas.is-before');
  var cvAfter = box.querySelector('canvas.is-after');
  var splitRange = $('rx-split-range');
  var tokens = { before: 0, after: 0 };

  /* ---------- The working overlay over the photo (le-ai-shimmer.js, loaded the first time something takes a moment) ---------- */
  var JS_DIR = ((document.querySelector('script[src*="le-recipes-ui.js"]') || {}).src || '').replace(/le-recipes-ui\.js.*$/, '');
  function working(text, delay) {
    var h = null, off = false, f = null, tx = null;
    function go() {
      if (off || !LE.aiShimmer) return;
      h = LE.aiShimmer.attach(box, { text: text, delay: delay == null ? 140 : delay });
      if (tx) h.setText(tx);
      if (f != null) h.setProgress(f);
    }
    /* Once the overlay's script is here it attaches in the same moment (its own delay keeps quick jobs from flickering). */
    /* The shared wave (docs/FEEDBACK.md) when the feedback script is here. */
    if (LE.fb && LE.fb.wave) return LE.fb.wave(box, { text: text, delay: delay == null ? 140 : delay });
    if (LE.aiShimmer) go();
    else if (JS_DIR) LE.lazy(JS_DIR + 'le-ai-shimmer.js').then(go, function () {});
    return {
      setProgress: function (v) { f = v; if (h) h.setProgress(v); },
      setText: function (t) { tx = t; if (h) h.setText(t); },
      stop: function () { off = true; if (h) h.stop(); h = null; }
    };
  }
  var lookShim = null;
  function shimOn(text) { if (!lookShim && ST.photo) lookShim = working(text); }
  function shimOff() { if (lookShim) { lookShim.stop(); lookShim = null; } }
  var beforeCanvas = null;
  function drawTo(target, src) {
    target.width = src.width; target.height = src.height;
    target.getContext('2d').drawImage(src, 0, 0);
  }
  /* The original with this recipe's crop and rotation, so before and after line up. */
  function renderBefore(opts) {
    if (!ST.photo) return Promise.resolve();
    opts = opts || {};
    var t = ++tokens.before;
    stage.classList.add('is-busy');
    var g = geoSteps(ST.photo);
    return (g.length ? LE.applySteps(ST.photo, g) : Promise.resolve({ canvas: ST.photo })).then(function (res) {
      if (t !== tokens.before) return;
      if (beforeCanvas && beforeCanvas !== ST.photo && beforeCanvas !== res.canvas) { beforeCanvas.width = 0; beforeCanvas.height = 0; }
      beforeCanvas = res.canvas;
      drawTo(cvBefore, beforeCanvas);
      /* A new photo, or a crop or turn that changes the shape: the "after" still holds the last picture, stretched to the
         new shape until the look is drawn again. Show the new picture there at once, and the working overlay while the
         look is applied to it. */
      if (opts.fresh || cvAfter.width !== beforeCanvas.width || cvAfter.height !== beforeCanvas.height) {
        drawTo(cvAfter, beforeCanvas);
        if (hasEdits()) shimOn(ST.look ? 'Applying the look on this device' : 'Applying your changes on this device');
      }
      box.style.setProperty('--ar', String(beforeCanvas.width / beforeCanvas.height));
      layout();
      return renderAfter();
    });
  }
  /* Anything that changes the picture: a look, an adjustment, a step. */
  function hasEdits() { return !!(ST.look || ST.rows.length || ST.fx.length || adjStep()); }
  var afterTimer = 0;
  function renderSoon() { clearTimeout(afterTimer); afterTimer = setTimeout(renderAfter, 50); }
  /* Resolves when this picture is on screen, or when a newer render has replaced it. */
  function renderAfter() {
    if (!ST.photo || !beforeCanvas) return Promise.resolve();
    var t = ++tokens.after;
    stage.classList.add('is-busy');
    box.setAttribute('aria-busy', 'true');
    if (LE.fb && !lookShim) LE.fb.work(cvAfter, true);
    var wf = compose(ST.photo);
    var noGeo = { metadata: wf.metadata, steps: wf.steps.filter(function (s) { return !/^my-(rotate|flip-h|flip-v|crop)$/.test(s.id); }), fx: wf.fx, compatibility: wf.compatibility };
    return render(beforeCanvas, noGeo).then(function (res) {
      if (t !== tokens.after) { release(res.canvas); return; }
      drawTo(cvAfter, res.canvas);
      release(res.canvas);
      shimOff();
      if (LE.fb) LE.fb.work(cvAfter, false);
      stage.classList.remove('is-busy');
      box.removeAttribute('aria-busy');
      box.classList.add('is-ready');
      $('rx-notes').innerHTML = res.notes.map(function (n) { return '<p>' + esc(n) + '</p>'; }).join('');
      $('rx-notes').hidden = !res.notes.length;
      refreshJson();
    });
  }
  function setView(v) {
    ST.view = v;
    box.dataset.view = v;
    $('rx-compare-btn').setAttribute('aria-pressed', String(v === 'split'));
    $('rx-split-handle').hidden = v !== 'split';
  }
  function setSplit(v) {
    ST.split = Math.max(0, Math.min(100, v));
    box.style.setProperty('--split', ST.split + '%');
    splitRange.value = String(Math.round(ST.split));
  }
  /* Fit: the largest size that shows the whole photo. Other zooms are a share of the photo's real pixels. */
  function fitScale() {
    if (!beforeCanvas) return 1;
    var r = view.getBoundingClientRect();
    var pad = phone() ? 12 : 32;
    return Math.max(0.01, Math.min((r.width - pad * 2) / beforeCanvas.width, (r.height - pad * 2) / beforeCanvas.height));
  }
  function realRatio() { return ST.photoFull && ST.photo ? ST.photo.width / ST.photoFull.width : 1; }
  function layout() {
    if (!beforeCanvas) return;
    var s = ST.zoom ? ST.zoom * realRatio() : fitScale();
    box.style.width = Math.round(beforeCanvas.width * s) + 'px';
    box.style.height = Math.round(beforeCanvas.height * s) + 'px';
    view.classList.toggle('is-zoomed', !!ST.zoom);
    var pct = Math.round(s / realRatio() * 100);
    $('rx-zoom-val').textContent = (ST.zoom ? pct : 'Fit ' + pct) + '%';
  }
  function zoomBy(f) {
    var cur = ST.zoom || fitScale() / realRatio();
    var steps = [0.1, 0.25, 0.5, 0.75, 1, 1.5, 2, 3, 4];
    var next = f > 0 ? steps.filter(function (z) { return z > cur + 0.001; })[0] : steps.filter(function (z) { return z < cur - 0.001; }).pop();
    if (next == null) return;
    ST.zoom = next;
    layout();
  }
  function wireCompare() {
    var dragging = false;
    function fromPointer(e) { var r = box.getBoundingClientRect(); if (r.width) setSplit((e.clientX - r.left) / r.width * 100); }
    var handle = $('rx-split-handle');
    handle.addEventListener('pointerdown', function (e) {
      if (e.button) return;
      dragging = true;
      try { handle.setPointerCapture(e.pointerId); } catch (err) {}
      e.preventDefault(); e.stopPropagation();
    });
    handle.addEventListener('pointermove', function (e) { if (dragging) fromPointer(e); });
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(function (t) { handle.addEventListener(t, function () { dragging = false; }); });
    /* In split view a press anywhere on the picture moves the line; otherwise pressing and holding shows the original. */
    var holdT = 0, holding = false;
    box.addEventListener('pointerdown', function (e) {
      if (e.button || !box.classList.contains('is-ready')) return;
      if (ST.view === 'split') {
        dragging = true;
        try { handle.setPointerCapture(e.pointerId); } catch (err) {}
        fromPointer(e);
        e.preventDefault();
        return;
      }
      if (ST.zoom) return;   /* zoomed in: the press pans (native scroll) */
      clearTimeout(holdT);
      holdT = setTimeout(function () { holding = true; showBefore(true); }, e.pointerType === 'mouse' ? 0 : 140);
    });
    function endHold() { clearTimeout(holdT); if (holding) { holding = false; showBefore(false); } }
    ['pointerup', 'pointercancel', 'pointerleave'].forEach(function (t) { box.addEventListener(t, endHold); });
    box.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    splitRange.addEventListener('input', function () { setSplit(Number(splitRange.value)); });
    var hold = $('rx-hold');
    hold.addEventListener('pointerdown', function (e) { if (e.button) return; e.preventDefault(); try { hold.setPointerCapture(e.pointerId); } catch (err) {} showBefore(true); });
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(function (t) { hold.addEventListener(t, function () { showBefore(false); }); });
    hold.addEventListener('keydown', function (e) { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); showBefore(true); } });
    hold.addEventListener('keyup', function (e) { if (e.key === ' ' || e.key === 'Enter') showBefore(false); });
    hold.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    $('rx-compare-btn').addEventListener('click', function () { setView(ST.view === 'split' ? 'after' : 'split'); });
  }
  function showBefore(on) {
    box.classList.toggle('is-holding', !!on);
    $('rx-hold').setAttribute('aria-pressed', String(!!on));
  }

  /* ---------- Looks tab ----------
     Each card shows the finished look only, on the whole picture; with a mouse or the keyboard a small eye button on
     the card shows the picture without it. The picture is the person's photo when one is open, else one of the six sample
     photos, a different one card to card. Cards draw lazily (in view, one at a time, when the page is
     idle) on small canvases, cached per look and picture, so scrolling stays smooth. */
  var CARD_W = 360, CARD_H = 270;
  /* With the person's photo open the cards take the photo's own shape (a portrait photo gets portrait cards), drawn whole,
     never cut to 4:3. The card's frame follows the photo between 2:3 and 16:9; a taller or wider photo sits whole inside
     that frame. Each card picture keeps about the pixels of a 4:3 card, so a portrait card costs no more to draw. */
  var CARD_MIN_AR = 2 / 3, CARD_MAX_AR = 16 / 9;
  function photoAr() { return ST.photo ? ST.photo.width / ST.photo.height : CARD_W / CARD_H; }
  function cardAr() { return Math.max(CARD_MIN_AR, Math.min(CARD_MAX_AR, photoAr())); }
  function fitCard(src) {
    var ar = src.width / src.height, w = Math.round(Math.sqrt(CARD_W * CARD_H * ar)), h = Math.round(w / ar);
    w = Math.max(1, Math.min(src.width, w)); h = Math.max(1, Math.min(src.height, h));
    var c = document.createElement('canvas'); c.width = w; c.height = h;
    var x = c.getContext('2d'); x.imageSmoothingQuality = 'high';
    x.drawImage(src, 0, 0, w, h);
    return c;
  }
  var thumbs = {};     /* look key -> object URL of the look's picture */
  var bases = {};      /* picture key -> Promise<{ canvas, url }> (the original) */
  var tq = [], tbusy = false;
  var idleRun = window.requestIdleCallback ? function (f) { requestIdleCallback(f, { timeout: 250 }); } : function (f) { setTimeout(f, 16); };
  function coverCrop(src, w, h) {
    var c = document.createElement('canvas'); c.width = w; c.height = h;
    var k = Math.max(w / src.width, h / src.height), sw = w / k, sh = h / k;
    var x = c.getContext('2d'); x.imageSmoothingQuality = 'high';
    x.drawImage(src, (src.width - sw) / 2, (src.height - sh) / 2, sw, sh, 0, 0, w, h);
    return c;
  }
  function blobUrl(cv) { return new Promise(function (ok) { cv.toBlob(function (b) { ok(b ? URL.createObjectURL(b) : ''); }, 'image/jpeg', 0.84); }); }
  /* The picture a card shows: the open photo, or a sample. */
  function baseKey(sampleId) { return ST.photo ? 'p|' + ST.photoKey : 's|' + sampleId; }
  function baseFor(sampleId) {
    var key = baseKey(sampleId);
    if (!bases[key]) {
      if (!ST.photo) {
        /* A sample: the small picture is already the card's size and is its own original (no re-encode). The browser's
           image cache shares it with the sample buttons and the preload in the page head. */
        var small = sampleUrl(sampleId);
        bases[key] = loadImg(small).then(function (img) { return { canvas: coverCrop(img, CARD_W, CARD_H), url: small }; }, function () {
          return fetchCover(sampleId).then(function (f) { return LE.load(f); }).then(function (cv) { var c = coverCrop(cv, CARD_W, CARD_H); cv.width = 0; cv.height = 0; return blobUrl(c).then(function (u) { return { canvas: c, url: u }; }); });
        });
        bases[key].catch(function () { delete bases[key]; });
        return bases[key];
      }
      var made = Promise.resolve(fitCard(ST.photo));
      bases[key] = made.then(function (cv) { return blobUrl(cv).then(function (u) { return { canvas: cv, url: u }; }); });
      bases[key].catch(function () { delete bases[key]; });
    }
    return bases[key];
  }
  /* A new photo: the cards of the last one are not needed any more. */
  function dropPhotoThumbs() {
    Object.keys(thumbs).forEach(function (k) { if (/^p\|/.test(k)) { if (thumbs[k]) URL.revokeObjectURL(thumbs[k]); delete thumbs[k]; } });
    Object.keys(bases).forEach(function (k) { if (/^p\|/.test(k)) { bases[k].then(function (b) { URL.revokeObjectURL(b.url); b.canvas.width = 0; }, function () {}); delete bases[k]; } });
  }
  function pumpThumbs() {
    if (tbusy) return;
    var job = tq.shift();
    if (!job) return;
    tbusy = true;
    /* The next card follows at the next idle moment, or within 40 ms (the 250 ms wait of the page idle timer left
       visible cards blank for seconds on a busy phone). */
    var next = function () { tbusy = false; if (window.requestIdleCallback) requestIdleCallback(pumpThumbs, { timeout: 40 }); else setTimeout(pumpThumbs, 0); };
    job().then(next, next);
  }
  function lookKey(wf, bk) { return bk + '|' + wf.metadata.id + '|' + JSON.stringify(wf.steps).length + '|' + (wf.fx ? JSON.stringify(wf.fx).length : 0); }
  function thumbFor(tile, wf) {
    var sample = tile._sample, bk = baseKey(sample), key = lookKey(wf, bk);
    if (thumbs[key] != null) { showThumb(tile, thumbs[key]); return; }
    tq.push(function () {
      if (bk !== baseKey(sample) || !tile.isConnected) return Promise.resolve();
      if (thumbs[key] != null) { showThumb(tile, thumbs[key]); return Promise.resolve(); }
      return baseFor(sample).then(function (b) {
        return fullLook(wf).then(function (full) {
          return render(b.canvas, lookAt(full, defaultStrength(full)));
        }).then(function (res) {
          return blobUrl(res.canvas).then(function (u) { release(res.canvas); thumbs[key] = u; });
        }).then(function () { if (bk === baseKey(sample)) showThumb(tile, thumbs[key]); });
      }).catch(function () { tile.classList.add('is-failed'); });
    });
    pumpThumbs();
  }
  function showThumb(tile, url) {
    if (!url) { tile.classList.add('is-failed'); return; }
    var img = tile.querySelector('.rx-tile-art img');
    img.onload = function () { tile.classList.add('is-ready'); };
    img.src = url;
  }
  /* The small eye button on a card: hold it, or click it (Enter on the keyboard), to see the original there; let go,
     or click again, for the look. It never picks the card. */
  function wirePeek(btn, show) {
    var on = false, was = false, at = 0;
    function set(v) { if (v === on) return; on = v; btn.setAttribute('aria-pressed', String(v)); show(v); }
    btn.addEventListener('pointerdown', function (e) {
      if (e.button) return;
      was = on; at = Date.now();
      try { btn.setPointerCapture(e.pointerId); } catch (err) {}
      set(true);
    });
    btn.addEventListener('pointercancel', function () { set(false); });
    btn.addEventListener('click', function (e) { e.stopPropagation(); set(e.detail ? !was && Date.now() - at < 350 : !on); });
    return set;
  }
  /* The original in a card: the card's own base picture, put there the first time it is asked for. */
  function showOriginal(tile, on) {
    tile.classList.toggle('is-orig', on);
    if (!on || tile.querySelector('img.is-before')) return;
    baseFor(tile._sample).then(function (b) {
      if (tile.querySelector('img.is-before')) return;
      var img = document.createElement('img');
      img.alt = ''; img.className = 'is-before'; img.src = b.url;
      tile.querySelector('.rx-tile-art').appendChild(img);
    }, function () {});
  }
  var EYE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/></svg>';
  function defaultStrength(wf) { return wf.parameters && wf.parameters[0] && wf.parameters[0].default != null ? wf.parameters[0].default : 100; }
  /* A look alone at a strength, as a composed recipe (for thumbnails). */
  function lookAt(wf, strength) {
    var k = strength / 100;
    return {
      metadata: wf.metadata, compatibility: wf.compatibility,
      steps: (wf.steps || []).map(function (s) { var c = clone(s); c.parameters = foldParams(c.operation, c.parameters, k); return c; }),
      fx: isX(wf) ? R2.scale(wf.fx || [], strength) : null
    };
  }
  var tio = 'IntersectionObserver' in window ? new IntersectionObserver(function (entries) {
    entries.forEach(function (e) { if (e.isIntersecting) { tio.unobserve(e.target); thumbFor(e.target, e.target._wf); } });
  /* Root: the panel that scrolls the cards. With the page as root the panel's edge clips them first, so the margin never
     reached the next row and the cards just under the edge (on a phone, the whole second row) stayed blank until scrolled. */
  }, { root: $('rx-panel'), rootMargin: '240px 0px' }) : null;
  function paintGroups() {
    var g = $('rx-groups');
    var mineN = LE.userRecipes.all().length;
    var list = GROUPS.filter(function (x) { return x.id !== 'mine' || mineN; });
    if (/^cat:/.test(ST.group)) list.unshift({ id: ST.group, label: R.categoryLabel(ST.group.slice(4)) });
    g.innerHTML = list.map(function (x) {
      return '<button type="button" class="rx-chip" data-group="' + esc(x.id) + '" aria-pressed="' + (ST.group === x.id) + '">' + esc(x.label) + '</button>';
    }).join('');
    g.querySelectorAll('button').forEach(function (b) { b.addEventListener('click', function () { ST.group = b.dataset.group; paintGroups(); paintLooks(); }); });
  }
  function groupLabel(wf) {
    if (isX(wf)) return 'Expert look';
    if (LE.userRecipes.get(wf.metadata.id) && !R.isBuiltin(wf.metadata.id)) return 'Yours';
    return R.categoryLabel(wf.metadata.category) || 'Look';
  }
  /* The look being applied: its card is busy until the look is on the photo. By id, because the cards can be drawn again
     meanwhile (a sample photo opening first). '' is the Original card. */
  var pendingLook = null;
  function lookBusy(id) {
    pendingLook = id;
    paintPending();
    return function () { if (pendingLook === id) { pendingLook = null; paintPending(); } };
  }
  function paintPending() {
    document.querySelectorAll('#rx-looks .rx-tile').forEach(function (x) {
      var on = pendingLook != null && (x.dataset.id || '') === pendingLook;
      if (on) { x.setAttribute('aria-busy', 'true'); x.classList.add('is-busy'); }
      else if (x.hasAttribute('aria-busy')) { x.removeAttribute('aria-busy'); x.classList.remove('is-busy'); }
    });
  }
  function paintPressed() {
    document.querySelectorAll('#rx-looks .rx-tile').forEach(function (x) {
      var id = x.dataset.id || '', want = pendingLook != null ? pendingLook : (ST.look ? ST.look.metadata.id : '');
      x.setAttribute('aria-pressed', String(id === want));
    });
  }
  var looksSig = '';
  function paintLooks(force) {
    var grid = $('rx-looks');
    var q = ST.q;
    var list = (q ? library().concat(LE.userRecipes.all()) : listFor(ST.group)).filter(function (wf) {
      if (!q) return true;
      return (wf.metadata.name + ' ' + (wf.metadata.description || '') + ' ' + (wf.metadata.tags || []).join(' ') + ' ' + R.categoryLabel(wf.metadata.category)).toLowerCase().indexOf(q) >= 0;
    });
    /* The same cards on the same picture: only the marks change. Drawing them again made every card blink back to its
       skeleton each time a look was chosen. */
    var sig = baseKey(SAMPLES[0].id) + '#' + list.map(function (wf) { return lookKey(wf, ''); }).join(',');
    if (!force && sig === looksSig && grid.children.length) { paintPressed(); paintPending(); paintStrength(); return; }
    looksSig = sig;
    grid.innerHTML = '';
    /* The cards' shape: the photo's own (see cardAr), or 4:3 for the sample pictures. Set before the cards are added, so
       their skeletons already have the shape of what arrives. */
    grid.classList.toggle('is-photo', !!ST.photo);
    if (ST.photo) grid.style.setProperty('--rx-card-ar', String(Math.round(cardAr() * 10000) / 10000)); else grid.style.removeProperty('--rx-card-ar');
    grid.classList.toggle('is-tall', !!ST.photo && cardAr() < 0.95);
    if (tio) tio.disconnect();
    tq.length = 0;
    var none = document.createElement('button');
    none.type = 'button';
    none.className = 'rx-tile is-none';
    none.setAttribute('aria-pressed', String(!ST.look));
    none.innerHTML = '<span class="rx-tile-art"><img alt=""></span><span class="rx-tile-t"><span class="rx-tile-name">Original</span><span class="rx-tile-g">No look</span></span>';
    none._sample = SAMPLES[0].id;
    none.addEventListener('click', function () { var done = lookBusy(''); paintPressed(); chooseLook(null).then(done, done); });
    grid.appendChild(none);
    baseFor(none._sample).then(function (b) { if (none.isConnected) showThumb(none, b.url); }, function () { none.classList.add('is-failed'); });
    list.forEach(function (wf, i) {
      var t = document.createElement('button');
      t.type = 'button';
      t.className = 'rx-tile';
      t.dataset.id = wf.metadata.id;
      t.setAttribute('aria-pressed', String(!!ST.look && ST.look.metadata.id === wf.metadata.id));
      t.setAttribute('aria-label', wf.metadata.name + ', ' + groupLabel(wf));
      t.innerHTML = '<span class="rx-tile-art"><img alt="" class="is-after">' + (isX(wf) ? '<span class="rx-xtag">Expert</span>' : '') + '</span>' +
        '<span class="rx-tile-t"><span class="rx-tile-name">' + esc(wf.metadata.name) + '</span><span class="rx-tile-g">' + esc(groupLabel(wf)) + '</span></span>';
      t._wf = wf;
      t._sample = SAMPLES[(i + 1) % SAMPLES.length].id;
      /* The card answers at once (pressed, then busy with its sweep) and stays busy until the look is on the photo. */
      t.addEventListener('click', function () {
        if (pendingLook === wf.metadata.id) return;
        var m = LE.userRecipes.get(wf.metadata.id) && !R.isBuiltin(wf.metadata.id) ? 'mine' : 'builtin';
        peek(false);
        var done = lookBusy(wf.metadata.id);
        paintPressed();
        ensurePhoto(wf, t._sample).then(function () { return chooseLook(wf, m); }).then(done, done);
      });
      /* The Original button sits over the picture, beside the card's own button (never inside it). */
      var box = document.createElement('div');
      box.className = 'rx-card';
      box.appendChild(t);
      box.insertAdjacentHTML('beforeend', '<span class="rx-over"><button type="button" class="rx-orig" aria-pressed="false" aria-label="Show original: ' + esc(wf.metadata.name) + '" title="Show original">' + EYE + '</button></span>');
      var peek = wirePeek(box.querySelector('.rx-orig'), function (on) { showOriginal(t, on); });
      grid.appendChild(box);
      if (tio) tio.observe(t); else thumbFor(t, wf);
    });
    $('rx-looks-empty').hidden = list.length > 0;
    $('rx-looks-count').textContent = list.length + (list.length === 1 ? ' look' : ' looks');
    paintPending();
    paintStrength();
  }
  function paintStrength() {
    var bar = $('rx-strength-box');
    bar.hidden = !ST.look;
    if (!ST.look) return;
    $('rx-look-name').textContent = ST.look.metadata.name;
    $('rx-strength').value = String(ST.strength);
    $('rx-strength-val').textContent = ST.strength + '%';
  }
  var lookToken = 0;
  /* Choose a look: it replaces the previous look; your adjustments, crop and rotation stay. */
  function chooseLook(wf, mode, opts) {
    opts = opts || {};
    var t = ++lookToken;
    document.querySelectorAll('#rx-looks .rx-tile').forEach(function (x) { x.setAttribute('aria-pressed', String(wf ? x.dataset.id === wf.metadata.id : x.classList.contains('is-none'))); });
    if (!wf) {
      ST.look = null; ST.mode = null; ST.rows = []; ST.fx = []; ST.strength = 100; ST.savedId = null;
      if (!opts.keepName) ST.name = '';
      return afterLook(opts);
    }
    stage.classList.add('is-busy');
    shimOn(isX(wf) ? 'Applying the Expert look on this device' : 'Applying the look on this device');
    return fullLook(wf).then(function (full) {
      if (t !== lookToken) return;
      ST.look = clone(full);
      ST.mode = mode || 'builtin';
      ST.rows = (full.steps || []).map(function (s) { return { step: clone(s), k: 1 }; });
      ST.fx = clone(full.fx || []);
      ST.strength = opts.strength != null ? opts.strength : defaultStrength(full);
      ST.savedId = ST.mode === 'mine' ? full.metadata.id : null;
      if (!opts.keepName) ST.name = full.metadata.name;
      return afterLook(opts);
    }, function (err) {
      if (t !== lookToken) return;
      stage.classList.remove('is-busy');
      shimOff();
      say((err && err.message) || 'That look could not be opened here.');
    });
  }
  function afterLook(opts) {
    paintAll();
    if (!opts.noCommit) commit();
    var drawn = renderAfter();
    if (ST.look && (ST.mode === 'builtin' || ST.mode === 'mine')) history.replaceState(null, '', location.pathname + location.search + '#' + ST.look.metadata.id);
    else if (!ST.look && !/r=/.test(location.hash)) history.replaceState(null, '', location.pathname + location.search);
    return drawn;
  }

  /* ---------- Adjust tab ---------- */
  function paintAdjust() {
    var host = $('rx-adjust');
    if (host._built) { syncAdjust(); return; }
    host._built = true;
    host.innerHTML = ADJ.map(function (g) {
      return '<section class="rx-sec"><h3 class="rx-h3">' + esc(g.group) + '</h3>' + g.items.map(function (it) {
        var sp = adjSpec(it[0]);
        return '<div class="rx-sl" data-key="' + it[0] + '"><div class="rx-sl-top"><label for="rx-a-' + it[0] + '">' + esc(it[1]) + '</label><output id="rx-a-' + it[0] + '-v"></output>' +
          '<button type="button" class="rx-reset" data-reset="' + it[0] + '" aria-label="Reset ' + esc(it[1]) + '">Reset</button></div>' +
          '<input type="range" id="rx-a-' + it[0] + '" min="' + sp.min + '" max="' + sp.max + '" step="' + sp.step + '"' + (/Hue$/.test(it[0]) ? ' class="is-hue"' : '') + '></div>';
      }).join('') + '</section>';
    }).join('') + '<div class="rx-row rx-pad"><button type="button" class="btn btn-sm" id="rx-adj-reset">Reset all adjustments</button></div>';
    host.querySelectorAll('.rx-sl').forEach(function (row) {
      var key = row.dataset.key, input = row.querySelector('input');
      input.addEventListener('input', function () { ST.adj[key] = Number(input.value); ST.adjOn = true; syncOne(key); renderSoon(); });
      input.addEventListener('change', function () { commit(); paintSteps(); });
      input.addEventListener('dblclick', function () { resetAdj(key); });
      row.querySelector('[data-reset]').addEventListener('click', function () { resetAdj(key); });
    });
    $('rx-adj-reset').addEventListener('click', function () { ST.adj = {}; syncAdjust(); renderSoon(); commit(); paintSteps(); });
    syncAdjust();
  }
  function resetAdj(key) { delete ST.adj[key]; syncOne(key); renderSoon(); commit(); paintSteps(); }
  function syncOne(key) {
    var sp = adjSpec(key), v = ST.adj[key] != null ? ST.adj[key] : sp.rest;
    var input = $('rx-a-' + key);
    if (!input) return;
    input.value = String(v);
    $('rx-a-' + key + '-v').textContent = adjText(key, v);
    var changed = ST.adj[key] != null && ST.adj[key] !== sp.rest;
    input.closest('.rx-sl').classList.toggle('is-changed', changed);
    input.closest('.rx-sl').querySelector('[data-reset]').disabled = !changed;
  }
  function syncAdjust() { ADJ.forEach(function (g) { g.items.forEach(function (it) { syncOne(it[0]); }); }); }

  /* ---------- Crop and rotate tab ---------- */
  function paintCrop() {
    var g = ST.geo;
    document.querySelectorAll('#rx-aspects button').forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.aspect === g.aspect)); });
    $('rx-flip-h').setAttribute('aria-pressed', String(!!g.flipH));
    $('rx-flip-v').setAttribute('aria-pressed', String(!!g.flipV));
    $('rx-rot-val').textContent = g.rot ? g.rot + '°' : 'Not rotated';
  }
  function setGeo(patch) {
    Object.keys(patch).forEach(function (k) { ST.geo[k] = patch[k]; });
    paintCrop(); paintSteps();
    commit();
    renderBefore();
  }
  function wireCrop() {
    $('rx-aspects').innerHTML = ASPECTS.map(function (a) { return '<button type="button" class="rx-chip" data-aspect="' + a[0] + '" aria-pressed="false">' + a[1] + '</button>'; }).join('');
    $('rx-aspects').querySelectorAll('button').forEach(function (b) { b.addEventListener('click', function () { setGeo({ aspect: b.dataset.aspect }); }); });
    $('rx-rot-l').addEventListener('click', function () { setGeo({ rot: (ST.geo.rot + 270) % 360 }); });
    $('rx-rot-r').addEventListener('click', function () { setGeo({ rot: (ST.geo.rot + 90) % 360 }); });
    $('rx-flip-h').addEventListener('click', function () { setGeo({ flipH: !ST.geo.flipH }); });
    $('rx-flip-v').addEventListener('click', function () { setGeo({ flipV: !ST.geo.flipV }); });
    $('rx-geo-reset').addEventListener('click', function () { setGeo({ rot: 0, flipH: false, flipV: false, aspect: 'original' }); });
  }

  /* ---------- Steps tab ---------- */
  function stepValue(s, k) {
    var p = foldParams(s.operation, s.parameters, k == null ? 1 : k);
    var keys = Object.keys(p);
    if (s.operation === 'split-tone') return 'shadows ' + Math.round(p.shadowAmount || 0) + ', highlights ' + Math.round(p.highlightAmount || 0);
    if (s.operation === 'levels') return Math.round(p.black || 0) + ' to ' + Math.round(p.white == null ? 255 : p.white);
    if (s.operation === 'resize' && p.maxWidth) return 'up to ' + p.maxWidth + ' px';
    if (s.operation === 'filter') return p.name + (p.intensity != null ? ' ' + Math.round(p.intensity) + '%' : '');
    if (s.operation === 'adjust') return keys.length + (keys.length === 1 ? ' setting' : ' settings');
    if (keys.length === 1 && typeof p[keys[0]] === 'number') { var v = Math.round(p[keys[0]] * 100) / 100; return (v > 0 && keys[0] === 'value' ? '+' : '') + v; }
    return '';
  }
  var ICON = {
    up: '<path d="m6 15 6-6 6 6"/>', down: '<path d="m6 9 6 6 6-6"/>', trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
    grip: '<circle cx="9" cy="6" r="1.2"/><circle cx="15" cy="6" r="1.2"/><circle cx="9" cy="12" r="1.2"/><circle cx="15" cy="12" r="1.2"/><circle cx="9" cy="18" r="1.2"/><circle cx="15" cy="18" r="1.2"/>'
  };
  function icon(n) { return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + ICON[n] + '</svg>'; }
  function paintSteps() {
    var ol = $('rx-steps');
    ol.innerHTML = '';
    var fixed = geoSteps(ST.photo);
    fixed.forEach(function (s) {
      var li = document.createElement('li');
      li.className = 'rx-step is-fixed';
      li.innerHTML = '<span class="rx-step-t"><b>' + esc(s.label) + '</b><span class="rx-step-v">Crop and rotate</span></span>' +
        '<span class="rx-step-ctl"><button type="button" class="btn btn-sm" data-remove>Remove</button></span>';
      li.querySelector('[data-remove]').addEventListener('click', function () {
        if (s.id === 'my-rotate') setGeo({ rot: 0 }); else if (s.id === 'my-flip-h') setGeo({ flipH: false }); else if (s.id === 'my-flip-v') setGeo({ flipV: false }); else setGeo({ aspect: 'original' });
      });
      ol.appendChild(li);
    });
    ST.rows.forEach(function (r, i) {
      var s = r.step, on = s.enabled !== false, sc = scalable(s);
      var li = document.createElement('li');
      li.className = 'rx-step' + (on ? '' : ' is-off');
      li.dataset.i = String(i);
      li.innerHTML =
        '<button type="button" class="rx-grip" data-sheet-nodrag aria-label="Move ' + esc(s.label) + ' (drag, or use the arrow keys)">' + icon('grip') + '</button>' +
        '<span class="rx-step-t"><b>' + esc(s.label) + '</b><span class="rx-step-v">' + esc(stepValue(s, r.k * lookStrength())) + '</span></span>' +
        '<span class="rx-step-ctl">' +
          '<button type="button" class="rx-ib rx-up" aria-label="Move ' + esc(s.label) + ' up"' + (i ? '' : ' disabled') + '>' + icon('up') + '</button>' +
          '<button type="button" class="rx-ib rx-down" aria-label="Move ' + esc(s.label) + ' down"' + (i < ST.rows.length - 1 ? '' : ' disabled') + '>' + icon('down') + '</button>' +
          '<label class="rx-switch"><input type="checkbox" role="switch" class="native"' + (on ? ' checked' : '') + ' aria-label="' + esc(s.label) + ' on"><i aria-hidden="true"></i></label>' +
          '<button type="button" class="rx-ib rx-del" aria-label="Remove ' + esc(s.label) + '">' + icon('trash') + '</button>' +
        '</span>' +
        (sc ? '<div class="rx-step-k"><label for="rx-k-' + i + '">Strength</label><input type="range" id="rx-k-' + i + '" min="0" max="150" step="5" value="' + Math.round(r.k * 100) + '"' + (on ? '' : ' disabled') + '><output>' + Math.round(r.k * 100) + '%</output></div>' : '');
      ol.appendChild(li);
      var sw = li.querySelector('input[type=checkbox]');
      sw.addEventListener('change', function () { s.enabled = sw.checked; paintSteps(); renderSoon(); commit(); });
      var kIn = li.querySelector('.rx-step-k input');
      if (kIn) {
        kIn.addEventListener('input', function () {
          r.k = Number(kIn.value) / 100;
          li.querySelector('.rx-step-k output').textContent = kIn.value + '%';
          li.querySelector('.rx-step-v').textContent = stepValue(s, r.k * lookStrength());
          renderSoon();
        });
        kIn.addEventListener('change', commit);
        kIn.addEventListener('dblclick', function () { r.k = 1; paintSteps(); renderSoon(); commit(); });
      }
      li.querySelector('.rx-up').addEventListener('click', function () { move(i, i - 1, '.rx-up'); });
      li.querySelector('.rx-down').addEventListener('click', function () { move(i, i + 1, '.rx-down'); });
      li.querySelector('.rx-del').addEventListener('click', function () { ST.rows.splice(i, 1); paintSteps(); renderSoon(); commit(); say('Removed “' + s.label + '”. Undo brings it back.'); });
      dragHandle(li.querySelector('.rx-grip'), li, i);
    });
    ST.fx.forEach(function (e) {
      var li = document.createElement('li');
      var on = e.on !== false;
      li.className = 'rx-step is-fx' + (on ? '' : ' is-off');
      var label = R2 ? R2.effectLabel(e.type) : e.type;
      li.innerHTML = '<span class="rx-step-t"><b>' + esc(label) + '</b><span class="rx-step-v">Expert effect' + (e.mask ? ', on part of the photo' : '') + '</span></span>' +
        '<span class="rx-step-ctl"><label class="rx-switch"><input type="checkbox" role="switch" class="native"' + (on ? ' checked' : '') + ' aria-label="' + esc(label) + ' on"><i aria-hidden="true"></i></label></span>';
      var sw = li.querySelector('input');
      sw.addEventListener('change', function () { e.on = sw.checked; li.classList.toggle('is-off', !sw.checked); renderSoon(); commit(); });
      ol.appendChild(li);
    });
    var a = adjStep();
    if (a || ST.adjOn === false) {
      var li = document.createElement('li');
      var on = ST.adjOn !== false;
      li.className = 'rx-step is-adj' + (on ? '' : ' is-off');
      li.innerHTML = '<span class="rx-step-t"><b>My adjustments</b><span class="rx-step-v">' + (a ? esc(stepValue(a)) : 'Switched off') + '</span></span>' +
        '<span class="rx-step-ctl"><button type="button" class="btn btn-sm" data-edit>Edit</button><label class="rx-switch"><input type="checkbox" role="switch" class="native"' + (on ? ' checked' : '') + ' aria-label="My adjustments on"><i aria-hidden="true"></i></label></span>';
      li.querySelector('[data-edit]').addEventListener('click', function () { setTab('adjust'); });
      li.querySelector('input').addEventListener('change', function (ev) { ST.adjOn = ev.target.checked; paintSteps(); renderSoon(); commit(); });
      ol.appendChild(li);
    }
    var n = ol.children.length;
    $('rx-steps-empty').hidden = n > 0;
    $('rx-steps-count').textContent = n + (n === 1 ? ' step' : ' steps');
  }
  function move(from, to, focusSel) {
    var rows = ST.rows;
    if (to < 0 || to >= rows.length || from === to) return;
    var r = rows.splice(from, 1)[0];
    rows.splice(to, 0, r);
    paintSteps();
    var moved = $('rx-steps').querySelector('.rx-step[data-i="' + to + '"]');
    var f = moved && (focusSel ? moved.querySelector(focusSel) : moved.querySelector('.rx-grip'));
    if (f && f.disabled) f = moved.querySelector('.rx-grip');
    if (f) f.focus({ preventScroll: true });
    renderSoon(); commit();
  }
  function dragHandle(handle, li, from) {
    handle.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowUp') { e.preventDefault(); move(from, from - 1); }
      else if (e.key === 'ArrowDown') { e.preventDefault(); move(from, from + 1); }
    });
    handle.addEventListener('pointerdown', function (e) {
      if (e.button) return;
      e.preventDefault();
      var ol = $('rx-steps');
      var startY = e.clientY, target = from;
      li.classList.add('is-drag');
      try { handle.setPointerCapture(e.pointerId); } catch (err) {}
      function onMove(ev) {
        li.style.transform = 'translateY(' + (ev.clientY - startY) + 'px)';
        target = 0;
        [].forEach.call(ol.querySelectorAll('.rx-step[data-i]'), function (row) { if (row === li) return; var b = row.getBoundingClientRect(); if (ev.clientY > b.top + b.height / 2) target++; });
      }
      function onUp() {
        handle.removeEventListener('pointermove', onMove);
        handle.removeEventListener('pointerup', onUp);
        handle.removeEventListener('pointercancel', onUp);
        li.classList.remove('is-drag');
        li.style.transform = '';
        if (target !== from) move(from, target); else handle.focus({ preventScroll: true });
      }
      handle.addEventListener('pointermove', onMove);
      handle.addEventListener('pointerup', onUp);
      handle.addEventListener('pointercancel', onUp);
    });
  }

  /* ---------- Save and share tab ---------- */
  function isSaved(wf) {
    var mine = LE.userRecipes.get(wf.metadata.id);
    return !!mine && JSON.stringify(mine.steps) === JSON.stringify(wf.steps) && JSON.stringify(mine.fx || null) === JSON.stringify(wf.fx || null);
  }
  function paintSave() {
    $('rx-name').value = ST.name || (ST.look ? ST.look.metadata.name : '');
    var cur = current();
    var none = !cur;
    ['rx-save', 'rx-file-dl', 'rx-share', 'rx-studio-open'].forEach(function (id) { $(id).disabled = none; });
    $('rx-save-none').hidden = !none;
    $('rx-save').querySelector('span').textContent = ST.savedId && ST.mode === 'mine' ? 'Save changes' : 'Save to this device';
    var banner = $('rx-banner');
    var ext = ST.mode === 'shared' || ST.mode === 'import';
    banner.hidden = !ext;
    if (ext) banner.textContent = (ST.mode === 'shared' ? 'Shared with you' : 'Imported') + ': checked and safe to use. Save it to keep it.';
    paintMine();
  }
  function refreshJson() {
    var pre = $('rx-json');
    if (!pre || $('rx-panel').dataset.tab !== 'save') return;
    var cur = current();
    pre.textContent = cur ? R.stringify(cur) : '';
  }
  function saveHere() {
    var cur = current();
    if (!cur) { say('Choose a look or make an adjustment first.'); return; }
    var copy = clone(cur);
    copy.metadata.name = String($('rx-name').value || '').trim().slice(0, 80) || copy.metadata.name;
    if (copy.metadata.author === 'JustEdit') copy.metadata.author = 'You';
    var ext = ST.mode === 'shared' || ST.mode === 'import';
    if (ST.mode === 'mine' && ST.savedId) copy.metadata.id = ST.savedId;
    else if (ext && !R.isBuiltin(copy.metadata.id) && !LE.userRecipes.get(copy.metadata.id)) { /* a friend's recipe keeps its own id */ }
    else { copy.metadata.id = LE.userRecipes.freeId(copy.metadata.name); copy.metadata.category = 'personal'; }
    try {
      var saved = LE.userRecipes.save(copy);
      /* The saved recipe becomes the look; its values already carry every strength. */
      ST.look = clone(saved); ST.mode = 'mine'; ST.savedId = saved.metadata.id; ST.name = saved.metadata.name;
      ST.rows = []; ST.fx = clone(saved.fx || []); ST.strength = 100; ST.adj = {}; ST.adjOn = true; ST.geo = { rot: 0, flipH: false, flipV: false, aspect: 'original' };
      ST.rows = (saved.steps || []).map(function (s) { return { step: clone(s), k: 1 }; });
      lastSnap = null; ST.undo.length = 0; ST.redo.length = 0; commit(); ST.dirty = false;
      paintAll(); renderBefore();
      history.replaceState(null, '', location.pathname + location.search + '#' + saved.metadata.id);
      say('Saved “' + saved.metadata.name + '” on this device. It is in the Design Studio’s Recipes panel too.');
    } catch (err) { say(err.message); }
  }
  function downloadRecipe() {
    var cur = current();
    if (!cur) return;
    cur.metadata.name = String($('rx-name').value || '').trim().slice(0, 80) || cur.metadata.name;
    save(new Blob([R.stringify(cur)], { type: 'application/json' }), LE.files.nameFor(R.slug(cur.metadata.name) || cur.metadata.id, 'recipe'));
  }
  function qrSvg(text) {
    var q = window.qrcode;
    if (!q) return '';
    if (q.stringToBytesFuncs && q.stringToBytesFuncs['UTF-8']) q.stringToBytes = q.stringToBytesFuncs['UTF-8'];
    var qr = q(0, 'L');
    qr.addData(text, 'Byte');
    qr.make();
    var n = qr.getModuleCount(), m = 4, d = '';
    for (var y = 0; y < n; y++) for (var x = 0; x < n; x++) if (qr.isDark(y, x)) d += 'M' + (x + m) + ' ' + (y + m) + 'h1v1h-1z';
    return '<svg viewBox="0 0 ' + (n + 2 * m) + ' ' + (n + 2 * m) + '" role="img" aria-label="QR code for the recipe link" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="#fff"/><path d="' + d + '" fill="#17131F"/></svg>';
  }
  function share() {
    var box = $('rx-sharebox');
    var cur = current();
    if (!cur) return;
    cur.metadata.name = String($('rx-name').value || '').trim().slice(0, 80) || cur.metadata.name;
    box.hidden = false;
    box.innerHTML = '<p class="rx-muted">Making a private link…</p>';
    var done = busyOn($('rx-share'));
    R.encodeLink(cur, { base: new URL(ROOT + 'recipes/studio/', location.href).href }).then(function (link) {
      done();
      box.innerHTML = '<p class="rx-muted">The recipe travels after the <b>#</b>, which browsers never send to a server. No photo is included.</p>' +
        '<div class="rx-linkrow"><input class="input" readonly aria-label="Recipe link" value="' + esc(link.url) + '"><button type="button" class="btn btn-sm" id="rx-copy"><span>Copy link</span></button></div>' +
        (navigator.share ? '<div class="rx-row"><button type="button" class="btn btn-sm" id="rx-native"><span>Share with an app</span></button></div>' : '') +
        (link.url.length <= 1200 && window.qrcode ? '<div class="rx-qr">' + qrSvg(link.url) + '<small>Scan to open this recipe on a phone</small></div>' : '');
      var input = box.querySelector('input');
      input.addEventListener('focus', function () { input.select(); });
      $('rx-copy').addEventListener('click', function () {
        var done = function () { $('rx-copy').querySelector('span').textContent = 'Copied'; say('Link copied'); };
        if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(link.url).then(done, function () { input.select(); say('Press Ctrl+C to copy'); });
        else { input.select(); try { document.execCommand('copy'); done(); } catch (e) { say('Press Ctrl+C to copy'); } }
      });
      if ($('rx-native')) $('rx-native').addEventListener('click', function () {
        var file = new File([R.stringify(cur)], LE.files.nameFor(cur.metadata.id, 'recipe'), { type: 'application/json' });
        var data = { title: cur.metadata.name, text: 'A JustEdit recipe: ' + cur.metadata.name };
        if (navigator.canShare && navigator.canShare({ files: [file] })) data.files = [file]; else data.url = link.url;
        navigator.share(data).catch(function () {});
      });
    }, function (err) { done(); box.innerHTML = '<p class="rx-error">' + esc(err.message) + '</p>'; });
  }
  function openStudio() {
    var wf = current();
    if (!wf) return;
    var btn = $('rx-studio-open');
    if (btn.getAttribute('aria-busy') === 'true') return;
    var done = busyOn(btn);
    var src = ST.photoFull ? Promise.resolve(ST.photoFull) : Promise.resolve(LE.sample('scene'));
    var name = ST.photo && !ST.sample ? ST.photoName : 'sample.jpg';
    src.then(function (canvas) { return LE.toBlob(canvas, 'image/jpeg', 0.92); }).then(function (blob) {
      if (isX(wf)) { sessionStorage.setItem('le-recipe-v2', JSON.stringify(wf)); return LE.handoff.put(blob, { name: name }); }
      return LE.handoff.put(blob, { name: name, recipe: wf });
    }).then(function () { location.href = ROOT + 'studio/?tool=recipes'; }, function () { done(); say('The Design Studio could not be opened from here.'); });
  }
  function paintMine() {
    var ul = $('rx-mine');
    var mine = LE.userRecipes.all();
    ul.innerHTML = '';
    mine.forEach(function (wf) {
      var li = document.createElement('li');
      li.className = 'rx-mine-row';
      li.innerHTML = '<span><b>' + esc(wf.metadata.name) + '</b><small>' + (isX(wf) ? 'Expert look' : wf.steps.length + (wf.steps.length === 1 ? ' step' : ' steps')) + '</small></span>' +
        '<button type="button" class="btn btn-sm" data-use>Use</button><button type="button" class="btn btn-sm" data-del>Delete</button>';
      li.querySelector('[data-use]').addEventListener('click', function () { chooseLook(wf, 'mine'); });
      li.querySelector('[data-del]').addEventListener('click', function () {
        LE.userRecipes.remove(wf.metadata.id);
        if (ST.savedId === wf.metadata.id) { ST.savedId = null; ST.mode = 'import'; }
        paintMine(); paintGroups();
        say('Deleted “' + wf.metadata.name + '” from this device');
      });
      ul.appendChild(li);
    });
    $('rx-mine-empty').hidden = mine.length > 0;
  }

  /* ---------- Import ---------- */
  function importText(text) {
    var t = String(text || '').trim();
    if (!t) return Promise.resolve({ ok: false, errors: ['Paste a recipe link or the text of a recipe file.'] });
    if (t.charAt(0) !== '{' && R.linkPayload(t)) return R.decodeLink(t);
    return Promise.resolve(R.validate(t));
  }
  function preview(v, mode) {
    if (!v.ok) return false;
    $('rx-import-error').hidden = true;
    ensurePhoto(v.workflow).then(function () { chooseLook(v.workflow, mode || 'import'); });
    if (v.warnings && v.warnings.length) say(v.warnings.length + ' unknown setting' + (v.warnings.length === 1 ? ' was' : 's were') + ' left out.');
    else say('Recipe checked and opened. Save it to keep it.');
    return true;
  }
  function importFile(file) {
    if (!file) return;
    if (file.size > R.limits.bytes) { showImportError('That file is too large to be a recipe.'); return; }
    file.text().then(function (txt) { var v = R.validate(txt); if (!preview(v)) showImportError(v.errors[0]); });
  }
  function showImportError(msg) {
    setTab('save');
    var e = $('rx-import-error');
    e.hidden = false;
    e.textContent = msg || 'That is not a valid recipe.';
  }
  /* A look needs a picture: the person's photo, else the look's own cover, else a sample. */
  function ensurePhoto(wf, sampleId) {
    if (ST.photo) return Promise.resolve();
    var id = wf && wf.metadata.cover;
    return openSample(sampleId || (coverOk(id) ? id : SAMPLES[0].id), true);
  }

  /* ---------- Download the photo: a panel with format, quality, size, camera details and name (le-recipes-export.js) ---------- */
  var exportJob = null;
  function exportLib() {
    if (LE.recipesExport) return Promise.resolve(LE.recipesExport);
    if (!exportJob) {
      exportJob = LE.lazy(JS_DIR + 'le-recipes-export.js').then(function () { return LE.recipesExport; });
      exportJob.catch(function () { exportJob = null; });
    }
    return exportJob;
  }
  function downloadPhoto() {
    if (!ST.photoFull) { say('Open a photo first.'); return; }
    var btn = $('rx-download');
    if (btn.getAttribute('aria-busy') === 'true') return;
    var done = busyOn(btn);
    exportLib().then(function (X) {
      done();
      X.open({
        base: ST.sample ? 'sample' : String(ST.photoName).replace(/\.[^.]+$/, ''),
        look: R.slug(ST.name || (ST.look && ST.look.metadata.name) || 'edited') || 'edited',
        file: ST.sample ? null : ST.photoFile,
        returnFocus: btn, save: save, say: say,
        /* The full-size result, drawn once while the panel is open. */
        source: function () {
          stage.classList.add('is-saving');
          var w = working('Preparing your download', 200);
          return render(ST.photoFull, compose(ST.photoFull)).then(function (res) {
            w.stop(); stage.classList.remove('is-saving');
            return res.canvas;
          }, function (e) { w.stop(); stage.classList.remove('is-saving'); throw e; });
        },
        done: function (cv) { release(cv); }
      });
    }, function () { done(); say('The download options could not load. Check your connection and try again.'); });
  }

  /* ---------- Batch ---------- */
  var batch = { files: [], running: false, cancel: false };
  function paintBatch() {
    var n = batch.files.length;
    $('rx-batch-list').textContent = n ? n + (n === 1 ? ' photo chosen' : ' photos chosen') : 'No photos chosen yet.';
    $('rx-batch-go').disabled = !n || batch.running || !current();
    $('rx-batch-none').hidden = !!current();
    paintBatchFmt();
  }
  function paintBatchFmt() {
    var n = $('rx-batch-fmt');
    if (LE.recipesExport) { n.textContent = 'Saved as ' + LE.recipesExport.summary(LE.recipesExport.prefs()) + '.'; return; }
    exportLib().then(function (X) { n.textContent = 'Saved as ' + X.summary(X.prefs()) + '.'; }, function () {});
  }
  function runBatch() {
    var wf = current();
    if (!wf || !batch.files.length || batch.running) return;
    batch.running = true; batch.cancel = false;
    var files = batch.files.slice(), out = [], failed = 0, i = 0;
    var bar = $('rx-batch-bar'), txt = $('rx-batch-progress');
    $('rx-batch-run').hidden = false;
    $('rx-batch-go').disabled = true;
    var goDone = busyOn($('rx-batch-go'));
    $('rx-batch-stop').hidden = false;
    var X = LE.recipesExport, o = X.prefs(), look = R.slug(ST.name || (ST.look && ST.look.metadata.name) || wf.metadata.name || 'edited') || 'edited';
    var used = {}, mime = 'image/jpeg';
    var shim = working('Editing photos on this device', 0);
    function next() {
      if (batch.cancel || i >= files.length) return finish();
      var f = files[i++];
      txt.textContent = 'Working on ' + i + ' of ' + files.length + ': ' + f.name;
      bar.style.setProperty('--p', ((i - 1) / files.length * 100) + '%');
      shim.setText('Editing photo ' + i + ' of ' + files.length + ' on this device');
      shim.setProgress((i - 1) / files.length);
      return loadPhoto(f).then(function (cv) {
        var src = Math.max(cv.width, cv.height) > 4096 ? LE.fit(cv, 4096) : cv;
        if (src !== cv) { cv.width = 0; cv.height = 0; }
        return render(src, compose(src)).then(function (res) {
          src.width = 0; src.height = 0;
          return X.encode(res.canvas, o, f).then(function (r) {
            res.canvas.width = 0; res.canvas.height = 0;
            mime = r.blob.type || mime;
            return r.blob.arrayBuffer().then(function (buf) { return { buf: buf, ext: r.ext }; });
          });
        });
      }).then(function (r) {
        var buf = r.buf, ext = r.ext;
        var base = String(f.name).replace(/\.[^.]+$/, '') || 'photo', name = base + '-' + look + '.' + ext, n = 2;
        while (used[name]) name = base + '-' + look + '-' + (n++) + '.' + ext;
        used[name] = 1;
        out.push({ name: name, data: new Uint8Array(buf) });
      }, function () { failed++; }).then(next);
    }
    function finish() {
      bar.style.setProperty('--p', '100%');
      shim.stop();
      goDone();
      batch.running = false;
      $('rx-batch-stop').hidden = true;
      var msg = (batch.cancel ? 'Stopped. ' : '') + out.length + (out.length === 1 ? ' photo is' : ' photos are') + ' ready' + (failed ? ', ' + failed + ' could not be read' : '') + '.';
      txt.textContent = msg;
      if (out.length === 1) save(new Blob([out[0].data], { type: mime }), out[0].name);
      else if (out.length) save(LE.zip(out), R.slug(wf.metadata.name || 'recipe') + '-photos.zip');
      paintBatch();
    }
    next();
  }

  /* ---------- Tabs and the phone sheet ---------- */
  var panel = $('rx-panel');
  function setTab(id, opts) {
    opts = opts || {};
    /* A new tab starts at its top (the panel kept the last tab's scroll, so Save opened half way down, past its buttons),
       and so does a sheet that was closed and is opened again. */
    var fresh = ST.tab !== id || (phone() && opts.open !== false && !document.body.classList.contains('rx-sheet-on'));
    if (fresh) panel.scrollTop = 0;
    ST.tab = id;
    panel.dataset.tab = id;
    document.querySelectorAll('.rx-tab').forEach(function (b) { var on = b.dataset.tab === id; b.setAttribute('aria-selected', String(on)); b.tabIndex = on ? 0 : -1; });
    document.querySelectorAll('.rx-pane').forEach(function (p) { p.hidden = p.dataset.pane !== id; });
    if (id === 'adjust') paintAdjust();
    if (id === 'crop') paintCrop();
    if (id === 'steps') paintSteps();
    if (id === 'save') { paintSave(); refreshJson(); }
    if (id === 'batch') paintBatch();
    if (phone() && opts.open !== false) openSheet();
    if (fresh) panel.scrollTop = 0;   /* again once the pane is drawn and shown: a hidden box takes no scroll position */
  }
  /* Each opening starts at half (the stylesheet's height); the drag driver, when there is one, is told to measure again. */
  var sheetDrv = null, sheetAt = 'half', sheetMoved = 0;
  function sheetRest() { sheetAt = 'half'; if (sheetDrv) { if (sheetDrv.moving()) sheetDrv.jump(0); sheetDrv.forget(); } document.body.style.removeProperty('--rx-sheet-h'); }
  function openSheet() { if (!document.body.classList.contains('rx-sheet-on')) sheetRest(); document.body.classList.add('rx-sheet-on'); panel.style.transform = ''; setTimeout(layout, 260); }
  function closeSheet() { document.body.classList.remove('rx-sheet-on'); sheetRest(); panel.style.transform = ''; setTimeout(layout, 260); }
  function wireTabs() {
    var tabs = [].slice.call(document.querySelectorAll('.rx-tab'));
    tabs.forEach(function (b, i) {
      b.addEventListener('click', function () {
        if (phone() && ST.tab === b.dataset.tab && document.body.classList.contains('rx-sheet-on')) { closeSheet(); return; }
        setTab(b.dataset.tab);
      });
      b.addEventListener('keydown', function (e) {
        var d = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
        if (!d) return;
        e.preventDefault();
        var n = tabs[(i + d + tabs.length) % tabs.length];
        n.focus(); setTab(n.dataset.tab);
      });
    });
    var grab = $('rx-grab');
    /* With LE.motion the sheet moves by the shared sheet rules (LE.motion.grab, le-motion.js): the handle drags it, and so
       does the panel's own content (below full a drag up raises the sheet, at full it scrolls; a drag down from its top
       lowers it). It rests at half or at full; pulled or flicked down it closes. A tap or Enter on the handle closes it. */
    var M = window.LE && LE.motion;
    if (M && M.sheet && M.grab) {
      var shell = panel.parentElement, tabsEl = document.querySelector('.rx-tabs');
      var room = function () { return shell.getBoundingClientRect().height - (tabsEl ? tabsEl.getBoundingClientRect().height : 0); };
      var sizes = function () { return { half: Math.round(Math.min(innerHeight * 0.46, 420)), full: Math.round(room() - 8) }; };
      sheetDrv = M.sheet(panel, { root: document.body, prop: '--rx-sheet-h', max: function () { return sizes().full; }, onReserve: function () { layout(); } });
      M.grab({
        sheet: sheetDrv, handles: [grab], host: panel, body: panel,
        on: function () { return phone() && document.body.classList.contains('rx-sheet-on'); },
        sizes: sizes, at: function () { return sheetAt; },
        shown: function () { if (!sheetDrv.moving()) sheetDrv.forget(); return sheetDrv.visible(); },
        go: function (name, fl) { sheetMoved = Date.now(); sheetAt = name; sheetDrv.snap(sizes()[name], { velocity: fl.velocity }); },
        close: function (fl) { sheetMoved = Date.now(); sheetDrv.snap(0, { velocity: fl.velocity, done: closeSheet }); },
        tap: function () {}   /* the click that follows closes it, as Enter does */
      });
      grab.addEventListener('click', function () { if (Date.now() - sheetMoved > 400) closeSheet(); });
      /* Turned or resized while open: the height it rests at was measured for the old screen. */
      window.addEventListener('resize', function () {
        if (!document.body.classList.contains('rx-sheet-on') || sheetDrv.moving()) return;
        if (phone() && sheetAt === 'full') { sheetDrv.jump(sizes().full); return; }
        sheetAt = 'half'; sheetDrv.forget(); document.body.style.removeProperty('--rx-sheet-h'); panel.style.height = '';
      });
      return;
    }
    /* Pull the sheet down by its handle to close it. */
    var y0 = null, dy = 0;
    grab.addEventListener('pointerdown', function (e) { y0 = e.clientY; dy = 0; try { grab.setPointerCapture(e.pointerId); } catch (err) {} panel.classList.add('is-dragging'); });
    grab.addEventListener('pointermove', function (e) { if (y0 == null) return; dy = Math.max(0, e.clientY - y0); panel.style.transform = 'translateY(' + dy + 'px)'; });
    function end() {
      if (y0 == null) return;
      y0 = null;
      panel.classList.remove('is-dragging');
      if (dy > 70) closeSheet(); else panel.style.transform = '';
    }
    grab.addEventListener('pointerup', end);
    grab.addEventListener('pointercancel', end);
    grab.addEventListener('click', function () { if (dy < 4) closeSheet(); });
  }

  function paintAll() {
    paintGroups();
    paintLooks();
    paintStrength();
    if ($('rx-adjust')._built) syncAdjust();
    paintCrop();
    paintSteps();
    if (ST.tab === 'save') paintSave();
    if (ST.tab === 'batch') paintBatch();
    var nm = ST.name || (ST.look ? ST.look.metadata.name : '');
    $('rx-title').textContent = nm || 'Recipe studio';
  }

  /* ---------- Shared links and deep links ---------- */
  function readHash() {
    var h = location.hash || '';
    if (/[#&]r=/.test(h)) {
      return R.decodeLink(h).then(function (v) {
        ST.shared = v;
        if (!v.ok) {
          var bad = $('rx-shared');
          bad.hidden = false;
          bad.className = 'rx-shared is-bad';
          bad.innerHTML = '<b>This link could not be opened.</b> <span>' + esc(v.errors[0] || 'The recipe in it is not valid.') + ' Nothing was run.</span> <button type="button" class="btn btn-sm" id="rx-shared-dismiss">Dismiss</button>';
          $('rx-shared-dismiss').addEventListener('click', function () { bad.hidden = true; history.replaceState(null, '', location.pathname + location.search); });
          return;
        }
        var s = $('rx-shared');
        s.hidden = false;
        s.className = 'rx-shared';
        s.innerHTML = '<b>Shared with you: ' + esc(v.workflow.metadata.name) + '</b> <span>' + (isX(v.workflow) ? 'Expert look. ' : '') + 'Checked and safe to use.</span> <button type="button" class="btn btn-sm" id="rx-shared-save">Save to this device</button>';
        $('rx-shared-save').addEventListener('click', function () { setTab('save'); saveHere(); s.hidden = true; });
        return ensurePhoto(v.workflow).then(function () { return chooseLook(v.workflow, 'shared'); });
      });
    }
    var id = decodeURIComponent(h.replace(/^#/, ''));
    if (id && (!ST.look || ST.look.metadata.id !== id)) {
      var f = findLook(id);
      if (f) return ensurePhoto(f.wf).then(function () { return chooseLook(f.wf, f.mine ? 'mine' : 'builtin'); });
    }
    return Promise.resolve();
  }

  /* ---------- Wiring ---------- */
  function wire() {
    $('rx-undo').addEventListener('click', undo);
    $('rx-redo').addEventListener('click', redo);
    $('rx-download').addEventListener('click', downloadPhoto);
    $('rx-zoom-in').addEventListener('click', function () { zoomBy(1); });
    $('rx-zoom-out').addEventListener('click', function () { zoomBy(-1); });
    $('rx-zoom-fit').addEventListener('click', function () { ST.zoom = 0; layout(); });
    [$('rx-photo'), $('rx-photo-2')].forEach(function (inp) {
      inp.addEventListener('change', function (e) { var f = e.target.files && e.target.files[0]; e.target.value = ''; if (f) usePhoto(f); });
    });
    /* Small pictures (the same files the cards use), a skeleton until each arrives, then a short fade in. */
    $('rx-samples').innerHTML = SAMPLES.map(function (s) {
      return '<button type="button" class="rx-sample" data-sample="' + s.id + '"><span class="rx-sample-pic"><img alt="" width="84" height="84" decoding="async" fetchpriority="high" src="' + esc(sampleUrl(s.id)) + '"></span><span>' + esc(s.label) + '</span></button>';
    }).join('');
    $('rx-samples').querySelectorAll('button').forEach(function (b) {
      var img = b.querySelector('img'), pic = b.querySelector('.rx-sample-pic');
      var shown = function () { pic.classList.add('is-in'); };
      if (img.complete && img.naturalWidth) shown(); else img.addEventListener('load', shown);
      img.addEventListener('error', function () { if (img.src.indexOf('/collage/small/') > 0) { img.src = coverUrl(b.dataset.sample); return; } b.hidden = true; });
      b.addEventListener('click', function () {
        if (b.getAttribute('aria-busy') === 'true') return;
        var done = busyOn(b);
        openSample(b.dataset.sample).then(done, done);
      });
    });
    var sl = $('rx-strength');
    sl.addEventListener('input', function () { ST.strength = Number(sl.value); $('rx-strength-val').textContent = sl.value + '%'; renderSoon(); });
    sl.addEventListener('change', function () { commit(); paintSteps(); });
    sl.addEventListener('dblclick', function () { if (ST.look) { ST.strength = defaultStrength(ST.look); paintStrength(); renderSoon(); commit(); } });
    var qt = 0;
    $('rx-q').addEventListener('input', function () { clearTimeout(qt); qt = setTimeout(function () { ST.q = $('rx-q').value.trim().toLowerCase(); paintLooks(); }, 140); });
    $('rx-name').addEventListener('input', function () { ST.name = $('rx-name').value; $('rx-title').textContent = ST.name || 'Recipe studio'; });
    $('rx-name').addEventListener('change', commit);
    $('rx-save').addEventListener('click', saveHere);
    $('rx-file-dl').addEventListener('click', downloadRecipe);
    $('rx-share').addEventListener('click', share);
    $('rx-studio-open').addEventListener('click', openStudio);
    $('rx-import-file').addEventListener('change', function (e) { var f = e.target.files && e.target.files[0]; e.target.value = ''; importFile(f); });
    $('rx-import-go').addEventListener('click', function () { importText($('rx-import-text').value).then(function (v) { if (!preview(v)) showImportError(v.errors[0]); }); });
    $('rx-batch-files').addEventListener('change', function (e) {
      batch.files = [].slice.call(e.target.files || []).filter(function (f) { return !f.type || /^image\//.test(f.type); }).slice(0, 200);
      e.target.value = '';
      $('rx-batch-run').hidden = true;
      paintBatch();
    });
    $('rx-batch-go').addEventListener('click', function () { exportLib().then(runBatch, function () { say('The download options could not load. Check your connection and try again.'); }); });
    $('rx-batch-opts').addEventListener('click', function () { exportLib().then(function (X) { X.openBatch({ returnFocus: $('rx-batch-opts'), onDone: paintBatchFmt }); }); });
    $('rx-batch-stop').addEventListener('click', function () { batch.cancel = true; });
    wireCompare();
    wireCrop();
    wireTabs();
    window.addEventListener('resize', function () { layout(); });
    document.addEventListener('keydown', function (e) {
      var t = e.target, typing = t && (t.tagName === 'INPUT' && !/range|checkbox|button/.test(t.type) || t.tagName === 'TEXTAREA');
      var mod = e.ctrlKey || e.metaKey;
      if (mod && !typing && e.key.toLowerCase() === 'z') { e.preventDefault(); if (e.shiftKey) redo(); else undo(); return; }
      if (mod && !typing && e.key.toLowerCase() === 'y') { e.preventDefault(); redo(); return; }
      if (typing || mod) return;
      if (e.key === '\\') { e.preventDefault(); setView(ST.view === 'split' ? 'after' : 'split'); }
      if (e.key === 'Escape' && phone() && document.body.classList.contains('rx-sheet-on')) closeSheet();
    });
    window.addEventListener('hashchange', function () { readHash(); });
    /* Drop a photo or a recipe file anywhere. */
    var drop = $('rx-drop'), depth = 0;
    function hasFiles(e) { return e.dataTransfer && [].slice.call(e.dataTransfer.types || []).indexOf('Files') >= 0; }
    document.addEventListener('dragenter', function (e) { if (!hasFiles(e)) return; depth++; drop.hidden = false; });
    document.addEventListener('dragleave', function () { depth = Math.max(0, depth - 1); if (!depth) drop.hidden = true; });
    document.addEventListener('dragover', function (e) { if (hasFiles(e)) e.preventDefault(); });
    document.addEventListener('drop', function (e) {
      if (!hasFiles(e)) return;
      e.preventDefault();
      depth = 0; drop.hidden = true;
      var files = [].slice.call(e.dataTransfer.files || []);
      var rec = files.filter(function (f) { return LE.files.kindOfName(f.name) || /\.json$/i.test(f.name) || f.type === 'application/json'; })[0];
      if (rec) { importFile(rec); return; }
      var img = files.filter(function (f) { return /^image\//.test(f.type) || /\.(heic|heif|jpe?g|png|webp|avif)$/i.test(f.name || ''); })[0];
      if (img) usePhoto(img); else say('Drop a photo or a recipe file.');
    });
    document.addEventListener('paste', function (e) {
      var t = e.target;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
      var items = e.clipboardData ? [].slice.call(e.clipboardData.files || []) : [];
      var img = items.filter(function (f) { return /^image\//.test(f.type); })[0];
      if (img) { e.preventDefault(); usePhoto(img); return; }
      var text = e.clipboardData && e.clipboardData.getData('text');
      if (!text || !(/^\s*\{/.test(text) || R.linkPayload(text))) return;
      e.preventDefault();
      importText(text).then(function (v) { if (!preview(v)) showImportError(v.errors[0]); });
    });
    window.addEventListener('beforeunload', function (e) { if (ST.dirty && ST.undo.length && !ST.savedId) { e.preventDefault(); e.returnValue = ''; } });
  }

  /* The thirty premium looks (le-looks.js) join the Expert group once the page is idle. */
  function loadMoreLooks() {
    if (LE.looks || !R2) return;
    var src = (document.querySelector('script[src*="le-recipes-ui.js"]') || {}).src;
    if (!src) return;
    LE.lazy(src.replace(/le-recipes-ui\.js.*$/, 'le-looks.js')).then(function () { if (LE.looks && R2.addLooks) R2.addLooks(LE.looks); paintGroups(); paintLooks(); }, function () {});
  }

  wire();
  setView('after');
  setSplit(50);
  var qCat = new URLSearchParams(location.search).get('cat');
  if (qCat && /^[a-z0-9-]{1,24}$/.test(qCat)) {
    ST.group = GROUPS.some(function (g) { return g.id === qCat; }) ? qCat : library().some(function (w) { return w.metadata.category === qCat; }) ? 'cat:' + qCat : 'popular';
  }
  setTab('looks', { open: false });
  paintAll();
  commit(); ST.dirty = false;
  paintUndo();
  readHash().then(function () { document.documentElement.classList.add('rx-ready'); });
  (window.requestIdleCallback || function (f) { setTimeout(f, 1200); })(loadMoreLooks);

  window.LERecipesPage = {
    state: ST, usePhoto: usePhoto, openSample: openSample, chooseLook: chooseLook, current: current, compose: compose,
    importText: importText, setTab: setTab, setView: setView, setSplit: setSplit, undo: undo, redo: redo, render: render,
    openDetail: function (wf, mode) { return ensurePhoto(wf).then(function () { return chooseLook(wf, mode); }); },
    idle: function () { return !stage.classList.contains('is-busy') && !tbusy && !tq.length; }
  };
})();
