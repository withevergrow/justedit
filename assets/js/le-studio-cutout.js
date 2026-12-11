/* JustEdit: studio subject cut-out (background remover, Beta) and the thumbnail kit.
 *
 * Document: an image layer gets `cutout: { asset, enabled, model, feather, refine, version, outline }` (le-objects.js applies
 * it before crop and adjust). The mask is an ordinary project asset named "background-removal-mask.png" (white, alpha = mask),
 * so it is saved, exported in .jepack and restored like any photo; the original photo is never changed.
 *
 * Runtime: assets/js/le-bgremove.js is loaded with LE.lazy only when someone asks for a cut-out.
 *
 * window.LEStudioCutout:
 *   run(layerId?, { model, matte, box }) -> Promise<{ asset, coverage, timings, matte, box, mask } | null>   one-tap cut-out (one undo step);
 *       matte (default: the panel's "Soft edges for hair", on): auto-matte the uncertain edge band in the worker;
 *       box { x, y, w, h } (0…1 of the whole photo): run the model on that region only, nothing outside is kept
 *   cancel()                                                                   stops a running cut-out; the document is untouched
 *   state()                                                                    { running, stage, fraction, error, model, last, brush }
 *   setModel(id) / model()                                                     the model the next run uses (remembered on this device)
 *   refine(layerId?, { mode, tool, manual }) starts the studio mode 'cutout-refine' (Done keeps; Cancel and Esc discard)
 *   brush: { stroke(points, o), pen(points, o), lasso(points, o), magic(x, y, o), undo(), redo(), done(), cancel(), maskAt([[x, y]…]),
 *     set({ tool: 'brush'|'pen'|'lasso'|'magic', mode: 'keep'|'erase' ('restore' = keep), size, hardness 0-100 (hard: true = 100),
 *     feather, tolerance, view: 'overlay'|'cutout'|'original' }), view(name), hold(on), zoom('in'|'out'|'fit'|k) }   (document units)
 *   putOn(layerId, 'transparent' | 'color' | 'blur', color?)                   backdrop behind the subject, as normal layers
 *   storeMask(canvas) -> Promise<assetId>                                      adds a mask image to the design's assets
 *   isMask(metaOrName)                                                         true for generated mask assets
 *   thumbnail: { layouts(), build(opts) -> Promise<doc>, create(opts) -> Promise }   the thumbnail kit (Apps -> Thumbnail)
 */
(function () {
  'use strict';
  var LE = window.LE = window.LE || {};
  var P = window.LEStudioPanels = window.LEStudioPanels || {};
  var H = P._hooks = P._hooks || {};
  var CMDS = P._cmds = P._cmds || {};
  function hook(n, f) { (H[n] = H[n] || []).push(f); }

  var me = (document.currentScript && document.currentScript.src) || location.href;
  var ROOT = new URL('../../', me).href;
  var MASK_NAME = 'background-removal-mask.png';
  var BACKDROP = 'Cut-out backdrop';
  var MODEL_KEY = 'le-cutout-model', MATTE_KEY = 'le-cutout-matte';
  var studio = null;

  var ICONS = {
    cutout: '<path d="M8.5 4.5c-2 0-3.5 1.6-3.5 3.6 0 1.5.9 2.6 1.8 3.4L5 20.5h3l1.3-4.2h5.4l1.3 4.2h3l-1.8-9c.9-.8 1.8-1.9 1.8-3.4 0-2-1.5-3.6-3.5-3.6-1.4 0-2.6.8-3.5 2-.9-1.2-2.1-2-3.5-2z" stroke-dasharray="2.4 2.2"/>',
    restore: '<path d="M12 20.5a8.5 8.5 0 1 1 8.5-8.5"/><path d="M12 8v8M8 12h8"/>',
    erase: '<path d="M7 20.5h11M4.8 14.6l9.5-10.1a1.8 1.8 0 0 1 2.6 0l3 3a1.8 1.8 0 0 1 0 2.6L11.2 20.5H8.2z"/>',
    soft: '<circle cx="12" cy="12" r="8.5" stroke-dasharray="2 2.6"/><circle cx="12" cy="12" r="3.5"/>',
    cxPen: '<path d="M12 3.5l6 9-6 8-6-8z"/><circle cx="12" cy="12.5" r="1.6"/><path d="M12 3.5v7.4"/>',
    cxLasso: '<ellipse cx="12" cy="9.5" rx="8.5" ry="5.5"/><path d="M7.5 14.2c-1 1.2-1.2 2.6-.4 3.6.9 1.1 2.8 1 3.7-.2.7-.9.4-2.2-.6-2.6"/><path d="M8.8 18.4L7 21"/>',
    cxZoomIn: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5l5 5M10.5 7.5v6M7.5 10.5h6"/>',
    cxZoomOut: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5l5 5M7.5 10.5h6"/>',
    cxFit: '<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/><rect x="8" y="8" width="8" height="8" rx="1.5"/>',
    cxOne: '<path d="M5.5 8.5l2-1.5v10M16.5 8.5l2-1.5v10"/><circle cx="12" cy="10" r=".6"/><circle cx="12" cy="14.5" r=".6"/>',
    thumb: '<rect x="2.5" y="5" width="19" height="14" rx="2.5"/><path d="M10 9.5v5l4.5-2.5z"/>'
  };

  /* insist: an option the person tapped although it did not finish last time (used as asked). note: what was used instead. */
  var ST = { insist: null, note: null, model: lsGet(MODEL_KEY, null), rec: null, engineMissing: true, run: null, error: null, last: null, checks: {}, cached: {}, avail: {}, gpuEngine: false, confirm: null, proP: null, next: null, improve: null, prefetching: null, unloadT: 0 };
  var BR = null;

  function lsGet(k, d) { try { var v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } }
  function lsSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* private mode */ } }
  function el(c, html) { return c.h(html); }
  function mb(n) { return n >= 1e6 ? (n / 1e6).toFixed(n >= 1e7 ? 0 : 1) + ' MB' : Math.max(1, Math.round(n / 1e3)) + ' KB'; }
  function isMask(x) { var n = typeof x === 'string' ? x : (x && x.name) || ''; return /^background-removal-mask/.test(n); }
  function remover() {
    /* bg.ready: a run that took the tab down last time has been noted, before anything is picked or started */
    var noted = function (bg) { return Promise.resolve(bg.ready).then(function () { return bg; }, function () { return bg; }); };
    if (LE.bgRemove && LE.bgRemove.shared) return noted(LE.bgRemove);
    return LE.lazy(ROOT + 'assets/js/le-bgremove.js').then(function () {
      if (!LE.bgRemove) throw new Error('The background remover could not load.');
      return noted(LE.bgRemove);
    });
  }
  function kOf(c) { var d = c.doc(); return Math.max(d.width, d.height) / 1080; }
  function refresh(c) {
    c = c || studio;
    if (!c) return;
    if (c.S.panel === 'cutout') c.renderPanel(true);
    else if ((c.S.panel === 'photo' || c.S.panel === 'adjust' || c.S.panel === 'effects')) c.renderPanel(true);
    c.renderToolbar();
  }
  function scheduleUnload(ms) {
    clearTimeout(ST.unloadT);
    ST.unloadT = setTimeout(function () { if (idle() && LE.bgRemove) LE.bgRemove.unload(); }, ms);
  }
  function idle() { return !ST.run && !ST.prefetching && !(typeof TK !== 'undefined' && TK && TK.busy); }
  /* A phone has little memory to spare (an iPhone ends a page near 400 MB of canvases and worker memory together): the
     remover's worker and its model leave memory soon after the person has moved on, and at once when the page goes to
     the background, where iOS ends the heaviest pages first. The next removal starts the worker again from the files
     already on the device. Nothing is stopped while a removal or a touch-up runs. */
  function tight() {
    if (LE.bgRemove && LE.bgRemove.device) return LE.bgRemove.device().tight;
    try { return (navigator.deviceMemory && navigator.deviceMemory <= 4) || /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Macintosh/.test(navigator.userAgent)) || (matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 600); } catch (e) { return false; }
  }
  document.addEventListener('visibilitychange', function () { if (document.hidden && idle() && LE.bgRemove && LE.bgRemove.shared) scheduleUnload(tight() ? 1500 : 30000); });

  /* ---------- masks as assets ---------- */
  function storeMask(c, canvas) {
    c = c || studio;
    return LE.toBlob(canvas, 'image/png').then(function (blob) {
      return LE.project.putAsset({ blob: blob, name: MASK_NAME, type: 'image/png', width: canvas.width, height: canvas.height });
    }).then(function (meta) {
      c.mem[meta.id] = { meta: meta, canvas: canvas };
      c.scene.addAsset(meta.id, canvas);
      if (c.S.project) c.S.project.assets[meta.id] = meta;
      return meta.id;
    });
  }
  /* A working copy of a stored mask as a canvas whose alpha is the mask (opaque greyscale masks are converted). */
  function maskWorkCopy(src) {
    var w = src.width, h = src.height;
    var out = document.createElement('canvas');
    out.width = w; out.height = h;
    var o = out.getContext('2d');
    o.drawImage(src, 0, 0);
    var img = o.getImageData(0, 0, w, h), d = img.data, opaque = true, i;
    for (i = 3; i < d.length; i += 4) if (d[i] < 255) { opaque = false; break; }
    if (opaque) {
      for (i = 0; i < d.length; i += 4) { var a = Math.round(0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]); d[i] = d[i + 1] = d[i + 2] = 255; d[i + 3] = a; }
      o.putImageData(img, 0, 0);
    }
    return out;
  }
  function cutoutSpec(base, patch) {
    return Object.assign({ asset: '', enabled: true, model: '', feather: 0, refine: 'guided', version: 1, outline: null }, base || {}, patch || {});
  }

  /* ---------- running a cut-out ---------- */
  function errorCopy(code, name) {
    name = name || 'This option';
    return ({
      'no-subject': ['No clear subject found', 'This works best with one person, pet or object that stands out from the background. Nothing was changed. You can cut it out by hand with the brush.'],
      memory: ['Not enough memory', name + ' ran out of memory on this photo. Nothing was changed. Try again runs it at a smaller working size.'],
      lost: ['The graphics card stopped', name + ' lost the graphics card before it finished. Nothing was changed. You can try again.'],
      timeout: ['It took too long', name + ' did not finish in time. Nothing was changed. You can try again.'],
      crash: ['It stopped last time. Try again?', name + ' stopped before it finished last time. Nothing has started.'],
      background: ['It stopped when you left', name + ' stops when this page is not in front, so your design stays safe. Nothing was changed. You can try again.'],
      quota: ['Not enough free space', 'This download needs more free space than this device has right now. Nothing was downloaded. Free up some space, or use Quick, which is small.'],
      offline: ['You are offline', 'The background remover has not been downloaded on this device yet. Connect once to download it; after that it works offline.'],
      download: ['Download did not finish', name + ' could not be downloaded. Nothing was changed. Check your connection and try again.'],
      unsupported: ['Not supported in this browser', 'This browser cannot run the background remover.'],
      engine: ['The cut-out stopped', name + ' stopped before it finished. Nothing was changed. You can try again.']
    })[code] || ['The cut-out stopped', 'Something went wrong. Nothing was changed.'];
  }
  function stageText(p) {
    if (!p) return 'Getting ready…';
    if (p.stage === 'running') return 'Finding the subject…';
    if (p.stage === 'starting' || p.cached) return 'Getting ready…';
    if (p.total) return 'Downloading ' + Math.max(1, Math.round(p.total / 1e6)) + ' MB, once only · ' + Math.min(99, Math.max(0, Math.round(100 * (p.loaded || 0) / p.total))) + '%';
    return 'Getting ready…';
  }
  /* A box around the subject, 0…1 over the whole photo ({ x, y, w, h }), clipped; null when absent or too small. */
  function photoBox(b) {
    if (!b || typeof b !== 'object') return null;
    var x0 = Math.max(0, Math.min(1, +b.x)), y0 = Math.max(0, Math.min(1, +b.y)), x1 = Math.max(0, Math.min(1, +b.x + +b.w)), y1 = Math.max(0, Math.min(1, +b.y + +b.h));
    if (!(x1 - x0 >= 0.01 && y1 - y0 >= 0.01)) return null;
    if (x0 <= 0.001 && y0 <= 0.001 && x1 >= 0.999 && y1 >= 0.999) return null;
    return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  }
  function run(c, layerId, opts) {
    c = c || studio;
    opts = opts || {};
    var l = layerId ? c.L(layerId) : c.one();
    if (!l || l.type !== 'image') { c.toast('Select a photo first.'); return Promise.resolve(null); }
    var mem = c.mem[l.src];
    if (!mem || !mem.canvas) { c.toast('This photo is still loading.'); return Promise.resolve(null); }
    if (ST.run) return Promise.resolve(null);
    if (BR) endRefine(c, true);
    var model = opts.model || (ST.model && usable(ST.model) ? ST.model : null);
    /* It took the tab down last time: nothing starts by itself, and the person is asked once. */
    if (model && !opts.again && !opts.quiet && pastOf(model).crashed) {
      ST.confirm = null; ST.note = null;
      ST.error = { layerId: l.id, model: model, code: 'crash', message: '' };
      if (c.S.panel !== 'cutout') c.openPanel('cutout'); else refresh(c);
      return Promise.resolve(null);
    }
    /* Download policy (docs/DOWNLOADS.md): pick quality first, download quietly when the policy allows, ask once otherwise.
       Without an explicit choice, the automatic pick is the best option this device runs well that is on the device or
       within the automatic limit; a better one that is not here yet is fetched in the background for next time. */
    if (!opts.confirmed) {
      if (opts.quiet) ST.error = null;
      return remover().then(function (bg) {
        return survey(function () {}).then(function () {   /* fresh device checks and what is on the device now */
          var pk = model ? { now: model, next: null } : autoPick(bg);
          model = pk.now;
          var m = bg.model(model);
          var go = function () { return run(c, l.id, Object.assign({}, opts, { model: model, confirmed: true, auto: !!opts.auto || (!opts.model && model !== ST.model), instead: opts.instead || (!opts.model && ST.model && model !== ST.model ? ST.model : null), next: pk.next })); };
          if (!m) return go();
          return bg.isCached(model).then(function (have) {
            if (have) return go();
            return bg.space(model).then(function (room) {
              if (!room.ok) {
                var qe = new Error('There is not enough free space on this device for this download.'); qe.name = 'QuotaExceededError';
                if (window.LEPwa && LEPwa.reportQuotaError) { try { LEPwa.reportQuotaError(qe); } catch (x) { /* ignore */ } }
                ST.confirm = null;
                ST.error = { layerId: l.id, model: model, code: 'quota', message: qe.message };
                if (c.S.panel !== 'cutout') c.openPanel('cutout'); else refresh(c);
                return null;
              }
              /* An agent (quiet, no "download": true) never waits on a question: it is told a download is needed. */
              var agentQuiet = !!opts.quiet && opts.download !== true;
              return allowDownload(m, 'Remove a photo background', agentQuiet).then(function (d) {
                if (d === 'go') return go();
                if (d === 'needs' || (agentQuiet && d === 'ask')) {
                  var mb = Math.round(bytesOf(m) / 1e6);
                  ST.error = { layerId: l.id, model: model, code: 'needs-download', downloadMB: mb, message: 'The ' + plainName(m) + ' model (' + mb + ' MB) is not on this device; downloading it needs the person to approve.' };
                  return null;
                }
                if (d === 'ask') {
                  ST.error = null;
                  ST.confirm = { layerId: l.id, model: model, force: opts.force };
                  if (c.S.panel !== 'cutout') c.openPanel('cutout'); else refresh(c);
                } else if (!opts.quiet) c.toast('Not downloaded. Nothing changed.');
                return null;
              });
            });
          });
        });
      });
    }
    ST.confirm = null;
    clearTimeout(ST.unloadT);
    ST.error = null; ST.note = null;
    if (opts.again) freeAll();
    else if (tight()) freeAll(true);   /* a phone: the other AI tools' engines leave memory before this one starts */
    var ac = new AbortController();
    var job = ST.run = { layerId: l.id, src: l.src, model: model, abort: ac, stage: 'Preparing…', fraction: 0, indeterminate: true, t0: performance.now(),
      matte: opts.matte != null ? opts.matte !== false : lsGet(MATTE_KEY, true) !== false, box: photoBox(opts.box) };
    var ran = false;
    refresh(c);
    /* The working overlay over the photo on the canvas (le-ai-shimmer.js); the panel keeps its own progress and Cancel. */
    job.shim = LE.aiWorkingLayer ? LE.aiWorkingLayer(c, l.id, { text: 'Removing background', delay: 120 }) : null;
    var unshim = function (v, bad) { if (job.shim) job.shim[bad ? 'stop' : 'done'](); job.shim = null; return v; };
    return remover().then(function (bg) {
      var info = bg.model(model);
      return bg.gate(model, {
        title: 'Remove background',
        force: opts.force, again: opts.again || opts.quiet,
        run: function () {
          ran = true;
          if (ac.signal.aborted) { var e0 = new Error('Cancelled'); e0.name = 'AbortError'; throw e0; }
          return bg.cutout(mem.canvas, {
            model: model, signal: ac.signal, matte: job.matte, box: job.box, maxSide: opts.maxSide || undefined,
            onProgress: function (p) {
              job.stage = stageText(p, info);
              if (p.total && !p.cached && !p.stage) { job.tracker = job.tracker || track(info); if (job.tracker) job.tracker.progress(p.loaded || 0); }
              job.indeterminate = p.stage === 'running' || p.stage === 'starting' || p.cached;
              job.fraction = p.fraction || 0;
              if (p.stage === 'running' && info && info.speed === 'slow') job.stage += ' This can take a minute.';
              if (job.shim) {
                /* the first download says so: its size, the share done, and that it is only needed once */
                var dl = p.total && !p.cached && !p.stage;
                job.shim.setText(dl ? 'Downloading ' + Math.max(1, Math.round(p.total / 1e6)) + ' MB, once only' : 'Removing background');
                job.shim.setProgress(dl ? job.fraction : null);
              }
              paintProgress();
            }
          }).catch(function (e) {
            /* Not a fault of this device: hand it back without letting the support gate record a failure. */
            if (e && (e.name === 'AbortError' || /^(cancelled|offline|download|quota|no-subject|background)$/.test(e.code || ''))) return { failed: e };
            bg.unload();   /* engine or memory failure: end the worker now so its memory is released */
            throw e;
          });
        }
      });
    }).then(function (res) {
      if (job.tracker) { if (res && res.failed) job.tracker.fail(res.failed); else job.tracker.done(); job.tracker = null; }
      if (res && res.failed) throw res.failed;
      if (ran && res && res.mask && LE.support && LE.support.reportSuccess && LE.bgRemove) {
        var sm = LE.bgRemove.model(model);
        if (sm) LE.support.reportSuccess(sm.supportId);
      }
      if (!ran || !res || !res.mask) { ST.run = null; refresh(c); return null; }
      var cur = c.L(job.layerId);
      if (!cur || cur.src !== job.src) { ST.run = null; refresh(c); return null; }
      return storeMask(c, res.mask).then(function (assetId) {
        ST.run = null;
        var now = c.L(job.layerId);
        if (!now) { refresh(c); return null; }
        c.patch(job.layerId, { cutout: cutoutSpec({ outline: (now.cutout && now.cutout.outline) || null, feather: (now.cutout && now.cutout.feather) || 0 }, { asset: assetId, enabled: true, model: model, refine: 'guided' }) });
        ST.last = { model: model, matte: res.matte, band: res.band, box: job.box, matteMs: Math.round(res.timings.matteMs || 0), coverage: res.coverage, wallMs: Math.round(performance.now() - job.t0), inferMs: Math.round(res.timings.inferMs || 0), maxSide: res.maxSide, size: [res.width, res.height], retried: res.retried };
        if (opts.model && !opts.auto && !opts.instead) { ST.model = model; lsSet(MODEL_KEY, model); }
        /* Never a different quality or a smaller size without saying so, with the way back beside it. */
        if (opts.instead && opts.instead !== model) ST.note = { layerId: job.layerId, model: opts.instead, text: nameOf(model) + ' was used instead of ' + nameOf(opts.instead) + '.' };
        else if (res.retried || opts.maxSide) ST.note = { layerId: job.layerId, model: model, text: nameOf(model) + ' ran at a smaller size, to fit in this device\u2019s memory.' };
        var said = ST.note;
        if (opts.next && opts.next !== model) prefetch(c, opts.next, job.layerId);
        scheduleUnload(90000);
        refresh(c);
        /* on the plain page the cut-out bar says it, with Undo and the backgrounds to add (le-studio-lazy.js) */
        if (!opts.quiet && said) c.toast('Background removed. ' + said.text);
        else if (!opts.quiet && !(c.scene.cutBarNote && c.scene.cutBarNote())) c.toast('Background removed', { action: { label: 'Undo', fn: function () { c.scene.undo(); } } });
        return { asset: assetId, coverage: res.coverage, timings: res.timings, matte: res.matte, box: job.box, mask: { width: res.width, height: res.height } };
      });
    }).catch(function (err) {
      ST.run = null;
      if (job.tracker) { job.tracker.fail(err); job.tracker = null; }
      scheduleUnload(30000);
      if (err && (err.name === 'AbortError' || err.code === 'cancelled')) {
        if (!opts.quiet) c.toast('Cancelled. Nothing changed.');
      } else {
        ST.insist = null;
        ST.error = { layerId: job.layerId, model: model, code: (err && err.code) || 'engine', message: (err && err.message) || '', coverage: err && err.coverage, maxSide: err && err.maxSide, auto: !!opts.auto, instead: opts.instead };
        if (!opts.quiet && c.S.panel !== 'cutout') c.openPanel('cutout');   /* the warning shows where the buttons are */
        /* LE.support.gate records failures of the run itself; without LE.support on the page, nothing to record. */
        if (!LE.support && LE.bgRemove) LE.bgRemove.unload();
      }
      refresh(c);
      return null;
    }).then(function (v) { return unshim(v, !v); }, function (e) { unshim(0, 1); throw e; });
  }
  /* What is remembered about an option: { failed, crashed }. Never hides it; it only stops an automatic pick. */
  function pastOf(id) {
    return LE.bgRemove && LE.bgRemove.past ? LE.bgRemove.past(id) : {};
  }
  /* May be used without asking: it has not failed here, or the person has tapped it since. */
  function usable(id) { return ST.insist === id || !pastOf(id).failed; }
  function nameOf(id) { var m = LE.bgRemove && LE.bgRemove.model(id); return m ? displayName(m).replace(/ quality$/, '') : 'This option'; }
  /* Before another try, everything that holds memory goes: this worker and every other model the app has loaded. */
  function freeAll(others) {
    ['bgRemove', 'enhance', 'inpaint', 'upscale', 'maps', 'detect'].forEach(function (k) {
      var x = LE[k];
      if (others && k === 'bgRemove') return;
      if (x && typeof x.unload === 'function') { try { x.unload(); } catch (e) { /* not loaded */ } }
    });
  }
  function cancel() {
    if (ST.run) ST.run.abort.abort();
  }
  function paintProgress() {
    var job = ST.run;
    var node = document.getElementById('sxc-progress');
    if (!job || !node) return;
    node.querySelector('.sxc-stage').textContent = job.stage;
    var bar = node.querySelector('.sxc-bar');
    bar.classList.toggle('is-busy', !!job.indeterminate);
    bar.firstChild.style.width = job.indeterminate ? '' : Math.round(job.fraction * 100) + '%';
  }

  /* ---------- backdrops ("put it on") ---------- */
  function sameBox(a, b) { return Math.abs(a.x - b.x) < 0.5 && Math.abs(a.y - b.y) < 0.5 && Math.abs(a.w - b.w) < 0.5 && Math.abs(a.h - b.h) < 0.5; }
  function backdropsOf(c, l) {
    return c.scene.layers().filter(function (x) { return x.name === BACKDROP && x.id !== l.id && sameBox(x, l); });
  }
  function putOn(c, layerId, kind, color) {
    c = c || studio;
    var l = c.L(layerId);
    if (!l || l.type !== 'image') return null;
    var made = null;
    c.batch(function () {
      var old = backdropsOf(c, l).map(function (x) { return x.id; });
      if (old.length) c.scene.remove(old);
      var geo = { x: l.x, y: l.y, w: l.w, h: l.h, rotation: l.rotation || 0, name: BACKDROP };
      if (kind === 'color') {
        made = c.scene.add(Object.assign(geo, { type: 'shape', shape: 'rect', radius: l.radius || 0, fill: { type: 'solid', color: color || '#F2D594' } }));
      } else if (kind === 'blur') {
        var adj = Object.assign({}, l.adjust || {}, { blur: Math.max(10, Math.round(Math.max(l.w, l.h) / 60)), brightness: (l.adjust && l.adjust.brightness) || -6 });
        made = c.scene.add(Object.assign(geo, { type: 'image', src: l.src, crop: l.crop, flipX: l.flipX, flipY: l.flipY, radius: l.radius || 0, mask: l.mask || 'none', adjust: adj, filter: l.filter || null }));
      }
      if (made) {
        var idx = c.scene.layers().map(function (x) { return x.id; }).indexOf(l.id);
        c.scene.order(made, Math.max(0, idx));
      }
      c.scene.select([l.id]);
    });
    return made;
  }

  /* ---------- panel ---------- */

  /* ---------- download policy (docs/DOWNLOADS.md), through LE.downloads when it is on the page ---------- */
  var AUTO_LIMIT = 60e6, METERED_LIMIT = 5e6, ASKED_KEY = 'le-cutout-asked';
  function dl() { return LE.downloads && typeof LE.downloads.request === 'function' ? LE.downloads : null; }
  function metered() {
    var cn = navigator.connection;
    return !!(cn && (cn.saveData || cn.type === 'cellular' || /(^|-)2g$|^3g$/.test(cn.effectiveType || '')));
  }
  function remember(id) { var a = lsGet(ASKED_KEY, {}); a[id] = true; lsSet(ASKED_KEY, a); }
  function bytesOf(m) { return m.bytes || (m.downloadMB || 0) * 1e6; }
  /* 'go' (download now, quietly), 'ask' (show the one question), or 'no' (the shared manager said no). */
  function allowDownload(m, reason, quiet) {
    /* What really comes down: the model, and the engine it runs on when that is not here yet. */
    var d = dl(), total = bytesOf(m) + (engineMissing(m) ? engineBytes(m) : 0);
    if (d) {
      return Promise.resolve(d.request({ id: m.id, name: plainName(m), bytes: total, kind: 'model', reason: reason, quiet: !!quiet }))
        .then(function (r) { return r && r.ok ? 'go' : r && r.why === 'ask' && quiet ? 'needs' : 'no'; }, function () { return 'no'; });
    }
    if (lsGet(ASKED_KEY, {})[m.id]) return Promise.resolve('go');
    return Promise.resolve(total <= (metered() ? METERED_LIMIT : AUTO_LIMIT) ? 'go' : 'ask');
  }
  /* Background fetches for next time happen only when no question would be needed. */
  function silentOk(m) {
    var d = dl();
    if (d && typeof d.mode === 'function' && d.mode() !== 'auto') return false;
    return bytesOf(m) <= (metered() ? METERED_LIMIT : AUTO_LIMIT);
  }
  function track(m) {
    var d = dl();
    if (!d || typeof d.track !== 'function' || !m) return null;
    try { return d.track(m.id, { name: plainName(m), bytes: bytesOf(m) }); } catch (e) { return null; }
  }
  function plainName(m) { return 'Background remover: ' + (m.tier === 'pro' || m.id === 'u2netp' ? displayName(m) : m.label).toLowerCase(); }
  function speedRank(m) { return m.speed === 'fast' ? 3 : m.speed === 'medium' ? 2 : 1; }
  /* Quality first, then speed: { now, next }. Options this device runs well (LE.support "ok"), general subjects only;
     above the automatic limit only when already on the device (never fetched silently). */
  function autoPick(bg, anyPast) {
    var list = bg.models().filter(function (m) {
      var r = ST.checks[m.id];
      return m.listed && m.subject !== 'people' && r && r.status === 'ok' && (anyPast || !pastOf(m.id).failed) && ST.avail[m.id] !== false && (ST.cached[m.id] || silentOk(m));
    });
    var opts = list.map(function (m) { return { id: m.id, quality: levelRank(m) * 100 + (m.rank || 0), speed: speedRank(m), bytes: bytesOf(m), supportId: anyPast ? undefined : m.supportId, cached: !!ST.cached[m.id] }; });
    var d = LE.downloads && typeof LE.downloads.pick === 'function' ? LE.downloads : null;
    if (d) {
      try {
        var r = d.pick(opts);
        var now = r && (typeof r === 'string' ? r : r.now || r.use || r.id), next = r && typeof r === 'object' ? (r.next || r.fetch || null) : null;
        if (now && typeof now === 'object') now = now.id;
        if (next && typeof next === 'object') next = next.id;
        if (now && bg.model(now)) return { now: now, next: next && bg.model(next) ? next : null };
      } catch (e) { /* fall back to the local rule */ }
    }
    opts.sort(function (a, b) { return b.quality - a.quality || b.speed - a.speed; });
    if (!opts.length) return { now: 'u2netp', next: null };
    var best = opts[0], have = opts.filter(function (o) { return o.cached; })[0];
    if (best.cached || !have) return { now: best.id, next: null };
    return { now: have.id, next: best.id };
  }
  /* Fetch a better option in the background for next time; when it is here, offer "Improve this cut-out" once. */
  function prefetch(c, id, layerId) {
    if (ST.prefetching) return;
    remover().then(function (bg) {
      var m = bg.model(id);
      if (!m || !silentOk(m) || typeof bg.prefetch !== 'function') return null;
      ST.prefetching = id;
      var t = track(m);
      return bg.prefetch(id, function (p) { if (t && p.total && !p.cached) t.progress(p.loaded || 0); }).then(function () {
        if (t) t.done();
        ST.cached[id] = true;
        ST.improve = { layerId: layerId, model: id };
        ST.prefetching = null;
        refresh(c);
      }, function (e) { if (t) t.fail(e); ST.prefetching = null; });
    }).catch(function () { ST.prefetching = null; });
  }

  /* ---------- the option chooser (plain words; built from the LE.bgRemove registry only) ----------
   * One decision at most. The panel pre-selects the option recommended for this device; "Other quality options" shows a
   * three-step ladder (Quick, Better, Best) where each step is the best option this device can run for that quality,
   * then "More choices" (the other options that run here), "Cannot run in this browser" and "Not on this copy of the app"
   * folded away. Model names, sizes and licences stay behind "About this option". The large options (tier 'pro',
   * assets/js/le-bgremove-pro.js) are loaded only once "Other quality options" is opened. */
  var LEVELS = [['quick', 'Quick', 1], ['better', 'Better', 2], ['best', 'Best', 3]];
  function chosen() { return (ST.model && usable(ST.model) ? ST.model : ST.rec) || 'u2netp'; }
  /* Where the cards stand does not depend on what failed: the option chosen (or picked) before keeps its place. */
  function placed() { return ST.model || ST.recAll || 'u2netp'; }
  function levelOf(m) { return m.level || (m.quality >= 3 && m.subject !== 'people' ? 'best' : m.quality >= 2 ? 'better' : 'quick'); }
  function levelRank(m) { var l = levelOf(m); return l === 'best' ? 3 : l === 'better' ? 2 : 1; }
  function loadPro() {
    if (LE.bgRemovePro) return Promise.resolve(true);
    if (!ST.proP) ST.proP = LE.lazy(ROOT + 'assets/js/le-bgremove-pro.js').then(function () { return !!LE.bgRemovePro; }, function () { ST.proP = null; return false; });
    return ST.proP;
  }
  function deviceWord(c) { return c.isPhone() ? 'phone' : (LE.device && LE.device.tier && LE.device.tier() === 'desktop') ? 'computer' : 'device'; }
  function verdict(c, r) {
    if (!r) return ['', ''];
    var d = deviceWord(c);
    /* Only what is known is said: a guess about memory or speed is "Experimental", in the calm colour. */
    if (r.failed && r.status !== 'unsupported') return ['exp', r.crashed ? 'It stopped last time. You can try again.' : 'Didn\u2019t finish last time. You can try again.'];
    if (r.status === 'ok') return ['ok', 'Works on this ' + d];
    if (r.status === 'limited' || r.status === 'unknown') return ['exp', 'Experimental. It may be slower on this ' + d];
    if (r.status === 'unsupported') return ['err', 'Not supported in this browser'];
    return ['', ''];
  }
  /* Whole MB the first use downloads: the option itself plus its engine when missing. */
  function engineBytes(m) { return m.runtime === 'webgpu' ? 4182412 : 1801878; }
  function mbOf(m, engineMissing) {
    var engine = engineMissing ? engineBytes(m) : 0;
    return Math.max(1, Math.round(((m.bytes || (m.downloadMB || 0) * 1e6) + engine) / 1e6));
  }
  function engineMissing(m) { return m.runtime === 'webgpu' ? !ST.gpuEngine : ST.engineMissing; }
  function isLarge(m) { return (m.bytes || (m.downloadMB || 0) * 1e6) > 60e6; }
  /* One friendly line: what will be downloaded, and why it is fine. */
  function dlLine(m, ready) {
    if (ready) return 'Ready · on this device, works offline';
    var n = mbOf(m, engineMissing(m));
    if (m.sources && m.sources[0] && m.sources[0].host === 'huggingface') return (isLarge(m) ? 'Large one-time download' : 'One-time download') + ' (about ' + n + ' MB) from Hugging Face, checked before use.' + (isLarge(m) ? ' Best on Wi-Fi.' : '') + ' Stays on this device and works offline.';
    if (isLarge(m)) return 'Large one-time download (about ' + n + ' MB). Best on Wi-Fi. Stays on this device and works offline.';
    return (n < 20 ? 'Small one-time' : 'One-time') + ' download (about ' + n + ' MB). Stays on this device and works offline.';
  }
  function meter(m, dotsOnly) {
    var q = levelRank(m), name = LEVELS[q - 1][1], dots = '';
    for (var i = 1; i <= 3; i++) dots += '<i' + (i <= q ? ' class="on"' : '') + '></i>';
    return '<span class="sxc-q" role="img" aria-label="Quality: ' + name + '"><span class="sxc-dots" aria-hidden="true">' + dots + '</span>' + (dotsOnly ? '' : name + ' quality') + '</span>';
  }
  function runsHere(m) {
    var r = ST.checks[m.id];
    if (ST.avail[m.id] === false) return false;
    if (!r) return m.tier !== 'pro';
    /* Only a confirmed "cannot run here" folds an option away; anything else is offered, marked experimental if need be. */
    return r.status !== 'unsupported';
  }
  /* Ladder, more choices, folded groups. */
  function arrange(list) {
    var used = {}, ladder = [];
    LEVELS.forEach(function (L) {
      var c = list.filter(function (m) { return levelOf(m) === L[0] && m.subject !== 'people' && runsHere(m); })
        .sort(function (a, b) {
          /* The option in use (chosen or automatic) stands for its step; then the best one this device can run. */
          var pa = a.id === placed() ? 2 : a.id === ST.recAll ? 1 : 0, pb = b.id === placed() ? 2 : b.id === ST.recAll ? 1 : 0;
          return pb - pa || (b.rank || 0) - (a.rank || 0) || a.downloadMB - b.downloadMB;
        });
      if (c.length) { ladder.push({ level: L[0], name: L[1], m: c[0] }); used[c[0].id] = 1; }
    });
    return {
      ladder: ladder,
      more: list.filter(function (m) { return !used[m.id] && runsHere(m); }),
      weak: list.filter(function (m) { return !runsHere(m) && ST.avail[m.id] !== false; }),
      missing: list.filter(function (m) { return ST.avail[m.id] === false; })
    };
  }
  /* Checks, cache state and the recommendation, then fn(models, bg). withPro: also load and check the large options. */
  function survey(fn, withPro) {
    return remover().then(function (bg) {
      /* A large option chosen in an earlier visit: its definitions are needed again (no model bytes are fetched here). */
      if (ST.model && !bg.model(ST.model)) withPro = true;
      return (withPro ? Promise.resolve([]) : bg.cachedModels().catch(function () { return []; })).then(function (have) {
        if (have.some(function (x) { return x.id && !bg.model(x.id); })) withPro = true;
        return withPro ? loadPro() : false;
      }).then(function () {
        var list = bg.models().filter(function (m) { return m.listed && (withPro || m.tier !== 'pro'); });
        return Promise.all(list.map(function (m) {
          var chk = m.tier === 'pro' && LE.bgRemovePro ? LE.bgRemovePro.check(m.id) : bg.support(m.id);
          return Promise.all([chk, bg.isCached(m.id)]).then(function (r) {
            ST.checks[m.id] = r[0]; ST.cached[m.id] = r[1];
            ST.avail[m.id] = r[0] && r[0].available === false ? false : true;
          });
        })).then(function () {
          var gpuOne = list.filter(function (m) { return m.runtime === 'webgpu'; })[0];
          return Promise.all([bg.downloadSize(list[0].id), gpuOne ? bg.downloadSize(gpuOne.id) : null]);
        }).then(function (sizes) {
          var st = {};
          list.forEach(function (m) { st[m.id] = ST.checks[m.id] && ST.checks[m.id].status; });
          ST.recAll = autoPick(bg, true).now;
          var pk = autoPick(bg);
          ST.rec = pk.now; ST.next = pk.next;
          ST.engineMissing = !!sizes[0].engine;
          ST.gpuEngine = sizes[1] ? !sizes[1].engine : ST.gpuEngine;
          if (ST.model && !bg.model(ST.model)) ST.model = null;
          fn(list, bg);
        });
      });
    });
  }
  function about(c, m) {
    var a = m.about || {}, chk = ST.checks[m.id];
    return el(c, '<details class="sxc-about"><summary>About this option</summary><dl>' +
      (a.model ? '<dt>Model</dt><dd>' + c.esc(a.model) + '</dd>' : '') + (a.licence ? '<dt>Licence</dt><dd>' + c.esc(a.licence) + '</dd>' : '') +
      '<dt>Download</dt><dd>' + (m.bytes ? (m.bytes / 1e6).toFixed(1) + ' MB (' + m.bytes.toLocaleString('en') + ' bytes), once' : m.downloadMB + ' MB, once') + ', plus the ' + Math.round(engineBytes(m) / 1e6) + ' MB AI engine the AI tools share</dd>' +
      '<dt>Engine</dt><dd>' + (m.runtime === 'webgpu' ? 'ONNX Runtime Web 1.31, WebGPU (graphics card)' : 'ONNX Runtime Web, WebAssembly (processor)') + '</dd>' +
      (a.source ? '<dt>Source</dt><dd>' + c.esc(a.source) + '</dd>' : '') + (a.notes ? '<dt>Notes</dt><dd>' + c.esc(a.notes) + '</dd>' : '') +
      (chk && chk.reasons && chk.reasons.length ? '<dt>This device</dt><dd>' + c.esc(chk.reasons.join(' ')) + '</dd>' : '') + '</dl></details>');
  }
  /* One card. kind: 'ladder' (named by its quality step), 'more' (named by its own label), 'weak', 'missing'. */
  function card(c, m, kind, name, ctx) {
    var ready = !!ST.cached[m.id], chk = ST.checks[m.id], v = verdict(c, chk), pick = kind === 'ladder' || kind === 'more';
    /* "missing": the server answered that the model file is not there (a copy published without the large models, see
       scripts/deploy.sh). Say exactly that, and that the other options are unaffected. */
    var line = kind === 'missing' ? 'Not available on this copy of the app: it was published without this option’s ' + mbOf(m, false) + ' MB model file. The other options work as usual.' :
      kind === 'weak' ? weakLine(c, m, chk) : dlLine(m, ready);
    var node = el(c, '<div class="sxc-opt is-' + kind + '" data-model="' + c.esc(m.id) + '" data-level="' + levelOf(m) + '">' +
      (pick ? '<button type="button" class="sxc-pick" role="radio" aria-checked="' + (m.id === chosen()) + '">' : '<div class="sxc-pick is-static">') +
      (m.example ? '<img class="sxc-ex" src="' + c.esc(new URL(m.example, ROOT).href) + '" alt="" width="144" height="70" loading="lazy" decoding="async">' : '<span class="sxc-ex" aria-hidden="true"></span>') +
      '<span class="sxc-otext"><span class="sxc-ohead"><b>' + c.esc(name) + '</b>' + (kind === 'ladder' ? meter(m, true) : '') + (pick && m.id === ST.rec ? '<span class="sxc-rec">Recommended for this device</span>' : '') + '</span>' +
      '<span class="sxc-obest">' + c.esc(m.bestFor) + '</span>' +
      '<span class="sxc-ometa">' + (kind === 'ladder' ? '' : meter(m)) + (pick ? '<span class="sxc-speed">' + c.esc(m.speedLabel) + '</span>' : '') +
      (pick && v[1] && v[0] !== 'err' ? '<span class="sxc-verdict is-' + v[0] + '">' + c.esc(v[1]) + '</span>' : '') + '</span>' +
      '<span class="sxc-odl' + (ready && pick ? ' is-ready' : '') + '">' + c.esc(line) + '</span></span>' +
      (pick ? '</button>' : '</div>') + '<div class="sxc-orow"></div></div>');
    var row = node.querySelector('.sxc-orow');
    if (pick) {
      node.querySelector('.sxc-pick').onclick = function () {
        ST.model = ST.insist = m.id; lsSet(MODEL_KEY, m.id);
        ctx.host.querySelectorAll('.sxc-pick[role="radio"]').forEach(function (b) { b.setAttribute('aria-checked', String(b.parentNode === node)); });
        if (ctx.onPick) ctx.onPick(m);
      };
    }
    if (kind === 'weak' && chk && chk.canForce) {
      row.appendChild(btn(c, 'Try anyway', null, 'sxc-link', function () { ST.model = m.id; lsSet(MODEL_KEY, m.id); run(c, (c.targetImage() || {}).id, { model: m.id, force: true }); }));
    }
    if (ready) {
      row.appendChild(btn(c, 'Remove from this device', null, 'sxc-link', function () {
        ctx.bg.remove(m.id).then(function () { ST.cached[m.id] = false; c.toast((kind === 'ladder' ? name + ' quality' : name) + ' removed from this device'); refresh(c); });
      }));
    }
    row.appendChild(about(c, m));
    return node;
  }
  function weakLine(c, m, chk) {
    if (m.runtime === 'webgpu') return (chk && chk.reasons && chk.reasons[0]) || 'It needs a graphics card this browser can use.';
    return (chk && chk.reasons && chk.reasons[0]) || 'This browser cannot run it.';
  }
  function fold(c, cls, title, items) {
    var d = el(c, '<details class="sxc-fold ' + cls + '"><summary>' + c.esc(title) + ' <span class="sxc-count">' + items.length + '</span></summary><div class="sxc-foldbody"></div></details>');
    var b = d.querySelector('.sxc-foldbody');
    items.forEach(function (n) { b.appendChild(n); });
    return d;
  }
  /* What cannot run here (a browser feature that is proven missing) stays in view, with the reason. */
  function shown(d) { d.open = true; return d; }
  function optionCards(c, host, list, bg, onPick) {
    host.innerHTML = '';
    var g = arrange(list), ctx = { host: host, bg: bg, onPick: onPick };
    var ladder = el(c, '<div class="sxc-ladder" role="radiogroup" aria-label="Quality"></div>');
    g.ladder.forEach(function (s) { ladder.appendChild(card(c, s.m, 'ladder', s.name, ctx)); });
    host.appendChild(ladder);
    if (g.more.length) {
      var more = fold(c, 'sxc-morechoices', 'More choices', g.more.map(function (m) { return card(c, m, 'more', m.label, ctx); }));
      more.querySelector('.sxc-foldbody').setAttribute('role', 'radiogroup');
      more.querySelector('.sxc-foldbody').setAttribute('aria-label', 'More choices');
      if (g.more.some(function (m) { return m.id === chosen() || pastOf(m.id).failed; })) more.open = true;
      host.appendChild(more);
    }
    if (g.weak.length) host.appendChild(shown(fold(c, 'sxc-weak', 'Cannot run in this browser', g.weak.map(function (m) { return card(c, m, 'weak', m.label, ctx); }))));
    if (g.missing.length) host.appendChild(shown(fold(c, 'sxc-missing', 'Not available on this copy of the app', g.missing.map(function (m) { return card(c, m, 'missing', m.label, ctx); }))));
  }
  function askCopy(c, m, ready) {
    if (ready) return 'Ready on this device. It works offline, and your photo stays on this device.';
    var n = mbOf(m, engineMissing(m));
    if (isLarge(m)) return 'Large one-time download (about ' + n + ' MB). Best on Wi-Fi. It stays on this device and then works offline. Your photo is never uploaded.';
    return 'Downloads ' + (n < 20 ? 'a small helper' : 'a helper') + ' once (about ' + n + ' MB). It stays on this device and works offline. Your photo is never uploaded.';
  }
  function firstUseNote(c, node) {
    node.textContent = 'Runs on this device; your photo is never uploaded.';
  }
  /* Before a large download: ask once, with the plain size line, and check free space first. */
  function renderConfirm(c, body, img) {
    var cf = ST.confirm, m = LE.bgRemove && LE.bgRemove.model(cf.model);
    if (!m) { ST.confirm = null; return false; }
    var name = displayName(m);
    var box = el(c, '<div class="sxc-ask sxc-confirm" role="group" aria-label="Download"><h3>Download ' + c.esc(name) + '?</h3><p class="sxc-ask-p">' + c.esc(askCopy(c, m, false)) + '</p>' +
      '<p class="sx-note">You can cancel at any time; nothing half-finished is kept. Remove it later from this panel or from Storage.</p></div>');
    box.appendChild(btn(c, 'Download and remove', 'cutout', 'btn btn-gold sx-block sxc-go sxc-confirm-go', function () {
      ST.confirm = null; remember(m.id); run(c, img.id, { model: m.id, confirmed: true, force: cf.force });
    }));
    box.appendChild(btn(c, 'Not now', null, 'btn btn-ghost btn-sm sxc-confirm-no', function () { ST.confirm = null; c.renderPanel(true); }));
    body.appendChild(box);
    return true;
  }
  function displayName(m) {
    if (!m) return 'this option';
    if (m.tier === 'pro' || m.id === 'u2netp') {
      var g = arrange(LE.bgRemove.models().filter(function (x) { return x.listed && ST.checks[x.id]; }));
      var s = g.ladder.filter(function (x) { return x.m.id === m.id; })[0];
      if (s) return s.name + ' quality';
    }
    return m.label;
  }
  /* The calm warning after a run that did not finish: what happened, and what to do. Every option stays where it was. */
  function errorCard(c, body, img) {
    var err = ST.error && ST.error.layerId === img.id ? ST.error : null;
    if (err) {
      var copy = errorCopy(err.code, nameOf(err.model));
      var card0 = el(c, '<div class="sxc-alert" role="alert"><strong>' + c.esc(copy[0]) + '</strong><p>' + c.esc(err.code === 'unsupported' && err.message ? err.message : copy[1]) + '</p><div class="sxc-alert-act"></div></div>');
      var act = card0.querySelector('.sxc-alert-act');
      var again = function (cls) {
        act.appendChild(btn(c, 'Try again', 'reset', 'btn btn-sm' + (cls || ''), function () {
          /* out of memory, or a run that ended the tab: the next try works at half the size */
          var was = err.code === 'memory' ? err.maxSide : err.code === 'crash' ? pastOf(err.model).maxSide : 0;
          run(c, img.id, { model: err.model, again: true, auto: err.auto, instead: err.instead, maxSide: was ? Math.max(256, Math.round(was / 2)) : 0 });
        }));
      };
      var quickly = function () {
        if (err.model !== 'u2netp') act.appendChild(btn(c, 'Use Quick', 'sparkle', 'btn btn-ghost btn-sm', function () { run(c, img.id, { model: 'u2netp', again: true, instead: err.model }); }));
        act.appendChild(btn(c, 'Cancel', null, 'btn btn-ghost btn-sm', function () { ST.error = null; c.renderPanel(true); }));
      };
      if (err.code === 'no-subject') {
        act.appendChild(btn(c, 'Cut out by hand', 'brush', 'btn btn-sm', function () { beginRefine(c, img.id, { manual: true }); }));
        if (err.model !== 'u2net-int8' && ST.checks['u2net-int8'] && ST.checks['u2net-int8'].status === 'ok') act.appendChild(btn(c, 'Try More detail', 'sparkle', 'btn btn-ghost btn-sm', function () { run(c, img.id, { model: 'u2net-int8' }); }));
      } else if (err.code === 'quota') {
        if (window.LEPwa && LEPwa.openStorage) act.appendChild(btn(c, 'See what is stored', null, 'btn btn-sm', function () { LEPwa.openStorage({ free: true }); }));
        again(); quickly();
      } else if (err.code !== 'unsupported') {
        again(); quickly();
      }
      body.appendChild(card0);
    }
  }
  function renderStart(c, body, img) {
    if (ST.confirm && ST.confirm.layerId === img.id && renderConfirm(c, body, img)) return;
    errorCard(c, body, img);
    var ask = el(c, '<div class="sxc-ask" data-le-help="cutout.remove"><h3>Remove the background? <span class="sxc-beta">Beta</span></h3><p class="sxc-ask-p sxc-first">Works best with one clear subject. It runs on this device; your photo is never uploaded.</p></div>');
    var go = btn(c, 'Remove background', 'cutout', 'btn btn-gold sx-block sxc-go', function () { run(c, img.id); });
    ask.appendChild(go);
    ask.appendChild(btn(c, 'Open the editor', 'adjust', 'btn btn-ghost btn-sm sx-block sxc-editor', function () { openEditor(c, { layer: img.id }); }));
    ask.appendChild(matteToggle(c));
    body.appendChild(ask);
    var other = el(c, '<details class="sxc-other"><summary data-le-help="cutout.model">Other quality options</summary><div class="sxc-models"><p class="sx-note">Checking this device…</p></div></details>');
    body.appendChild(other);
    var row = el(c, '<div class="sxc-acts sxc-more" role="group" aria-label="Other ways to cut out"><h3 class="sxc-acts-h">Or do it yourself</h3></div>');
    row.appendChild(actRow(c, 'sxc-manual', 'brush', 'Cut out by hand', 'Paint over what to keep', function () { toggleRefine(c, img.id, { manual: true }); }));
    row.appendChild(actRow(c, 'sxc-boxit', 'crop', 'Box the subject', 'Draw a box round what to keep', function () { preciseTools(c, img.id, 'box'); }));
    row.appendChild(actRow(c, 'sxc-precise', 'wand', 'Precise tools', 'Outline, click hints or pick a colour', function () { preciseTools(c, img.id); }, 'cutout.manual'));
    body.appendChild(row);
    var host = other.querySelector('.sxc-models');
    var p = ask.querySelector('.sxc-ask-p');
    function paint(m) {
      p.textContent = 'Works best with one clear subject. It runs on this device; your photo is never uploaded.';
      var v = ST.checks[m.id];
      go.disabled = !!(v && v.status === 'unsupported' && !v.canForce);
    }
    var filled = false, pending = false, again = false;
    function fill() {
      pending = true; again = false;
      survey(function (list, bg) {
        pending = false;
        if (!host.isConnected) return;
        if (again && other.open) { fill(); return; }   /* opened while the first check ran: check again with the large options */
        filled = other.open;
        if (other.open) optionCards(c, host, list, bg, paint);
        paint(bg.model(chosen()) || list[0]);
      }, other.open).catch(function () {
        pending = false;
        if (host.isConnected) host.innerHTML = '<p class="sx-note is-warn">The background remover could not load. Check your connection and reopen this panel.</p>';
      });
    }
    other.addEventListener('toggle', function () {
      lsSet('le-cutout-other', other.open);
      if (other.open && !filled) { if (pending) again = true; else fill(); }
    });
    if (lsGet('le-cutout-other', false)) other.open = true;
    fill();
  }
  /* Soft edges (auto-matte) on by default: hair and soft edges get true partial transparency. Remembered per device. */
  function matteToggle(c) {
    var on = lsGet(MATTE_KEY, true) !== false;
    var lab = el(c, '<label class="sxc-matte"><input type="checkbox"' + (on ? ' checked' : '') + '><span>Soft edges for hair</span></label>');
    lab.querySelector('input').addEventListener('change', function (e) { lsSet(MATTE_KEY, !!e.target.checked); });
    return lab;
  }
  function renderRunning(c, body) {
    var job = ST.run;
    var node = el(c, '<div class="sxc-progress" id="sxc-progress" aria-live="polite"><div class="sxc-run-art">' + c.ic('cutout') + '</div><p class="sxc-stage"></p><div class="sxc-bar"><i></i></div></div>');
    if (LE.fb && LE.fb.think) { var art = node.querySelector('.sxc-run-art'); art.textContent = ''; LE.fb.think(art.appendChild(document.createElement('span')), '', 30); }   /* the thinking orb */
    body.appendChild(node);
    var cancelBtn = btn(c, 'Cancel', 'x', 'btn sx-block', function () { cancel(); });
    body.appendChild(cancelBtn);
    body.appendChild(el(c, '<p class="sx-note">Runs on this device. Your photo is not uploaded. Cancel leaves your design as it was.</p>'));
    paintProgress();
    void job;
  }
  function btn(c, label, icon, cls, fn) {
    var b = el(c, '<button type="button" class="' + (cls || 'btn btn-ghost btn-sm') + '">' + (icon ? c.ic(icon) : '') + '<span>' + c.esc(label) + '</span></button>');
    if (fn) b.onclick = fn;
    return b;
  }
  /* An action row: icon, a name and one plain line on what it does. Full width, so no name is ever cut short, and the
     line answers "which one do I want?" without a trip to the help. pressed: a tool that stays on (the row says so). */
  function actRow(c, cls, icon, title, hint, fn, help, pressed) {
    var b = el(c, '<button type="button" class="sxc-act ' + cls + '"' + (pressed != null ? ' aria-pressed="' + !!pressed + '"' : '') + '>' +
      '<span class="sxc-act-ic" aria-hidden="true">' + c.ic(icon) + '</span><span class="sxc-act-t"><b>' + c.esc(title) + '</b><small>' + c.esc(hint) + '</small></span>' +
      (pressed != null ? '<span class="sxc-act-on" aria-hidden="true">On</span>' : '') + '</button>');
    if (help) b.setAttribute('data-le-help', help);
    if (fn) b.onclick = fn;
    return b;
  }
  var OUTLINE_COLORS = ['#FFFFFF', '#17131F', '#FFD43B', '#FF4D6D', '#2F6BFF', '#17A37A'];
  var BACK_COLORS = ['#FFD43B', '#FF4D6D', '#2F6BFF', '#17131F', '#F2EFE9', '#17A37A'];
  /* Colours by name: people (and screen readers) say "yellow", not "#FFD43B". */
  var COLOR_NAMES = { '#FFFFFF': 'White', '#17131F': 'Black', '#FFD43B': 'Yellow', '#FF4D6D': 'Pink', '#2F6BFF': 'Blue', '#17A37A': 'Green', '#F2EFE9': 'Cream' };
  function colorName(col) { return COLOR_NAMES[col] || col; }
  function renderDone(c, body, img) {
    var cut = img.cutout;
    var id = img.id;
    var k = kOf(c);
    errorCard(c, body, img);
    var nt = ST.note && ST.note.layerId === id ? ST.note : null;
    if (nt) {
      var nc = el(c, '<div class="sxc-alert sxc-used" role="status"><p>' + c.esc(nt.text) + '</p><div class="sxc-alert-act"></div></div>');
      nc.querySelector('.sxc-alert-act').appendChild(btn(c, 'Try ' + nameOf(nt.model) + ' again', 'reset', 'btn btn-sm', function () { run(c, id, { model: nt.model, again: true }); }));
      body.appendChild(nc);
    }
    var head = el(c, '<div class="sxc-donehead"><span class="sxc-beta">Beta</span><span class="sx-note">' + c.esc(modelName(cut.model)) + '</span></div>');
    body.appendChild(head);
    body.appendChild(c.ui.seg([['cut', 'Cut-out'], ['orig', 'Original']], cut.enabled === false ? 'orig' : 'cut', function (v) {
      c.patch(id, { cutout: { enabled: v === 'cut' } });
    }, 'sxc-seg'));
    var s3 = c.ui.section('Put it on');
    s3.setAttribute('data-le-help', 'cutout.backdrop');
    var b3 = s3.querySelector('.sx-sec-body');
    var has = backdropsOf(c, img)[0];
    var kind = !has ? 'transparent' : has.type === 'image' ? 'blur' : 'color';
    var row = el(c, '<div class="sxc-put" role="group" aria-label="Backdrop"></div>');
    [['transparent', 'Transparent'], ['blur', 'Blurred photo'], ['color', 'Colour']].forEach(function (o) {
      var b = el(c, '<button type="button" class="sx-chip" aria-pressed="' + (kind === o[0]) + '">' + (o[0] === 'transparent' ? '<i class="sxc-clear" aria-hidden="true"></i>' : '') + o[1] + '</button>');
      b.onclick = function () { putOn(c, id, o[0], o[0] === 'color' ? (has && has.fill && has.fill.color) || BACK_COLORS[0] : null); c.renderPanel(true); };
      row.appendChild(b);
    });
    b3.appendChild(row);
    if (kind === 'color') {
      var bc = el(c, '<div class="sx-chips sxc-colors" role="group" aria-label="Backdrop colour"></div>');
      BACK_COLORS.forEach(function (col) {
        var b = el(c, '<button type="button" class="sx-chip-color" aria-label="' + colorName(col) + ' backdrop" title="' + colorName(col) + '" aria-pressed="' + (has.fill && has.fill.color && has.fill.color.toUpperCase() === col) + '" style="background:' + col + '"></button>');
        b.onclick = function () { c.patch(has.id, { fill: { type: 'solid', color: col } }); c.renderPanel(true); };
        bc.appendChild(b);
      });
      b3.appendChild(bc);
    }
    var pg = btn(c, 'Page background…', 'background', 'btn btn-ghost btn-sm', function () { c.openPanel('background'); });
    b3.appendChild(pg);
    body.appendChild(s3);

    /* Fix edges: one job, one row. The other ways to do it are small buttons under it, not rows that look the same. */
    var tools = el(c, '<div class="sxc-acts sxc-tools" role="group" aria-label="Fix edges"><h3 class="sxc-acts-h">Fix edges</h3></div>');
    tools.appendChild(actRow(c, 'sxc-refine', 'brush', 'Touch up by hand', 'Brush over parts to keep or erase', function () { toggleRefine(c, id); }, 'cutout.refine', !!BR));
    var ways = el(c, '<div class="sxc-ways" role="group" aria-label="Other ways to fix edges"></div>');
    ways.appendChild(btn(c, 'Draw a box', null, 'sx-chip sxc-boxit', function () { preciseTools(c, id, 'box'); }));
    var precise = btn(c, 'Outline or colour', null, 'sx-chip sxc-precise', function () { preciseTools(c, id); });
    precise.setAttribute('aria-pressed', String(toolsOpen()));
    ways.appendChild(precise);
    ways.appendChild(btn(c, 'Bigger view', null, 'sx-chip sxc-editor', function () { openEditor(c, { layer: id }); }));
    tools.appendChild(ways);
    body.appendChild(tools);
    /* A better option arrived in the background (download policy): offer it once, quietly. */
    var imp = ST.improve;
    if (imp && imp.layerId === id && imp.model !== cut.model && ST.cached[imp.model]) {
      body.appendChild(btn(c, 'Improve this cut-out', 'sparkle', 'btn btn-ghost btn-sm sxc-improve', function () { ST.improve = null; run(c, id, { model: imp.model, auto: true }); }));
    }
    /* Not right yet: run it again with another quality. Soft edges sits here, beside the runs it changes. */
    var redo = el(c, '<div class="sxc-redo"><h3 class="sxc-acts-h">Not quite right?</h3><p class="sx-note">Run it again with another quality.</p><div class="sxc-retry" role="group" aria-label="Run again with"></div></div>');
    var others = redo.querySelector('.sxc-retry');
    redo.appendChild(matteToggle(c));
    body.appendChild(redo);
    remover().then(function (bg) {
      bg.models().filter(function (m) { return m.listed && m.id !== cut.model && (m.tier !== 'pro' || (ST.checks[m.id] && ST.avail[m.id] !== false)); }).forEach(function (m) {
        var chk = ST.checks[m.id];
        var p = chk ? Promise.resolve(chk) : bg.support(m.id).then(function (r) { ST.checks[m.id] = r; return r; });
        p.then(function (r) {
          if (!others.isConnected || r.status === 'unsupported') return;
          others.appendChild(btn(c, displayName(m).replace(/ quality$/, ''), null, 'sx-chip sxc-try', function () { run(c, id, { model: m.id }); }));
          others.lastChild.setAttribute('aria-label', 'Run again with ' + displayName(m));
          redo.classList.add('has-choices');
        });
      });
    });

    /* Edges and the outline are finishing touches: folds that open once used. */
    var s1 = foldx(c, 'Edges', 'cutout.edges', { active: !!cut.feather });
    s1.querySelector('.sx-sec-body').appendChild(c.ui.slider({ label: 'Soften the edge', min: 0, max: 30, value: Math.round((cut.feather || 0) / k), onInput: function (v, key) { c.patch(id, { cutout: { feather: v * k } }, key); } }));
    body.appendChild(s1);

    var ol = cut.outline || { width: 0, color: '#FFFFFF' };
    var s2 = foldx(c, 'Outline & shadow', 'cutout.outline', { active: !!ol.width || !!img.shadow });
    var b2 = s2.querySelector('.sx-sec-body');
    b2.appendChild(c.ui.slider({ label: 'Thickness', min: 0, max: 40, value: Math.round((ol.width || 0) / k), onInput: function (v, key) {
      var cur = c.L(id);
      var color = (cur.cutout && cur.cutout.outline && cur.cutout.outline.color) || '#FFFFFF';
      c.patch(id, { cutout: { outline: v ? { width: v * k, color: color } : null } }, key);
    } }));
    var chips = el(c, '<div class="sx-chips sxc-colors" role="group" aria-label="Outline colour"></div>');
    OUTLINE_COLORS.forEach(function (col) {
      var b = el(c, '<button type="button" class="sx-chip-color" aria-label="' + colorName(col) + ' outline" title="' + colorName(col) + '" aria-pressed="' + (!!cut.outline && cut.outline.color.toUpperCase() === col) + '" style="background:' + col + '"></button>');
      b.onclick = function () { var cur = c.L(id); var w = cur.cutout.outline ? cur.cutout.outline.width : 8 * k; c.patch(id, { cutout: { outline: { width: w, color: col } } }); c.renderPanel(true); };
      chips.appendChild(b);
    });
    var more = el(c, '<button type="button" class="sx-chip-color is-more" aria-label="More outline colours">' + c.ic('plus') + '</button>');
    more.onclick = function () {
      c.colorPop(more, { value: ol.color, title: 'Outline colour', onChange: function (v, key) { var cur = c.L(id); var w = cur.cutout.outline ? cur.cutout.outline.width : 8 * k; c.patch(id, { cutout: { outline: { width: w, color: v } } }, key); } });
    };
    chips.appendChild(more);
    b2.appendChild(chips);
    b2.appendChild(c.ui.toggle('Soft shadow', !!img.shadow, function (on) {
      c.patch(id, { shadow: on ? { color: 'rgba(15,12,20,.45)', blur: 28 * k, x: 0, y: 14 * k } : null });
    }, 'Follows the subject’s shape'));
    body.appendChild(s2);

    var foot = el(c, '<div class="sx-row-between sxc-foot"></div>');
    foot.appendChild(btn(c, 'Remove cut-out', 'trash', 'btn btn-ghost btn-sm', function () { c.patch(id, { cutout: null }); c.renderPanel(true); }));
    body.appendChild(foot);
    body.appendChild(el(c, '<p class="sx-note">Your original photo is untouched. Show the original at any time, or refine the edges with the brush.</p>'));
  }
  /* The Remove background editor (le-studio-cutout-editor.js, lazy): a large preview, subjects, models and edges. */
  function openEditor(c, o) {
    var need = window.LEStudioCutoutEditor ? Promise.resolve() : LE.lazy(ROOT + 'assets/js/le-cutout-kit.js').then(function () { return LE.lazy(ROOT + 'assets/js/le-studio-cutout-editor.js'); });
    return need.then(function () { return window.LEStudioCutoutEditor.open(o); }, function () { c.toast('The background editor could not be loaded.'); return null; });
  }
  /* Outline / lasso, click hints, pick a colour, edges and crop (le-studio-cutout-tools.js + le-cutout-kit.js, loaded here). */
  function toolsOpen() { return !!(window.LEStudioCutoutTools && window.LEStudioCutoutTools.state()); }
  /* A second click on Precise tools leaves them (mode 'cutout-tools'; Done applies a ready outline). */
  function preciseTools(c, id, tool) {
    if (toolsOpen() && !tool) { var md = modes(c); if (md && md.active() === 'cutout-tools') md.leave('cutout-tools', 'done'); else window.LEStudioCutoutTools.close(); return Promise.resolve(false); }
    var need = window.LEStudioCutoutTools ? Promise.resolve() : LE.lazy(ROOT + 'assets/js/le-cutout-kit.js').then(function () { return LE.lazy(ROOT + 'assets/js/le-studio-cutout-tools.js'); });
    return need.then(function () { return window.LEStudioCutoutTools.open(id, tool); }, function () { c.toast('The precise tools could not be loaded.'); });
  }
  function foldx(c, title, id, o) { return P._fold ? P._fold(c, title, id, Object.assign({ help: id }, o || {})) : c.ui.section(title); }
  function modelName(id) {
    if (id === 'manual') return 'Cut out by hand';
    var m = LE.bgRemove && LE.bgRemove.model(id);
    return m ? (m.tier === 'pro' || m.id === 'u2netp' ? displayName(m) : m.label + ' quality') : 'Cut-out';
  }
  P.cutout = {
    title: 'Remove background', eyebrow: 'Beta · on this device', select: true,
    render: function (c, body) {
      var img = c.targetImage();
      if (!img || !c.S.project) {
        body.appendChild(c.ui.empty(c.S.project ? 'Select a photo' : 'Choose a photo', c.S.project ? 'Tap a photo on the canvas to remove its background.' : 'Pick a photo from this device to remove its background. It stays on this device.', [{ label: c.S.project ? 'Add a photo' : 'Choose a photo', gold: true, fn: function () { c.pickFiles('add'); } }]));
        return;
      }
      if (ST.handoff === img.id) { body.appendChild(el(c, '<p class="sx-note sxc-handoff" role="status">Bringing in your cut-out…</p>')); return; }
      if (ST.run && ST.run.layerId === img.id) renderRunning(c, body);
      else if (img.cutout) renderDone(c, body, img);
      else renderStart(c, body, img);
    },
    doc: function (c, body) { void body; if (!ST.run) c.renderPanel(true); }
  };

  /* Entry cards in Edit photo and Effects. */
  function entryCard(c, img) {
    var card = el(c, '<div class="sxc-entry"></div>');
    if (img.cutout) {
      card.appendChild(el(c, '<div class="sxc-entry-txt"><b>Cut-out <span class="sxc-beta">Beta</span></b><small>' + (img.cutout.enabled === false ? 'Showing the original' : 'Background removed') + '</small></div>'));
      card.appendChild(btn(c, 'Options', 'cutout', 'btn btn-sm', function () { c.openPanel('cutout'); }));
    } else {
      card.appendChild(el(c, '<div class="sxc-entry-txt"><b>Remove background <span class="sxc-beta">Beta</span></b><small>One tap, on this device</small></div>'));
      card.appendChild(btn(c, ST.run ? 'Working…' : 'Remove', 'cutout', 'btn btn-sm', function () { quick(c, img.id); }));
    }
    return card;
  }
  ['effects'].forEach(function (pid) {   /* Edit photo has its own Remove background row (le-studio-photo.js) */
    var spec = P[pid];
    if (!spec || spec._cutout) return;
    var orig = spec.render;
    spec.render = function (c, body, o) {
      orig.call(this, c, body, o);
      var img = pid === 'adjust' ? c.targetImage() : c.one();
      if (!img || img.type !== 'image' || !c.S.project) return;
      var card = entryCard(c, img);
      var at = pid === 'adjust' ? body.querySelector('.sx-quick') : null;
      if (at && at.nextSibling) body.insertBefore(card, at.nextSibling);
      else body.insertBefore(card, body.firstChild);
    };
    spec._cutout = true;
  });

  /* One tap: run straight away when the model is already on this device, otherwise explain the download first. */
  function quick(c, layerId) {
    var l = c.L(layerId);
    if (!l || l.type !== 'image') return Promise.resolve(null);
    if (l.cutout || ST.run) { c.openPanel('cutout'); return Promise.resolve(null); }
    c.scene.select([layerId]);
    c.openPanel('cutout');
    return run(c, layerId).catch(function () { return null; });
  }

  CMDS.cutout = function (c) { var l = c.one(); if (l && l.type === 'image') quick(c, l.id); else c.openPanel('cutout'); };

  hook('photo-tools', function (c, l) {
    if (!l || l.type !== 'image') return '';
    var label = l.cutout ? 'Cut-out' : 'Remove BG';
    /* Icon only on phones, so the button does not push Filters into More at 360 px; the name stays in aria-label. */
    var phone = typeof c.isPhone === 'function' && c.isPhone();
    return '<button type="button" class="sx-tb' + (phone ? '' : ' has-text') + ' sxc-tb" data-cmd="cutout" aria-label="' + (l.cutout ? 'Cut-out options' : 'Remove background (Beta)') + '" title="' + (l.cutout ? 'Cut-out options' : 'Remove background (Beta)') + '"' + (l.cutout ? ' aria-pressed="true"' : '') + '>' + c.ic('cutout') + (phone ? '' : '<span>' + label + '</span>') + '</button>';
  });

  /* ---------- refine: the studio mode 'cutout-refine' ----------
     Brush, Pen, Lasso and Magic all edit one working mask (BR.work: white, alpha = mask) and share one undo / redo stack of
     region snapshots. The document is not touched until Done, which stores the mask like a model run (storeMask, one undo
     step); Cancel, Esc and leaving the photo discard everything since entering. Views: Overlay (removed areas tinted red),
     Cut-out (removed areas on a checkerboard), Original; \ or the Compare button shows the original while held. */
  var RT = [['brush', 'Brush', 'brush', 'B'], ['pen', 'Pen', 'cxPen', 'P'], ['lasso', 'Lasso', 'cxLasso', 'L'], ['magic', 'Magic', 'wand', 'W']];
  var RV = [['overlay', 'Overlay', 'eye', 'Removed areas tinted red'], ['cutout', 'Cut-out', 'grid', 'The subject on a checkerboard'], ['original', 'Original', 'image', 'The photo before the cut-out']];
  var RKEY = 'le-cutout-refine', UNDO_BYTES = 256e6, UNDO_MAX = 60;
  function modes(c) { return (c && c.modes) || window.LEStudioModes || null; }
  function normMode(m) { return m === 'restore' || m === 'keep' ? 'keep' : m === 'erase' ? 'erase' : null; }
  function toolName(t) { var r = RT.filter(function (x) { return x[0] === t; })[0]; return r ? r[1] : 'Brush'; }
  function hintOf(t, touch) {
    var tap = touch ? 'Tap' : 'Click';
    return ({
      brush: touch ? 'Paint to keep or erase · pinch to zoom' : 'Paint to keep or erase · [ ] size · Space+drag to pan',
      pen: tap + ' to add points, drag for curves · ' + tap.toLowerCase() + ' the first point' + (touch ? '' : ' or press Enter') + ' to fill',
      lasso: 'Draw around an area · it fills when you let go',
      magic: tap + ' an area of similar colour to fill it'
    })[t] || '';
  }
  function rPrefs() { var p = lsGet(RKEY, null); return p && typeof p === 'object' ? p : {}; }
  function rSave() { if (BR) lsSet(RKEY, { hardness: BR.hardness, feather: BR.feather, tolerance: BR.tolerance }); }
  function clampN(v, a, b, d) { v = Number(v); return isFinite(v) ? Math.max(a, Math.min(b, v)) : d; }

  function beginRefine(c, layerId, opts) {
    c = c || studio;
    opts = opts || {};
    var l = c.L(layerId);
    if (!l || l.type !== 'image' || BR || ST.run) return false;
    var mem = c.mem[l.src];
    if (!mem || !mem.canvas) return false;
    /* The last refine is still being saved: start once its mask is on the layer (it would otherwise land on top of this one). */
    if (ST.storing) return ST.storing.then(function () { return beginRefine(c, layerId, opts); }, function () { return beginRefine(c, layerId, opts); });
    /* The precise tools are the other cut-out mode: finish them first (a ready outline is applied), then start here. */
    var tools = window.LEStudioCutoutTools;
    if (tools && tools.state && tools.state()) {
      return Promise.resolve(tools.finish ? tools.finish() : tools.close()).then(function () { return beginRefine(c, layerId, opts); });
    }
    var md = modes(c), pr = rPrefs();
    /* Entering the mode finishes any other one (crop, draw…) before the working copy is made. */
    if (md) md.enter('cutout-refine', { label: 'Refine cut-out', icon: 'brush', hint: hintOf(opts.tool || 'brush', c.isPhone()), doneLabel: 'Done', cancelLabel: 'Cancel',
      done: function () { endRefine(c, true); }, cancel: function () { endRefine(c, false); } });
    l = c.L(layerId);
    if (!l || BR) { if (md) md.ended('cutout-refine'); return false; }
    var work;
    var stored = l.cutout && c.mem[l.cutout.asset] && c.mem[l.cutout.asset].canvas;
    if (stored && !opts.manual) work = maskWorkCopy(stored);
    else {
      var cap = 4096, s = Math.min(1, cap / Math.max(mem.canvas.width, mem.canvas.height));
      work = document.createElement('canvas');
      work.width = Math.max(1, Math.round(mem.canvas.width * s)); work.height = Math.max(1, Math.round(mem.canvas.height * s));
      var wx = work.getContext('2d');
      wx.fillStyle = '#fff'; wx.fillRect(0, 0, work.width, work.height);
    }
    var prev = document.createElement('canvas');
    prev.width = work.width; prev.height = work.height;
    var tool = RT.some(function (t) { return t[0] === opts.tool; }) ? opts.tool : 'brush';
    BR = {
      c: c, id: l.id, src: l.src, orig: l.cutout ? JSON.parse(JSON.stringify(l.cutout)) : null, work: work, wctx: work.getContext('2d', { willReadFrequently: true }), prev: prev,
      tool: tool, mode: normMode(opts.mode) || (l.cutout && !opts.manual ? 'keep' : 'erase'), size: lsGet('le-cutout-brush', 48),
      hardness: clampN(pr.hardness, 0, 100, 50), feather: clampN(pr.feather, 0, 40, 0), tolerance: clampN(pr.tolerance, 0, 100, 18), view: 'overlay', hold: false,
      undo: [], redo: [], dirty: !!opts.manual, key: 'cutout-live-' + Date.now().toString(36), pointers: {}, stroke: null, pinch: null, ghost: null,
      pen: { pts: [], drag: null }, lasso: null, tap: null, space: false, panelWas: c.S.panel
    };
    c.scene.addAsset(BR.key, work);
    c.scene._patch(l.id, { cutout: cutoutSpec(l.cutout, { asset: BR.key, enabled: true, model: l.cutout ? l.cutout.model : 'manual', refine: l.cutout ? l.cutout.refine : 'none' }) });
    c.scene._mark();
    buildGhostSource(mem.canvas);
    mountOverlay(c);
    /* A full-canvas mode: on phones the sheet goes down, on narrow screens the panel closes (it comes back on Done). */
    if (c.S.panel && (c.isPhone() || window.innerWidth < 1280)) { c.closePanel(); if (c.S.autoFit) c.fit(); }
    sizeOverlay();
    c.renderToolbar();
    if (c.S.panel === 'cutout') c.renderPanel(true);
    if (c.isPhone()) c.toast(hintOf(BR.tool, true));
    return true;
  }
  function buildGhostSource(src) {
    var s = Math.min(1, 2048 / Math.max(src.width, src.height));
    var g = document.createElement('canvas');
    g.width = Math.max(1, Math.round(src.width * s)); g.height = Math.max(1, Math.round(src.height * s));
    g.getContext('2d').drawImage(src, 0, 0, g.width, g.height);
    var tint = document.createElement('canvas');
    tint.width = g.width; tint.height = g.height;
    var tx = tint.getContext('2d');
    tx.drawImage(g, 0, 0);
    tx.globalCompositeOperation = 'source-atop';
    tx.fillStyle = 'rgba(225,29,72,.55)';
    tx.fillRect(0, 0, tint.width, tint.height);
    var rem = document.createElement('canvas');
    rem.width = g.width; rem.height = g.height;
    BR.ghost = { src: g, tint: tint, rem: rem };
    refreshGhost();
  }
  /* What is removed (alpha = 1 - mask), at preview size: every view draws through it. */
  function refreshGhost() {
    if (!BR || !BR.ghost) return;
    var r = BR.ghost.rem, x = r.getContext('2d');
    x.globalCompositeOperation = 'copy';
    x.fillStyle = '#fff'; x.fillRect(0, 0, r.width, r.height);
    x.globalCompositeOperation = 'destination-out';
    x.drawImage(BR.work, 0, 0, r.width, r.height);
    x.globalCompositeOperation = 'source-over';
  }
  function mountOverlay(c) {
    var host = c.E.sceneEl;
    var ov = document.createElement('div');
    ov.className = 'sxc-brush sxc-refine-ov';
    ov.setAttribute('data-tool', BR.tool);
    ov.setAttribute('aria-label', 'Refine the cut-out: keep or erase areas');
    ov.tabIndex = -1;
    ov.innerHTML = '<canvas></canvas><p class="sxc-tip" aria-hidden="true"></p><p class="sxc-live sx-sr" aria-live="polite"></p>';
    host.appendChild(ov);
    var rootEl = document.getElementById('sx');
    if (rootEl) rootEl.classList.add('is-cutbrush');
    BR.ov = ov; BR.cv = ov.querySelector('canvas');
    /* The overlay sits inside the scene element: keep its events away from the scene's own handlers. */
    ['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'touchstart', 'touchmove', 'mousedown', 'dblclick', 'click'].forEach(function (t) {
      ov.addEventListener(t, function (e) { e.stopPropagation(); });
    });
    ov.addEventListener('pointerdown', onDown);
    ov.addEventListener('pointermove', onMove);
    ov.addEventListener('pointerup', onUp);
    ov.addEventListener('pointercancel', function (e) { onUp(e, true); });
    ov.addEventListener('pointerleave', function () { if (BR) { BR.hover = null; drawOverlay(); } });
    ov.addEventListener('wheel', function (e) { e.stopPropagation(); onWheel(e); }, { passive: false });
    ov.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    paintTip();
  }
  function paintTip() {
    if (!BR || !BR.ov) return;
    BR.ov.setAttribute('data-tool', BR.tool);
    BR.ov.classList.toggle('is-pan', !!BR.space);
    var tip = BR.ov.querySelector('.sxc-tip');
    if (tip) tip.textContent = BR.tool === 'brush' ? '' : hintOf(BR.tool, BR.c.isPhone());
  }
  function say(t) { var a = BR && BR.ov && BR.ov.querySelector('.sxc-live'); if (a) a.textContent = t; }
  function sizeOverlay() {
    if (!BR || !BR.cv) return;
    var r = BR.ov.getBoundingClientRect(), dpr = Math.min(window.devicePixelRatio || 1, 2);
    BR.cv.width = Math.max(1, Math.round(r.width * dpr)); BR.cv.height = Math.max(1, Math.round(r.height * dpr));
    BR.dpr = dpr;
    drawOverlay();
  }
  function view() { return BR.c.scene.view(); }
  var CHECK = null;
  function checker() {
    if (CHECK) return CHECK;
    CHECK = document.createElement('canvas');
    CHECK.width = CHECK.height = 16;
    var x = CHECK.getContext('2d');
    x.fillStyle = '#FFFFFF'; x.fillRect(0, 0, 16, 16);
    x.fillStyle = '#D6D3DE'; x.fillRect(0, 0, 8, 8); x.fillRect(8, 8, 8, 8);
    return CHECK;
  }
  function curView() { return BR.hold ? 'original' : BR.view; }
  function drawOverlay() {
    if (!BR || !BR.cv) return;
    var x = BR.cv.getContext('2d'), v = view(), l = BR.c.scene._find(BR.id);
    x.setTransform(1, 0, 0, 1, 0, 0);
    x.clearRect(0, 0, BR.cv.width, BR.cv.height);
    if (!l) return;
    x.setTransform(BR.dpr, 0, 0, BR.dpr, 0, 0);
    var g = BR.ghost, vw = curView();
    if (g) {
      var cr = l.crop || { x: 0, y: 0, w: 1, h: 1 }, dw = l.w * v.zoom, dh = l.h * v.zoom;
      x.save();
      x.translate(v.panX + (l.x + l.w / 2) * v.zoom, v.panY + (l.y + l.h / 2) * v.zoom);
      x.rotate((l.rotation || 0) * Math.PI / 180);
      if (l.flipX || l.flipY) x.scale(l.flipX ? -1 : 1, l.flipY ? -1 : 1);
      var sx = cr.x * g.src.width, sy = cr.y * g.src.height, sw = Math.max(1, cr.w * g.src.width), sh = Math.max(1, cr.h * g.src.height);
      x.imageSmoothingEnabled = dw / sw < 2;
      /* The removed areas, drawn on top of the design: tinted photo, checkerboard, or the photo itself (Original). */
      if (vw === 'cutout') { x.fillStyle = x.createPattern(checker(), 'repeat'); x.fillRect(-dw / 2, -dh / 2, dw, dh); }
      else { x.globalAlpha = vw === 'overlay' ? 0.8 : 1; x.drawImage(vw === 'overlay' ? g.tint : g.src, sx, sy, sw, sh, -dw / 2, -dh / 2, dw, dh); x.globalAlpha = 1; }
      x.globalCompositeOperation = 'destination-in';
      x.drawImage(g.rem, sx, sy, sw, sh, -dw / 2, -dh / 2, dw, dh);
      x.globalCompositeOperation = 'source-over';
      x.lineWidth = 1;
      x.setLineDash([5, 4]);
      x.strokeStyle = 'rgba(88,132,248,.9)';
      x.strokeRect(-dw / 2, -dh / 2, dw, dh);
      x.setLineDash([]);
      x.restore();
    }
    pixelGrid(x, v, l);
    var keep = BR.mode === 'keep', col = keep ? '#3DDC97' : '#FF5A6E', fill = keep ? 'rgba(27,127,84,.25)' : 'rgba(180,35,24,.25)';
    if (BR.tool === 'lasso' && BR.lasso && BR.lasso.length > 1) {
      x.beginPath();
      BR.lasso.forEach(function (pt, i) { var s = toScreen(pt.x, pt.y); if (i) x.lineTo(s.x, s.y); else x.moveTo(s.x, s.y); });
      x.closePath();
      x.fillStyle = fill; x.fill();
      x.lineWidth = 3; x.strokeStyle = 'rgba(0,0,0,.6)'; x.stroke();
      x.lineWidth = 1.5; x.strokeStyle = col; x.stroke();
    }
    if (BR.tool === 'pen' && BR.pen.pts.length) drawPen(x, col);
    if (BR.hover && BR.tool === 'brush' && !BR.space) {
      x.beginPath();
      x.arc(BR.hover.x, BR.hover.y, BR.size / 2, 0, Math.PI * 2);
      x.lineWidth = 2; x.strokeStyle = 'rgba(255,255,255,.95)'; x.stroke();
      x.lineWidth = 1; x.strokeStyle = keep ? 'rgba(27,127,84,.95)' : 'rgba(180,35,24,.95)'; x.stroke();
      if (BR.hardness < 100 && BR.size >= 12) {
        x.beginPath(); x.arc(BR.hover.x, BR.hover.y, BR.size / 2 * Math.max(0.05, BR.hardness / 100), 0, Math.PI * 2);
        x.setLineDash([3, 3]); x.lineWidth = 1; x.strokeStyle = 'rgba(255,255,255,.8)'; x.stroke(); x.setLineDash([]);
      }
    }
  }
  function drawPen(x, col) {
    var P = BR.pen, pts = P.pts, map = function (p) { return toScreen(p.x, p.y); };
    x.beginPath();
    tracePath(x, pts, map, false);
    if (BR.hover && !P.drag) {
      var last = pts[pts.length - 1], c1 = map(last.ho || last);
      x.bezierCurveTo(c1.x, c1.y, BR.hover.x, BR.hover.y, BR.hover.x, BR.hover.y);
    }
    x.lineWidth = 3; x.strokeStyle = 'rgba(0,0,0,.6)'; x.stroke();
    x.lineWidth = 1.5; x.strokeStyle = col; x.stroke();
    pts.forEach(function (p) {
      if (!p.ho) return;
      var a = map(p.hi), b = map(p.ho), s = map(p);
      x.beginPath(); x.moveTo(a.x, a.y); x.lineTo(s.x, s.y); x.lineTo(b.x, b.y); x.lineWidth = 1; x.strokeStyle = 'rgba(255,255,255,.9)'; x.stroke();
      [a, b].forEach(function (q) { x.beginPath(); x.arc(q.x, q.y, 3, 0, Math.PI * 2); x.fillStyle = '#17131F'; x.fill(); x.lineWidth = 1.5; x.strokeStyle = '#fff'; x.stroke(); });
    });
    var near = BR.hover && penNearFirst(BR.hover);
    pts.forEach(function (p, i) {
      var s = map(p), r = i === 0 ? (near ? 8 : 6) : 4;
      x.beginPath(); x.rect(s.x - r, s.y - r, r * 2, r * 2);
      x.fillStyle = i === 0 && near ? col : '#fff'; x.fill(); x.lineWidth = 1.5; x.strokeStyle = '#17131F'; x.stroke();
    });
  }
  /* A pen path through anchors { x, y, hi, ho } (handles in the same units); map turns a point into drawing units. */
  function tracePath(x, pts, map, closed) {
    var a = map(pts[0]);
    x.moveTo(a.x, a.y);
    var n = closed ? pts.length : pts.length - 1;
    for (var i = 1; i <= n; i++) {
      var p0 = pts[i - 1], p1 = pts[i % pts.length], b = map(p1);
      if (!p0.ho && !p1.hi) { x.lineTo(b.x, b.y); continue; }
      var c1 = map(p0.ho || p0), c2 = map(p1.hi || p1);
      x.bezierCurveTo(c1.x, c1.y, c2.x, c2.y, b.x, b.y);
    }
  }
  /* A photo-pixel grid once a mask pixel is 8+ screen pixels, for single-pixel fixes (unrotated photos). */
  function pixelGrid(x, v, l) {
    if (l.rotation) return;
    var cr = l.crop || { x: 0, y: 0, w: 1, h: 1 }, pw = BR.work.width, ph = BR.work.height, step = l.w * v.zoom / (cr.w * pw);
    if (step < 8) return;
    var x0 = v.panX + l.x * v.zoom, y0 = v.panY + l.y * v.zoom, W = BR.cv.width / BR.dpr, Hh = BR.cv.height / BR.dpr;
    var ox = x0 - cr.x * pw * step, oy = y0 - cr.y * ph * step;
    x.save(); x.beginPath(); x.rect(x0, y0, l.w * v.zoom, l.h * v.zoom); x.clip();
    x.lineWidth = 1; x.strokeStyle = 'rgba(255,255,255,.28)'; x.beginPath();
    for (var gx = ((ox % step) + step) % step; gx < W; gx += step) { x.moveTo(Math.round(gx) + 0.5, 0); x.lineTo(Math.round(gx) + 0.5, Hh); }
    for (var gy = ((oy % step) + step) % step; gy < Hh; gy += step) { x.moveTo(0, Math.round(gy) + 0.5); x.lineTo(W, Math.round(gy) + 0.5); }
    x.stroke(); x.restore();
  }
  function local(e) { var r = BR.ov.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
  /* Overlay pixels <-> working-mask pixels (through the layer's position, rotation, flips and crop). */
  function toMask(px, py) {
    var v = view(), l = BR.c.scene._find(BR.id);
    var wx = (px - v.panX) / v.zoom, wy = (py - v.panY) / v.zoom;
    var cx = l.x + l.w / 2, cy = l.y + l.h / 2, a = (l.rotation || 0) * Math.PI / 180;
    var dx = wx - cx, dy = wy - cy;
    var lx = dx * Math.cos(a) + dy * Math.sin(a), ly = -dx * Math.sin(a) + dy * Math.cos(a);
    var u = lx / l.w + 0.5, vv = ly / l.h + 0.5;
    if (l.flipX) u = 1 - u;
    if (l.flipY) vv = 1 - vv;
    var cr = l.crop || { x: 0, y: 0, w: 1, h: 1 }, W = BR.work.width, Hh = BR.work.height;
    return { x: (cr.x + u * cr.w) * W, y: (cr.y + vv * cr.h) * Hh, k: (cr.w * W) / l.w / v.zoom };
  }
  function toScreen(mx, my) {
    var v = view(), l = BR.c.scene._find(BR.id), cr = l.crop || { x: 0, y: 0, w: 1, h: 1 };
    var u = (mx / BR.work.width - cr.x) / cr.w, vv = (my / BR.work.height - cr.y) / cr.h;
    if (l.flipX) u = 1 - u;
    if (l.flipY) vv = 1 - vv;
    var lx = (u - 0.5) * l.w, ly = (vv - 0.5) * l.h, a = (l.rotation || 0) * Math.PI / 180;
    var wx = l.x + l.w / 2 + lx * Math.cos(a) - ly * Math.sin(a), wy = l.y + l.h / 2 + lx * Math.sin(a) + ly * Math.cos(a);
    return { x: v.panX + wx * v.zoom, y: v.panY + wy * v.zoom };
  }

  /* ---------- the shared undo stack: region snapshots of the working mask ---------- */
  function pushUndo(e) {
    BR.undo.push(e);
    BR.redo = [];
    var bytes = 0;
    BR.undo.forEach(function (u) { bytes += u.data.data.length; });
    while (BR.undo.length > 1 && (BR.undo.length > UNDO_MAX || bytes > UNDO_BYTES)) bytes -= BR.undo.shift().data.data.length;
  }
  function swapRegion(from, to) {
    var e = from.pop();
    if (!e) return;
    var now = BR.wctx.getImageData(e.r.x, e.r.y, e.r.w, e.r.h);
    BR.wctx.putImageData(e.data, e.r.x, e.r.y);
    to.push({ r: e.r, data: now, what: e.what });
    BR.dirty = true;
    liveUpdate();
    BR.c.renderToolbar();
    say((from === BR.undo ? 'Undid ' : 'Redid ') + (e.what || 'a change') + '.');
  }
  function brushUndo() { if (BR) swapRegion(BR.undo, BR.redo); }
  function brushRedo() { if (BR) swapRegion(BR.redo, BR.undo); }

  /* ---------- brush ---------- */
  function stamp(m, r) {
    var x = BR.wctx, hd = BR.hardness / 100;
    x.save();
    x.globalCompositeOperation = BR.mode === 'erase' ? 'destination-out' : 'source-over';
    if (hd >= 0.995) { x.fillStyle = '#fff'; }
    else {
      var gr = x.createRadialGradient(m.x, m.y, r * hd, m.x, m.y, r);
      gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = gr;
    }
    x.beginPath(); x.arc(m.x, m.y, r, 0, Math.PI * 2); x.fill();
    x.restore();
    var s = BR.stroke;
    if (s) { s.x0 = Math.min(s.x0, m.x - r); s.y0 = Math.min(s.y0, m.y - r); s.x1 = Math.max(s.x1, m.x + r); s.y1 = Math.max(s.y1, m.y + r); }
  }
  function strokeTo(p) {
    var m = toMask(p.x, p.y), r = Math.max(0.5, BR.size / 2 * m.k), s = BR.stroke;
    if (s.last) {
      var dx = m.x - s.last.x, dy = m.y - s.last.y, d = Math.hypot(dx, dy), step = Math.max(0.5, r * 0.3);
      for (var t = step; t < d; t += step) stamp({ x: s.last.x + dx * t / d, y: s.last.y + dy * t / d }, r);
    }
    stamp(m, r);
    s.last = m;
    BR.dirty = true;
    liveUpdate();
  }
  var liveRaf = 0;
  function liveUpdate() {
    if (liveRaf) return;
    liveRaf = requestAnimationFrame(function () {
      liveRaf = 0;
      if (!BR) return;
      var rec = BR.c.scene._assets[BR.key];
      if (rec) { rec._cutOf = null; rec._cutAlpha = null; }
      BR.c.scene._scheduleImage(BR.id);
      refreshGhost();
      drawOverlay();
    });
  }
  function startStroke(p) {
    var px = BR.prev.getContext('2d');
    px.globalCompositeOperation = 'copy';
    px.drawImage(BR.work, 0, 0);
    BR.stroke = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity, last: null };
    strokeTo(p);
  }
  function region(s) {
    var W = BR.work.width, Hh = BR.work.height;
    var x0 = Math.max(0, Math.floor(s.x0) - 2), y0 = Math.max(0, Math.floor(s.y0) - 2), x1 = Math.min(W, Math.ceil(s.x1) + 2), y1 = Math.min(Hh, Math.ceil(s.y1) + 2);
    return x1 > x0 && y1 > y0 ? { x: x0, y: y0, w: x1 - x0, h: y1 - y0 } : null;
  }
  function endStroke(revert) {
    var s = BR.stroke;
    BR.stroke = null;
    if (!s) return;
    var r = region(s);
    if (!r) return;
    var before = BR.prev.getContext('2d').getImageData(r.x, r.y, r.w, r.h);
    if (revert) { BR.wctx.putImageData(before, r.x, r.y); liveUpdate(); return; }
    pushUndo({ r: r, data: before, what: (BR.mode === 'keep' ? 'keep' : 'erase') + ' stroke' });
    BR.c.renderToolbar();
  }

  /* ---------- fills (pen, lasso, magic): a coverage canvas, optionally feathered, keeps or erases as one undo step ---------- */
  function boxLine(s, d, o, st, n, r) {
    var sum = 0, k, inv = 1 / (2 * r + 1);
    for (k = -r; k <= r; k++) sum += s[o + Math.min(n - 1, Math.max(0, k)) * st];
    for (k = 0; k < n; k++) {
      d[o + k * st] = sum * inv;
      sum += s[o + Math.min(n - 1, k + r + 1) * st] - s[o + Math.max(0, k - r) * st];
    }
  }
  /* Three box passes ≈ a Gaussian of about the feather radius; alpha only (the coverage is white). */
  function featherCanvas(cv, f) {
    var w = cv.width, h = cv.height, x = cv.getContext('2d'), img = x.getImageData(0, 0, w, h), d = img.data, n = w * h, i, y;
    var a = new Float32Array(n), t = new Float32Array(n), r = Math.max(1, Math.round(f / 2));
    for (i = 0; i < n; i++) a[i] = d[i * 4 + 3];
    for (var pass = 0; pass < 3; pass++) {
      for (y = 0; y < h; y++) boxLine(a, t, y * w, 1, w, r);
      for (i = 0; i < w; i++) boxLine(t, a, i, w, h, r);
    }
    for (i = 0; i < n; i++) { d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = 255; d[i * 4 + 3] = a[i]; }
    x.putImageData(img, 0, 0);
  }
  function applyCoverage(cv, x0, y0, what) {
    var r = { x: x0, y: y0, w: cv.width, h: cv.height };
    var before = BR.wctx.getImageData(r.x, r.y, r.w, r.h);
    var x = BR.wctx;
    x.save();
    x.globalCompositeOperation = BR.mode === 'erase' ? 'destination-out' : 'source-over';
    x.drawImage(cv, x0, y0);
    x.restore();
    pushUndo({ r: r, data: before, what: what });
    BR.dirty = true;
    liveUpdate();
    BR.c.renderToolbar();
    say((BR.mode === 'keep' ? 'Kept' : 'Erased') + ' the ' + what + '. Undo takes it back.');
    return true;
  }
  /* Fill a closed shape traced in mask pixels; bb is its bounding box. */
  function fillShape(trace, bb, what) {
    var W = BR.work.width, Hh = BR.work.height, f = BR.feather, pad = f ? Math.ceil(f * 1.5) + 2 : 1;
    var x0 = Math.max(0, Math.floor(bb.x0) - pad), y0 = Math.max(0, Math.floor(bb.y0) - pad), x1 = Math.min(W, Math.ceil(bb.x1) + pad), y1 = Math.min(Hh, Math.ceil(bb.y1) + pad);
    if (x1 <= x0 || y1 <= y0) return false;
    var cv = document.createElement('canvas');
    cv.width = x1 - x0; cv.height = y1 - y0;
    var x = cv.getContext('2d', { willReadFrequently: true });
    x.translate(-x0, -y0);
    x.beginPath(); trace(x); x.closePath();
    x.fillStyle = '#fff'; x.fill();
    if (f) featherCanvas(cv, f);
    return applyCoverage(cv, x0, y0, what);
  }
  function bboxOf(pts) {
    var b = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
    pts.forEach(function (p) { [p, p.hi, p.ho].forEach(function (q) { if (!q) return; b.x0 = Math.min(b.x0, q.x); b.y0 = Math.min(b.y0, q.y); b.x1 = Math.max(b.x1, q.x); b.y1 = Math.max(b.y1, q.y); }); });
    return b;
  }
  /* Pen: click adds a corner, click-and-drag pulls symmetric bezier handles, the first point or Enter closes and fills. */
  function penCanClose() { var p = BR.pen.pts; return p.length >= 3 || (p.length === 2 && (p[0].ho || p[1].ho)); }
  function penNearFirst(s) { var p = BR.pen.pts; if (!p.length || !penCanClose()) return false; var f = toScreen(p[0].x, p[0].y); return Math.hypot(s.x - f.x, s.y - f.y) <= (BR.c.isPhone() ? 20 : 12); }
  function penDown(p) {
    var P = BR.pen;
    if (penNearFirst(p)) { penClose(); return; }
    var m = toMask(p.x, p.y);
    P.pts.push({ x: m.x, y: m.y, hi: null, ho: null });
    P.drag = { i: P.pts.length - 1, from: p };
    say(P.pts.length + (P.pts.length === 1 ? ' point.' : ' points.'));
    BR.c.renderToolbar();
  }
  function penDrag(p) {
    var P = BR.pen, d = P.drag, pt = d && P.pts[d.i];
    if (!pt || Math.hypot(p.x - d.from.x, p.y - d.from.y) < 3) return;
    var m = toMask(p.x, p.y);
    pt.ho = { x: m.x, y: m.y };
    pt.hi = { x: 2 * pt.x - m.x, y: 2 * pt.y - m.y };
  }
  function penClose() {
    var pts = BR.pen.pts;
    if (!penCanClose()) { say('Add at least three points, or two with a curve.'); return false; }
    BR.pen = { pts: [], drag: null };
    var ok = fillShape(function (x) { tracePath(x, pts, function (q) { return q; }, true); }, bboxOf(pts), 'pen shape');
    BR.c.renderToolbar();
    drawOverlay();
    return ok;
  }
  function penPop() { var P = BR.pen; if (P.pts.length) { P.pts.pop(); P.drag = null; say(P.pts.length + ' points.'); BR.c.renderToolbar(); drawOverlay(); } }
  function lassoEnd() {
    var pts = BR.lasso;
    BR.lasso = null;
    if (!pts || pts.length < 3) { drawOverlay(); return false; }
    var b = bboxOf(pts);
    if (b.x1 - b.x0 < 1 && b.y1 - b.y0 < 1) { drawOverlay(); return false; }
    return fillShape(function (x) { pts.forEach(function (q, i) { if (i) x.lineTo(q.x, q.y); else x.moveTo(q.x, q.y); }); }, b, 'lasso area');
  }
  /* Magic: the joined area of similar colour (the colour-removal flood of le-cutout-kit.js), at up to 2048 px. */
  function photoPixels() {
    if (BR.rgb) return BR.rgb;
    var src = BR.c.mem[BR.src] && BR.c.mem[BR.src].canvas;
    if (!src) return null;
    var s = Math.min(1, 2048 / Math.max(BR.work.width, BR.work.height)), w = Math.max(1, Math.round(BR.work.width * s)), h = Math.max(1, Math.round(BR.work.height * s));
    var cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    var x = cv.getContext('2d', { willReadFrequently: true });
    x.drawImage(src, 0, 0, w, h);
    BR.rgb = { d: x.getImageData(0, 0, w, h).data, w: w, h: h, k: w / BR.work.width };
    return BR.rgb;
  }
  function magicAt(m) {
    var R = photoPixels();
    if (!R) return false;
    var w = R.w, h = R.h, sx = Math.floor(m.x * R.k), sy = Math.floor(m.y * R.k);
    if (sx < 0 || sy < 0 || sx >= w || sy >= h) return false;
    var d = R.d, j0 = (sy * w + sx) * 4, c0 = d[j0], c1 = d[j0 + 1], c2 = d[j0 + 2];
    var lim = BR.tolerance / 100 * 441.7, lim2 = Math.max(lim * 1.3, lim + 1);
    var n = w * h, seen = new Uint8Array(n), stack = new Int32Array(n), sp = 0, rem = new Uint8ClampedArray(n);
    var bx0 = sx, by0 = sy, bx1 = sx, by1 = sy;
    seen[sy * w + sx] = 1; stack[sp++] = sy * w + sx;
    while (sp) {
      var j = stack[--sp], q = j * 4, dr = d[q] - c0, dg = d[q + 1] - c1, db = d[q + 2] - c2, dist = Math.sqrt(dr * dr + dg * dg + db * db);
      var v = dist <= lim ? 1 : dist >= lim2 ? 0 : (lim2 - dist) / (lim2 - lim);
      if (v <= 0) continue;
      rem[j] = Math.round(v * 255);
      var x = j % w, y = (j - x) / w;
      if (x < bx0) bx0 = x; if (x > bx1) bx1 = x; if (y < by0) by0 = y; if (y > by1) by1 = y;
      if (x > 0 && !seen[j - 1]) { seen[j - 1] = 1; stack[sp++] = j - 1; }
      if (x < w - 1 && !seen[j + 1]) { seen[j + 1] = 1; stack[sp++] = j + 1; }
      if (y > 0 && !seen[j - w]) { seen[j - w] = 1; stack[sp++] = j - w; }
      if (y < h - 1 && !seen[j + w]) { seen[j + w] = 1; stack[sp++] = j + w; }
    }
    var bw = bx1 - bx0 + 1, bh = by1 - by0 + 1, sel = document.createElement('canvas');
    sel.width = bw; sel.height = bh;
    var sx2 = sel.getContext('2d'), img = sx2.createImageData(bw, bh), o = img.data;
    for (var yy = 0; yy < bh; yy++) for (var xx = 0; xx < bw; xx++) {
      var a = rem[(by0 + yy) * w + bx0 + xx], p = (yy * bw + xx) * 4;
      o[p] = o[p + 1] = o[p + 2] = 255; o[p + 3] = a;
    }
    sx2.putImageData(img, 0, 0);
    /* Back to mask pixels, with room for the feather. */
    var W = BR.work.width, Hh = BR.work.height, f = BR.feather, pad = f ? Math.ceil(f * 1.5) + 2 : 0;
    var mx0 = bx0 / R.k, my0 = by0 / R.k, mw = bw / R.k, mh = bh / R.k;
    var X0 = Math.max(0, Math.floor(mx0) - pad), Y0 = Math.max(0, Math.floor(my0) - pad), X1 = Math.min(W, Math.ceil(mx0 + mw) + pad), Y1 = Math.min(Hh, Math.ceil(my0 + mh) + pad);
    if (X1 <= X0 || Y1 <= Y0) return false;
    var cv = document.createElement('canvas');
    cv.width = X1 - X0; cv.height = Y1 - Y0;
    var cx = cv.getContext('2d', { willReadFrequently: true });
    cx.imageSmoothingEnabled = true;
    cx.drawImage(sel, mx0 - X0, my0 - Y0, mw, mh);
    if (f) featherCanvas(cv, f);
    return applyCoverage(cv, X0, Y0, 'colour area');
  }

  /* ---------- pointers ---------- */
  function pinchState() {
    var ids = Object.keys(BR.pointers);
    if (ids.length < 2) return null;
    var a = BR.pointers[ids[0]], b = BR.pointers[ids[1]];
    return { mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, d: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)) };
  }
  function onDown(e) {
    if (!BR) return;
    e.preventDefault();
    if (e.pointerType !== 'touch') try { BR.ov.focus({ preventScroll: true }); } catch (err) { /* ignore */ }   /* keys act on the canvas, not the last clicked button */
    try { BR.ov.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    var p = local(e);
    BR.pointers[e.pointerId] = p;
    if (Object.keys(BR.pointers).length >= 2) {
      /* A second finger: zoom, and take back what the first finger just started. */
      if (BR.stroke) endStroke(true);
      BR.lasso = null; BR.tap = null;
      if (BR.pen.drag && BR.pen.drag.fresh) penPop();
      BR.pen.drag = null;
      var ps = pinchState(), v = view();
      BR.pinch = { d0: ps.d, z0: v.zoom, doc: { x: (ps.mid.x - v.panX) / v.zoom, y: (ps.mid.y - v.panY) / v.zoom } };
      return;
    }
    if (e.button === 1 || e.button === 2 || BR.space) { BR.pan = { x: p.x, y: p.y, v: view() }; BR.ov.classList.add('is-panning'); return; }
    if (BR.tool === 'brush') startStroke(p);
    else if (BR.tool === 'lasso') { var m = toMask(p.x, p.y); BR.lasso = [{ x: m.x, y: m.y }]; BR.lassoLast = p; }
    else if (BR.tool === 'pen') { var n0 = BR.pen.pts.length; penDown(p); if (BR.pen.drag && BR.pen.pts.length > n0) BR.pen.drag.fresh = e.pointerType === 'touch'; }
    else if (BR.tool === 'magic') BR.tap = { p: p };
    drawOverlay();
  }
  function onMove(e) {
    if (!BR) return;
    var p = local(e);
    if (e.pointerType === 'mouse' || e.pointerType === 'pen') { BR.hover = p; }
    if (BR.pointers[e.pointerId]) BR.pointers[e.pointerId] = p;
    if (BR.pinch) {
      var ps = pinchState();
      if (!ps) return;
      var z = Math.max(0.05, Math.min(64, BR.pinch.z0 * ps.d / BR.pinch.d0));
      BR.c.scene.setView(z, ps.mid.x - BR.pinch.doc.x * z, ps.mid.y - BR.pinch.doc.y * z);
      drawOverlay();
      return;
    }
    if (BR.pan) {
      BR.c.scene.setView(BR.pan.v.zoom, BR.pan.v.panX + p.x - BR.pan.x, BR.pan.v.panY + p.y - BR.pan.y);
      drawOverlay();
      return;
    }
    if (BR.stroke) {
      var ev = e.getCoalescedEvents ? e.getCoalescedEvents() : [];
      if (ev.length > 1) ev.forEach(function (ce) { strokeTo(local(ce)); });
      else strokeTo(p);
      return;
    }
    if (BR.lasso) {
      if (Math.hypot(p.x - BR.lassoLast.x, p.y - BR.lassoLast.y) >= 2) { var m = toMask(p.x, p.y); BR.lasso.push({ x: m.x, y: m.y }); BR.lassoLast = p; }
    } else if (BR.pen.drag) penDrag(p);
    else if (BR.tap && Math.hypot(p.x - BR.tap.p.x, p.y - BR.tap.p.y) > 8) BR.tap = null;
    drawOverlay();
  }
  function onUp(e, cancelled) {
    if (!BR) return;
    delete BR.pointers[e.pointerId];
    if (BR.pinch) { if (Object.keys(BR.pointers).length < 2) BR.pinch = null; return; }
    if (BR.pan) { BR.pan = null; BR.ov.classList.remove('is-panning'); return; }
    if (BR.stroke) { endStroke(!!cancelled); return; }
    if (BR.lasso) { if (cancelled) { BR.lasso = null; drawOverlay(); } else lassoEnd(); return; }
    if (BR.pen.drag) { BR.pen.drag = null; drawOverlay(); return; }
    if (BR.tap) { var t = BR.tap; BR.tap = null; if (!cancelled) magicAt(toMask(t.p.x, t.p.y)); }
  }
  function onWheel(e) {
    if (!BR) return;
    e.preventDefault();
    var v = view(), p = local(e);
    if (e.ctrlKey || e.metaKey || !e.shiftKey) {
      var z = Math.max(0.05, Math.min(64, v.zoom * Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015))));
      var dx = (p.x - v.panX) / v.zoom, dy = (p.y - v.panY) / v.zoom;
      BR.c.scene.setView(z, p.x - dx * z, p.y - dy * z);
    } else BR.c.scene.setView(v.zoom, v.panX - e.deltaX, v.panY - e.deltaY);
    drawOverlay();
  }

  /* ---------- zoom ---------- */
  function zoomAround(z, at) {
    var v = view(), r = BR.ov.getBoundingClientRect();
    at = at || BR.hover || { x: r.width / 2, y: r.height / 2 };
    z = Math.max(0.05, Math.min(64, z));
    var dx = (at.x - v.panX) / v.zoom, dy = (at.y - v.panY) / v.zoom;
    BR.c.scene.setView(z, at.x - dx * z, at.y - dy * z);
    drawOverlay();
    BR.c.renderToolbar();
  }
  /* Fit the photo (not the page) in the canvas, with a margin. */
  function zoomFit() {
    var l = BR.c.scene._find(BR.id), r = BR.ov.getBoundingClientRect();
    if (!l || !r.width) return;
    var a = (l.rotation || 0) * Math.PI / 180, bw = Math.abs(l.w * Math.cos(a)) + Math.abs(l.h * Math.sin(a)), bh = Math.abs(l.w * Math.sin(a)) + Math.abs(l.h * Math.cos(a));
    var m = BR.c.isPhone() ? 16 : 48, z = Math.max(0.05, Math.min(64, Math.min((r.width - m * 2) / bw, (r.height - m * 2) / bh)));
    BR.c.scene.setView(z, r.width / 2 - (l.x + l.w / 2) * z, r.height / 2 - (l.y + l.h / 2) * z);
    drawOverlay();
    BR.c.renderToolbar();
  }
  /* Zoom so one photo pixel is k screen pixels (1:1 at k = 1), centred on the pointer or the middle. */
  function zoomPixels(k) {
    var l = BR.c.scene._find(BR.id);
    if (!l) return;
    var cr = l.crop || { x: 0, y: 0, w: 1, h: 1 }, src = BR.c.mem[BR.src] && BR.c.mem[BR.src].canvas, pw = src ? src.width : BR.work.width;
    zoomAround(k * pw * cr.w / l.w / (window.devicePixelRatio || 1));
  }
  function zoomCmd(arg) {
    if (!BR) return;
    var z = view().zoom;
    if (arg === 'in') zoomAround(z * 1.25, BR.hover ? null : undefined);
    else if (arg === 'out') zoomAround(z / 1.25);
    else if (arg === 'fit') zoomFit();
    else {
      var k = Number(arg) || 1;
      zoomPixels(k);
      if (k > 1 && BR.size > 8) setBrush({ size: Math.max(1, Math.round(k * 2)) });
    }
  }

  /* ---------- settings ---------- */
  function setTool(t) {
    if (!BR || !RT.some(function (x) { return x[0] === t; }) || BR.tool === t) return;
    BR.pen = { pts: [], drag: null }; BR.lasso = null; BR.tap = null;
    if (BR.stroke) endStroke(false);
    BR.tool = t;
    var md = modes(BR.c);
    if (md && md.update) md.update('cutout-refine', { hint: hintOf(t, BR.c.isPhone()) });
    paintTip();
    say(toolName(t) + '. ' + hintOf(t, BR.c.isPhone()));
    BR.c.renderToolbar();
    drawOverlay();
  }
  function setView(vw) {
    if (!BR || !RV.some(function (x) { return x[0] === vw; })) return;
    BR.view = vw;
    BR.c.renderToolbar();
    drawOverlay();
  }
  function setHold(on) {
    if (!BR || BR.hold === !!on) return;
    BR.hold = !!on;
    if (BR.ov) BR.ov.classList.toggle('is-holding', BR.hold);
    var b = BR.c.E.tool.querySelector('[data-cmd="cutHold"]');
    if (b) b.setAttribute('aria-pressed', String(BR.hold));
    drawOverlay();
  }
  function setBrush(o) {
    if (!BR || !o) return;
    if (o.tool) setTool(o.tool);
    if (normMode(o.mode)) BR.mode = normMode(o.mode);
    if (o.size) { BR.size = Math.max(1, Math.min(240, o.size)); lsSet('le-cutout-brush', BR.size); }
    if (o.hard != null) BR.hardness = o.hard ? 100 : 50;
    if (o.hardness != null) BR.hardness = clampN(o.hardness, 0, 100, BR.hardness);
    if (o.feather != null) BR.feather = clampN(o.feather, 0, 40, BR.feather);
    if (o.tolerance != null) BR.tolerance = clampN(o.tolerance, 0, 100, BR.tolerance);
    if (o.view) setView(o.view);
    rSave();
    BR.c.renderToolbar();
    drawOverlay();
  }
  /* Programmatic input (tests and agents): points in document units. */
  function docToScreen(pt) { var v = view(); return { x: v.panX + pt[0] * v.zoom, y: v.panY + pt[1] * v.zoom }; }
  function docToMask(pt) { var s = docToScreen(pt); return toMask(s.x, s.y); }
  function strokeDoc(points, o) {
    if (!BR || !points || !points.length) return;
    if (o) setBrush(Object.assign({}, o, { tool: null }));
    var scr = points.map(docToScreen);
    startStroke(scr[0]);
    scr.slice(1).forEach(strokeTo);
    endStroke(false);
  }
  /* Pen points: [x, y] or { at: [x, y], in: [x, y], out: [x, y] } (handles absolute, document units). Closed and filled. */
  function penDoc(points, o) {
    if (!BR || !points) return false;
    if (o) setBrush(Object.assign({}, o, { tool: null }));
    var pts = points.map(function (p) {
      var at = Array.isArray(p) ? p : p.at, m = docToMask(at), q = { x: m.x, y: m.y, hi: null, ho: null };
      if (!Array.isArray(p) && p.out) { var ho = docToMask(p.out); q.ho = { x: ho.x, y: ho.y }; var hi = docToMask(p.in || [2 * at[0] - p.out[0], 2 * at[1] - p.out[1]]); q.hi = { x: hi.x, y: hi.y }; }
      return q;
    });
    BR.pen = { pts: pts, drag: null };
    return penClose();
  }
  function lassoDoc(points, o) {
    if (!BR || !points) return false;
    if (o) setBrush(Object.assign({}, o, { tool: null }));
    BR.lasso = points.map(function (p) { var m = docToMask(p); return { x: m.x, y: m.y }; });
    return lassoEnd();
  }
  function magicDoc(x, y, o) {
    if (!BR) return false;
    if (o) setBrush(Object.assign({}, o, { tool: null }));
    return magicAt(docToMask([x, y]));
  }
  /* The working mask's alpha (0…1) at document points. */
  function maskAtDoc(points) {
    if (!BR) return null;
    return points.map(function (p) {
      var m = docToMask(p), x = Math.floor(m.x), y = Math.floor(m.y);
      if (x < 0 || y < 0 || x >= BR.work.width || y >= BR.work.height) return null;
      return BR.wctx.getImageData(x, y, 1, 1).data[3] / 255;
    });
  }
  function unbrushRoot() { var r = document.getElementById('sx'); if (r) r.classList.remove('is-cutbrush'); }
  function teardown(c, b) {
    if (liveRaf) { cancelAnimationFrame(liveRaf); liveRaf = 0; }
    if (b.ov) b.ov.remove();
    unbrushRoot();
    var md = modes(c);
    if (md) md.ended('cutout-refine');
  }
  function endRefine(c, keep, o) {
    c = c || studio;
    o = o || {};
    var b = BR;
    if (!b) return Promise.resolve(null);
    if (keep && b.pen.pts.length && penCanClose()) penClose();   /* a closed-able pen path is part of the work */
    BR = null;
    teardown(c, b);
    var l = c.scene._find(b.id);
    if (l) {
      c.scene._patch(b.id, { cutout: b.orig ? JSON.parse(JSON.stringify(b.orig)) : null });
      c.scene._mark();
    }
    function cleanup() {
      delete c.scene._assets[b.key];
      c.renderToolbar();
      if (o.stay || (c.isPhone() && c.S.panel && c.S.panel !== 'cutout')) return;   /* (another panel was opened meanwhile: it stays) */
      if (!c.isPhone() || b.panelWas === 'cutout') { if (c.scene._find(b.id)) { c.scene.select([b.id]); c.openPanel('cutout'); } }
      else if (c.S.panel === 'cutout') c.renderPanel(true);
    }
    if (!keep || !b.dirty || !l) { cleanup(); return Promise.resolve(null); }
    var p = ST.storing = storeMask(c, b.work).then(function (assetId) {
      if (ST.storing === p) ST.storing = null;
      if (c.scene._find(b.id)) {
        c.patch(b.id, { cutout: cutoutSpec(b.orig || { model: 'manual', refine: 'none' }, { asset: assetId, enabled: true }) });
      }
      cleanup();
      return assetId;
    }, function (err) {
      if (ST.storing === p) ST.storing = null;
      throw err;
    });
    return p;
  }
  /* A panel or toolbar button: a second click leaves (Done keeps). */
  function toggleRefine(c, id, opts) {
    var md = modes(c);
    if (BR) { if (md && md.active() === 'cutout-refine') md.leave('cutout-refine', 'done'); else endRefine(c, true); return false; }
    return beginRefine(c, id, opts);
  }

  CMDS.cutBrush = function (c, arg) { if (BR) setBrush({ mode: arg === 'erase' ? 'erase' : 'keep' }); };
  CMDS.cutSoft = function (c) { if (BR) setBrush({ hardness: BR.hardness >= 100 ? 50 : 100 }); };
  /* Phones: one button steps through the edge presets (the slider is on wider screens). */
  CMDS.cutHard = function (c) { if (BR) setBrush({ hardness: BR.hardness < 30 ? 50 : BR.hardness < 75 ? 100 : 0 }); };
  CMDS.cutFeather = function (c) { if (BR) setBrush({ feather: BR.feather < 1 ? 2 : BR.feather < 4 ? 6 : BR.feather < 10 ? 12 : 0 }); };
  CMDS.cutTool = function (c, arg, el, e) { c.closePop && c.closePop(); setTool(arg); focusCanvas(e); };
  CMDS.cutView = function (c, arg, el, e) { c.closePop && c.closePop(); setView(arg); focusCanvas(e); };
  CMDS.cutToolMenu = function (c, arg, el) {
    if (!BR) return;
    c.openPop(el, '<div class="sx-menu" role="none">' + RT.map(function (t) {
      return '<button type="button" role="menuitemradio" data-cmd="cutTool:' + t[0] + '" aria-checked="' + (BR.tool === t[0]) + '">' + c.ic(t[2]) + c.esc(t[1]) + '<kbd>' + t[3] + '</kbd></button>';
    }).join('') + '</div>', { cls: 'sx-pop-menu' });
  };
  CMDS.cutViewMenu = function (c, arg, el) {
    if (!BR) return;
    c.openPop(el, '<div class="sx-menu" role="none">' + RV.map(function (t) {
      return '<button type="button" role="menuitemradio" data-cmd="cutView:' + t[0] + '" aria-checked="' + (BR.view === t[0]) + '">' + c.ic(t[2]) + c.esc(t[1]) + '</button>';
    }).join('') + '</div>', { cls: 'sx-pop-menu' });
  };
  /* Hold to compare: pointer hold is bound in init; a keyboard press (no pointer) toggles. */
  CMDS.cutHold = function (c, arg, el, e) { if (BR && (!e || !e.detail)) setHold(!BR.hold); };
  CMDS.cutUndo = function () { brushUndo(); };
  CMDS.cutRedo = function () { brushRedo(); };
  CMDS.cutZoom = function (c, arg) { zoomCmd(arg); };
  CMDS.cutPenClose = function () { if (BR) penClose(); };
  CMDS.cutPenClear = function () { if (BR) { BR.pen = { pts: [], drag: null }; c0(); } };
  function c0() { if (BR) { BR.c.renderToolbar(); drawOverlay(); } }
  CMDS.cutCancel = function (c) { var md = modes(c); if (md && md.active() === 'cutout-refine') md.leave('cutout-refine', 'cancel'); else endRefine(c, false); };
  CMDS.cutDone = function (c) { var md = modes(c); if (md && md.active() === 'cutout-refine') md.leave('cutout-refine', 'done'); else endRefine(c, true); };
  CMDS.cutRefine = function (c) { var l = c.one(); if (BR || (l && l.type === 'image')) toggleRefine(c, l && l.id); };

  /* The contextual toolbar while refining, in groups: Tool | Keep / Erase | size, hardness (brush) or feather, tolerance |
     view, compare | zoom | undo, redo. Done and Cancel live on the mode bar only. Narrow screens drop the zoom and view
     buttons into More first, then the labels; phones get a tool menu and one slider. */
  hook('toolbar', function (c) {
    if (!BR) return null;
    var ph = c.isPhone(), t = BR.tool, SEP = '<span class="sx-tb-sep" aria-hidden="true"></span>';
    function tb(cmd, icon, label, o) {
      o = o || {};
      return '<button type="button" class="sx-tb' + (o.text ? ' has-text' : '') + (o.cls ? ' ' + o.cls : '') + '" data-cmd="' + cmd + '" data-pri="' + (o.pri == null ? 2 : o.pri) + '" aria-label="' + c.esc(label) + '" title="' + c.esc(o.title || label) + '"' +
        (o.pressed != null ? ' aria-pressed="' + !!o.pressed + '"' : '') + (o.popup ? ' aria-haspopup="menu"' : '') + (o.disabled ? ' disabled' : '') + '>' + c.ic(icon) + (o.text ? '<span>' + c.esc(typeof o.text === 'string' ? o.text : label) + '</span>' : '') + '</button>';
    }
    function range(id, key, label, min, max, step, val, title) {
      return '<label class="sxc-size sxc-range" data-pri="1" title="' + c.esc(title || label) + '"><span>' + c.esc(label) + '</span><input type="range" id="' + id + '" data-cut="' + key + '" min="' + min + '" max="' + max + '" step="' + step + '" value="' + val + '" aria-label="' + c.esc(title || label) + '"></label>';
    }
    var h = '';
    var cur = RT.filter(function (x) { return x[0] === t; })[0];
    if (ph) h += tb('cutToolMenu', cur[2], 'Tool: ' + cur[1], { text: cur[1], pri: 1, popup: true, cls: 'sxc-toolmenu' });
    else h += RT.map(function (x) { return tb('cutTool:' + x[0], x[2], x[1], { text: true, pri: 1, pressed: t === x[0], title: x[1] + ' (' + x[3] + ')', cls: 'sxc-tool' }); }).join('');
    h += SEP + tb('cutBrush:keep', 'restore', 'Keep', { text: true, pri: 1, pressed: BR.mode === 'keep', title: 'Keep: add to the cut-out (K)', cls: 'sxc-keep' }) +
      tb('cutBrush:erase', 'erase', 'Erase', { text: true, pri: 1, pressed: BR.mode === 'erase', title: 'Erase: remove from the cut-out (E)', cls: 'sxc-erase' }) + SEP;
    if (t === 'brush') {
      h += range('sxc-size', 'size', 'Size', 1, 200, 1, Math.round(BR.size), 'Brush size ([ and ])');
      if (ph) h += tb('cutHard', 'soft', 'Edge: ' + (BR.hardness >= 100 ? 'hard' : BR.hardness < 30 ? 'very soft' : 'soft'), { text: 'Edge', pri: 3 });
      else h += range('sxc-hard', 'hardness', 'Hardness', 0, 100, 1, Math.round(BR.hardness), 'Hardness: 100 is a crisp edge ({ and })');
    } else {
      if (t === 'magic') h += range('sxc-tol', 'tolerance', 'Tolerance', 0, 100, 1, Math.round(BR.tolerance), 'Tolerance: how different a colour can be and still join');
      if (ph && t === 'magic') h += tb('cutFeather', 'soft', 'Feather: ' + BR.feather + ' px', { text: 'Feather', pri: 3 });
      else h += range('sxc-feather', 'feather', 'Feather', 0, 40, 0.5, BR.feather, 'Feather the edge of fills (photo pixels)');
      if (t === 'pen') h += tb('cutPenClose', 'check', 'Fill the path', { text: ph ? 'Fill' : 'Fill path', pri: 2, disabled: !penCanClose(), title: 'Close the path and fill it (Enter)' }) +
        tb('cutPenClear', 'x', 'Clear the path', { pri: 3, disabled: !BR.pen.pts.length, title: 'Clear the path (Backspace removes the last point)' });
    }
    h += SEP;
    if (ph) h += tb('cutViewMenu', RV.filter(function (x) { return x[0] === BR.view; })[0][2], 'View: ' + RV.filter(function (x) { return x[0] === BR.view; })[0][1], { text: 'View', pri: 2, popup: true });
    else h += RV.map(function (x) { return tb('cutView:' + x[0], x[2], x[1] + ' view', { pri: 2, pressed: BR.view === x[0], title: x[1] + ': ' + x[3] + ' (V)', cls: 'sxc-view' }); }).join('');
    h += tb('cutHold', 'compare', 'Hold to compare with the original', { pri: 2, pressed: BR.hold, title: 'Hold to compare with the original (\\)', cls: 'sxc-hold' }) + SEP +
      tb('cutZoom:out', 'cxZoomOut', 'Zoom out', { pri: 3, title: 'Zoom out (-)' }) + tb('cutZoom:in', 'cxZoomIn', 'Zoom in', { pri: 3, title: 'Zoom in (+)' }) +
      tb('cutZoom:fit', 'cxFit', 'Fit the photo', { pri: 3, title: 'Fit the photo (0)' }) + tb('cutZoom:1', 'cxOne', 'Zoom to 100 % (one photo pixel per screen pixel)', { pri: 3, title: '1:1, one photo pixel per screen pixel (1)' }) + SEP +
      tb('cutUndo', 'undo', 'Undo', { pri: 1, disabled: !BR.undo.length, title: 'Undo (Ctrl+Z)' }) + tb('cutRedo', 'redo', 'Redo', { pri: ph ? 2 : 1, disabled: !BR.redo.length, title: 'Redo (Ctrl+Shift+Z)' });
    return h;
  });
  /* Keys while refining. This runs in the capture phase on window, ahead of the design engine's own key handler, which would
     otherwise deselect the photo on Esc (ending the mode with Done), delete it on Backspace, undo the design on Ctrl+Z and
     nudge it with the arrows. A key handled here goes no further. */
  /* A focused button keeps Space and Enter. A pointer click on the toolbar hands focus back to the canvas (see init), so
     only a button reached with the keyboard is focused here: Space still pans and Enter still closes the path after a click. */
  function focusedBtn(t) { return !!(t && t.closest && t.closest('button, a, [role="menuitem"], [role="menuitemradio"]')); }
  function focusCanvas(e) { if (BR && BR.ov && (!e || e.detail > 0)) setTimeout(function () { if (BR && BR.ov && !(BR.c.E.pop && !BR.c.E.pop.hidden)) try { BR.ov.focus({ preventScroll: true }); } catch (x) { /* ignore */ } }, 0); }
  function refineKey(c, e) {
    var t = e.target;
    if (t && /INPUT|TEXTAREA|SELECT/.test(t.tagName) && !t.getAttribute('data-cut')) return false;
    if (t && t.isContentEditable) return false;
    var k = e.key, mod = e.ctrlKey || e.metaKey, lk = k.length === 1 ? k.toLowerCase() : k, onBtn = focusedBtn(t);
    var md = modes(c);
    if (k === 'Escape') {
      e.preventDefault();
      if (c.E.pop && !c.E.pop.hidden) { c.closePop(); return true; }
      if (md && md.active() === 'cutout-refine') md.leave('cutout-refine', 'cancel'); else endRefine(c, false);
      return true;
    }
    if (mod) {
      e.preventDefault();
      if (lk === 'z') { if (e.shiftKey) brushRedo(); else brushUndo(); }
      else if (lk === 'y') brushRedo();
      else if (k === '0') zoomFit();
      else if (k === '=' || k === '+') zoomCmd('in');
      else if (k === '-') zoomCmd('out');
      return true;   /* nothing else (duplicate, delete…) acts on the design while refining */
    }
    if ((k === ' ' || k === 'Enter') && onBtn) return false;   /* a focused button keeps Space and Enter */
    if (k === ' ') { e.preventDefault(); if (!BR.space) { BR.space = true; paintTip(); drawOverlay(); } return true; }
    if (k === '\\') { e.preventDefault(); if (!e.repeat) setHold(true); return true; }
    if (k === 'Enter') {
      e.preventDefault();
      if (BR.tool === 'pen' && BR.pen.pts.length) penClose();
      else if (md && md.active() === 'cutout-refine') md.leave('cutout-refine', 'done'); else endRefine(c, true);   /* Done */
      return true;
    }
    if (k === 'Backspace' || k === 'Delete') { e.preventDefault(); if (BR.tool === 'pen') penPop(); return true; }
    if (/^Arrow/.test(k)) { e.preventDefault(); return true; }
    if (k === '[') { setBrush({ size: BR.size / 1.25 }); return true; }
    if (k === ']') { setBrush({ size: BR.size * 1.25 }); return true; }
    if (k === '{') { setBrush({ hardness: BR.hardness - 10 }); return true; }
    if (k === '}') { setBrush({ hardness: BR.hardness + 10 }); return true; }
    if (lk === 'b') { setTool('brush'); return true; }
    if (lk === 'p') { setTool('pen'); return true; }
    if (lk === 'l') { setTool('lasso'); return true; }
    if (lk === 'w') { setTool('magic'); return true; }
    if (lk === 'k' || lk === 'r') { setBrush({ mode: 'keep' }); return true; }
    if (lk === 'e') { setBrush({ mode: 'erase' }); return true; }
    if (lk === 'x') { setBrush({ mode: BR.mode === 'keep' ? 'erase' : 'keep' }); return true; }
    if (lk === 'v') { setView(RV[(RV.map(function (x) { return x[0]; }).indexOf(BR.view) + 1) % RV.length][0]); return true; }
    if (k === '+' || k === '=') { zoomCmd('in'); return true; }
    if (k === '-') { zoomCmd('out'); return true; }
    if (k === '0') { zoomFit(); return true; }
    if (k === '1') { zoomCmd('1'); return true; }
    if (k === '?') return false;
    return k.length === 1;   /* letters do not reach the design's shortcuts (T adds text…) while refining */
  }
  window.addEventListener('keydown', function (e) {
    if (!BR) return;
    var c = BR.c;
    if (c.E.modal && !c.E.modal.hidden) return;
    if (refineKey(c, e)) e.stopImmediatePropagation();
  }, true);
  hook('escape', function (c) { if (BR) { endRefine(c, false); return true; } return false; });   /* only without the mode registry */
  hook('zoom', function () { if (BR) drawOverlay(); });
  hook('view', function () { if (BR) drawOverlay(); });
  hook('resize', function () { if (BR) sizeOverlay(); });
  hook('page', function (c) { if (BR) endRefine(c, false); if (ST.run) cancel(); });
  hook('history', function (c) {
    if (!BR) return;
    var l = c.scene._find(BR.id);
    if (!l || !l.cutout || l.cutout.asset !== BR.key) { var b = BR; BR = null; teardown(c, b); delete c.scene._assets[b.key]; c.renderToolbar(); }
  });
  hook('select', function (c, ids) {
    if (BR && (ids.length !== 1 || ids[0] !== BR.id)) endRefine(c, true);
  });
  hook('panel-close', function (c, id) { if (id === 'cutout' && !ST.run) scheduleUnload(tight() ? 4000 : 20000); });
  hook('init', function (c) {
    studio = c;
    Object.keys(ICONS).forEach(function (k) { if (c.I && !c.I[k]) c.I[k] = ICONS[k]; });
    c.E.tool.addEventListener('input', function (e) {
      var k = e.target && e.target.getAttribute && e.target.getAttribute('data-cut');
      if (!k || !BR) return;
      var v = Number(e.target.value);
      if (k === 'size') { BR.size = v || BR.size; lsSet('le-cutout-brush', BR.size); }
      else if (k === 'hardness') BR.hardness = clampN(v, 0, 100, BR.hardness);
      else if (k === 'feather') BR.feather = clampN(v, 0, 40, BR.feather);
      else if (k === 'tolerance') BR.tolerance = clampN(v, 0, 100, BR.tolerance);
      rSave();
      drawOverlay();
    });
    c.E.tool.addEventListener('click', function (e) { if (BR && !(e.target.closest && e.target.closest('input, label, [aria-haspopup]'))) focusCanvas(e); });
    /* Hold to compare: press and hold the button (pointer), or hold \ (key). */
    c.E.tool.addEventListener('pointerdown', function (e) { if (BR && e.target.closest && e.target.closest('[data-cmd="cutHold"]')) { e.preventDefault(); BR.holdPtr = true; setHold(true); } });
    var release = function () { if (BR && BR.holdPtr) { BR.holdPtr = false; setHold(false); } };
    window.addEventListener('pointerup', release);
    window.addEventListener('pointercancel', release);
    window.addEventListener('blur', function () { release(); if (BR) { setHold(false); if (BR.space) { BR.space = false; paintTip(); } } });
    window.addEventListener('keyup', function (e) {
      if (!BR) return;
      if (e.key === '\\') setHold(false);
      if (e.key === ' ' && BR.space) { e.preventDefault(); BR.space = false; paintTip(); drawOverlay(); }   /* no click on a focused button */
    }, true);
    if (window.ResizeObserver) new ResizeObserver(function () { if (BR) sizeOverlay(); }).observe(c.E.sceneEl);
  });

  /* ---------- a cut-out handed over by the background remover page ---------- */
  /* le-studio.js boot() leaves S.handoffCutout = { layerId, mask, model, feather, backdrop } after it opened the photo. The
     record comes from IndexedDB, so nothing in it is trusted: the mask must be a PNG that decodes, at most 8192 px a side,
     of the photo's proportions and not empty; feather is 0…30 (pixels at a 1080 px long side); the backdrop colour is
     #RRGGBB. A mask that fails is dropped without a word: the photo is open and the panel offers Remove background. */
  var HAND_MAX = 8192, HAND_BYTES = 64 * 1024 * 1024;
  function decodeMask(blob) {
    if (!(blob instanceof Blob) || !blob.size || blob.size > HAND_BYTES || (blob.type && blob.type !== 'image/png')) return Promise.reject(new Error('mask'));
    var draw = function (src, w, h, done) {
      if (!(w >= 1 && h >= 1) || w > HAND_MAX || h > HAND_MAX) { done(); throw new Error('mask size'); }
      var cv = document.createElement('canvas');
      cv.width = w; cv.height = h;
      cv.getContext('2d').drawImage(src, 0, 0);
      done();
      return maskWorkCopy(cv);   /* alpha = mask (an opaque greyscale mask is converted) */
    };
    if (window.createImageBitmap) return createImageBitmap(blob).then(function (bm) { return draw(bm, bm.width, bm.height, function () { if (bm.close) bm.close(); }); });
    return new Promise(function (res, rej) {
      var url = URL.createObjectURL(blob), im = new Image();
      im.onload = function () { try { res(draw(im, im.naturalWidth, im.naturalHeight, function () { URL.revokeObjectURL(url); })); } catch (e) { rej(e); } };
      im.onerror = function () { URL.revokeObjectURL(url); rej(new Error('mask')); };
      im.src = url;
    });
  }
  /* False for a mask that keeps nothing (the photo would vanish): looked at on a small copy. */
  function maskKeeps(cv) {
    var s = document.createElement('canvas');
    s.width = Math.min(64, cv.width); s.height = Math.min(64, cv.height);
    var x = s.getContext('2d');
    x.drawImage(cv, 0, 0, s.width, s.height);
    var d = x.getImageData(0, 0, s.width, s.height).data;
    for (var i = 3; i < d.length; i += 4) if (d[i] > 16) return true;
    return false;
  }
  function takeHandoff(c) {
    var ho = c.S.handoffCutout;
    if (!ho) return Promise.resolve(null);
    c.S.handoffCutout = null;
    var l = ho && typeof ho.layerId === 'string' ? c.L(ho.layerId) : null;
    var mem = l && c.mem[l.src];
    if (!l || l.type !== 'image' || l.cutout || !mem || !mem.canvas) return Promise.resolve(null);
    var src = l.src, id = l.id;
    ST.handoff = id;
    var end = function (out) { if (ST.handoff === id) ST.handoff = null; refresh(c); return out; };
    return decodeMask(ho.mask).then(function (mask) {
      var pa = mem.canvas.width / mem.canvas.height, ma = mask.width / mask.height;
      if (Math.abs(ma - pa) / pa > 0.05 || !maskKeeps(mask)) return null;
      return storeMask(c, mask).then(function (assetId) {
        var now = c.L(id);
        if (!now || now.src !== src || now.cutout) return null;
        var feather = clampN(typeof ho.feather === 'number' ? ho.feather : 0, 0, 30, 0) * kOf(c);
        var model = typeof ho.model === 'string' && /^[\w.-]{1,40}$/.test(ho.model) ? ho.model : 'manual';
        var bd = ho.backdrop && typeof ho.backdrop === 'object' ? ho.backdrop : null;
        var kind = bd && (bd.kind === 'color' || bd.kind === 'blur') ? bd.kind : null;
        var color = kind === 'color' && typeof bd.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(bd.color) ? bd.color.toUpperCase() : null;
        if (kind === 'color' && !color) kind = null;   /* a colour that is not #RRGGBB: no backdrop, the cut-out stays */
        /* One undo step: the cut-out and its backdrop together. The photo itself is not changed. */
        c.batch(function () {
          c.patch(id, { cutout: cutoutSpec(null, { asset: assetId, enabled: true, model: model, feather: feather, refine: 'guided' }) });
          if (kind) putOn(c, id, kind, color);
        });
        return assetId;
      });
    }).then(end, function () { return end(null); });
  }
  /* The module usually arrives after boot (its 'init' runs then); when it was here first, 'ready' follows the hand-off. */
  hook('init', function (c) { takeHandoff(c); });
  hook('ready', function (c) { takeHandoff(c); });

  /* =====================================================================================================================
   * Thumbnail kit (Apps -> Thumbnail): photo -> cut-out with outline -> one of eight 1280x720 layouts, as editable layers.
   * ===================================================================================================================== */
  var TW = 1280, TH = 720;
  /* Headline presets: heavy display faces, 2-4 words, a dark stroke and a hard drop so they read at 320 px wide. */
  var LAYOUTS = [
    { id: 'bold-right', name: 'Bold left, subject right', bg: { type: 'color', color: '#14121A' }, subject: { side: 'right', h: 1.06 }, accent: 'bar', text: { x: 56, y: 120, w: 640, size: 132, font: 'Anton', color: '#FFFFFF', stroke: '#000000', accent: '#FFD43B', align: 'left' } },
    { id: 'bold-left', name: 'Subject left, bold right', bg: { type: 'gradient', kind: 'linear', angle: 135, colors: ['#FF4D6D', '#7457F0'] }, subject: { side: 'left', h: 1.06 }, accent: 'none', text: { x: 600, y: 140, w: 630, size: 128, font: 'Anton', color: '#FFFFFF', stroke: '#14121A', align: 'right' } },
    { id: 'behind', name: 'Big word behind', bg: { type: 'color', color: '#FFD43B' }, subject: { side: 'center', h: 0.8 }, accent: 'none', text: { x: 30, y: 26, w: 1220, size: 280, font: 'Anton', color: '#14121A', stroke: null, align: 'center', behind: true, lines: 1 } },
    { id: 'blurred', name: 'Blurred scene', bg: { type: 'blur' }, subject: { side: 'right', h: 1.04 }, accent: 'shade', text: { x: 56, y: 150, w: 620, size: 136, font: 'Anton', color: '#FFD43B', stroke: '#000000', align: 'left' } },
    { id: 'split', name: 'Colour block', bg: { type: 'color', color: '#F2EFE9' }, subject: { side: 'right', h: 1.02 }, accent: 'block', text: { x: 44, y: 150, w: 560, size: 120, font: 'Archivo Black', color: '#FFFFFF', stroke: null, align: 'left', accent: '#2F6BFF', lines: 3 } },
    { id: 'burst', name: 'Circle pop', bg: { type: 'gradient', kind: 'linear', angle: 90, colors: ['#0F2A5C', '#2F6BFF'] }, subject: { side: 'right', h: 1.0 }, accent: 'circle', text: { x: 56, y: 140, w: 600, size: 126, font: 'Bebas Neue', color: '#FFFFFF', stroke: '#0F2A5C', align: 'left', accent: '#FFD43B' } },
    { id: 'banner', name: 'Bottom banner', bg: { type: 'gradient', kind: 'linear', angle: 180, colors: ['#1B7F54', '#0E3B2A'] }, subject: { side: 'center', h: 0.98 }, accent: 'banner', text: { x: 40, y: 556, w: 1200, size: 104, font: 'Anton', color: '#FFFFFF', stroke: null, align: 'center', accent: '#FF4D6D', lines: 1 } },
    { id: 'badge', name: 'Badge corner', bg: { type: 'color', color: '#FFFFFF' }, subject: { side: 'left', h: 1.04 }, accent: 'badge', text: { x: 620, y: 200, w: 620, size: 140, font: 'Anton', color: '#14121A', stroke: null, align: 'left', accent: '#FF4D6D' } }
  ];
  function words(s) { return String(s || '').trim().split(/\s+/).filter(Boolean); }
  function breakHeadline(text, lines) {
    var w = words(text);
    if (lines === 1 || w.length <= 1) return w.join(' ');
    if (w.length === 2) return w.join('\n');
    if (lines === 3 && w.length >= 3) {
      var a = Math.ceil(w.length / 3), b = Math.ceil((w.length - a) / 2);
      return [w.slice(0, a).join(' '), w.slice(a, a + b).join(' '), w.slice(a + b).join(' ')].filter(Boolean).join('\n');
    }
    var half = Math.ceil(w.length / 2);
    return w.slice(0, half).join(' ') + '\n' + w.slice(half).join(' ');
  }
  function textBox(spec, text) {
    var n = String(text).split('\n').length;
    return Math.ceil(n * spec.size * 0.98 * 1.06 + 8);
  }
  var measureCtx = null;
  function fitSize(spec, text) {
    /* Measure the widest line in the real face (loaded first by thumbFonts) so long words shrink instead of wrapping. */
    var lines = String(text).toUpperCase().split('\n'), widest = 0;
    measureCtx = measureCtx || document.createElement('canvas').getContext('2d');
    var family = LE.fonts && LE.fonts.css ? LE.fonts.css(spec.font) : '"' + spec.font + '", sans-serif';
    measureCtx.font = '400 100px ' + family;
    lines.forEach(function (ln) { widest = Math.max(widest, measureCtx.measureText(ln).width + (/Bebas/.test(spec.font) ? ln.length * 2 : 0)); });
    var est = /Archivo/.test(spec.font) ? 82 : /Bebas/.test(spec.font) ? 42 : 50;
    var longest = Math.max.apply(null, lines.map(function (x) { return x.length; }).concat([1]));
    if (!(widest > 0) || !(document.fonts && document.fonts.check && document.fonts.check('100px ' + family))) widest = Math.max(widest, longest * est);
    return Math.max(40, Math.min(spec.size, Math.floor(spec.w * 0.94 / widest * 100)));
  }
  function thumbFonts() {
    if (!LE.fonts || !LE.fonts.load) return Promise.resolve();
    return Promise.all(['Anton', 'Archivo Black', 'Bebas Neue'].map(function (f) { return LE.fonts.load(f, 400).catch(function () {}); }));
  }
  function subjectBox(c, layout, photo, maskCanvas) {
    /* Place by the subject's own bounds (from the mask) so the person, not the whole photo, lands where the layout wants it. */
    var b = maskBounds(maskCanvas);
    var pw = photo.width, ph = photo.height;
    var sx = b.x / maskCanvas.width * pw, sy = b.y / maskCanvas.height * ph, sw = b.w / maskCanvas.width * pw, sh = b.h / maskCanvas.height * ph;
    var targetH = TH * layout.subject.h;
    var scale = targetH / Math.max(1, sh);
    var maxW = layout.subject.side === 'center' ? TW * 0.9 : TW * 0.56;
    if (sw * scale > maxW) scale = maxW / sw;
    var w = pw * scale, h = ph * scale;
    var subjW = sw * scale;
    var left;
    if (layout.subject.side === 'right') left = TW - subjW - TW * 0.03;
    else if (layout.subject.side === 'left') left = TW * 0.03;
    else left = (TW - subjW) / 2;
    var x = left - sx * scale;
    var y = TH - (sy + sh) * scale + (b.touchesBottom ? 0 : -TH * 0.04);
    if (b.touchesBottom) y = TH - (sy + sh) * scale + 2;
    return { x: x, y: y, w: w, h: h };
  }
  function maskBounds(m) {
    var s = Math.min(1, 256 / Math.max(m.width, m.height));
    var w = Math.max(1, Math.round(m.width * s)), h = Math.max(1, Math.round(m.height * s));
    var t = document.createElement('canvas'); t.width = w; t.height = h;
    var x = t.getContext('2d'); x.drawImage(m, 0, 0, w, h);
    var d = x.getImageData(0, 0, w, h).data, x0 = w, y0 = h, x1 = -1, y1 = -1;
    for (var yy = 0; yy < h; yy++) for (var xx = 0; xx < w; xx++) if (d[(yy * w + xx) * 4 + 3] > 96) { if (xx < x0) x0 = xx; if (xx > x1) x1 = xx; if (yy < y0) y0 = yy; if (yy > y1) y1 = yy; }
    if (x1 < 0) return { x: 0, y: 0, w: m.width, h: m.height, touchesBottom: true };
    return { x: x0 / s, y: y0 / s, w: (x1 - x0 + 1) / s, h: (y1 - y0 + 1) / s, touchesBottom: y1 >= h - 3 };
  }
  /* Build the page document for one layout. opts: { photo: assetId, mask: assetId, headline, outline } */
  function buildThumb(c, layoutId, opts) {
    c = c || studio;
    var lay = LAYOUTS.filter(function (x) { return x.id === layoutId; })[0] || LAYOUTS[0];
    var photo = c.mem[opts.photo] && c.mem[opts.photo].canvas;
    var mask = opts.mask && c.mem[opts.mask] && c.mem[opts.mask].canvas;
    if (!photo) throw new Error('Pick a photo first.');
    var layers = [];
    var bg = lay.bg.type === 'blur' ? { type: 'color', color: '#14121A' } : JSON.parse(JSON.stringify(lay.bg));
    if (lay.bg.type === 'blur') {
      var cs = Math.max(TW / photo.width, TH / photo.height), bw = photo.width * cs, bh = photo.height * cs;
      layers.push({ type: 'image', name: 'Blurred photo', src: opts.photo, x: (TW - bw) / 2, y: (TH - bh) / 2, w: bw, h: bh, adjust: { blur: 22, brightness: -18, saturation: 10 }, locked: false });
    }
    var T = lay.text, head = breakHeadline(opts.headline || 'WATCH THIS', T.lines === 1 && words(opts.headline).length > 2 && T.behind ? 2 : T.lines), size = fitSize(T, head);
    var th = textBox({ size: size }, head);
    var accent = T.accent || '#FFD43B';
    if (lay.accent === 'shade') layers.push({ type: 'shape', shape: 'rect', name: 'Shade', x: 0, y: 0, w: TW, h: TH, fill: { type: 'linear', angle: 0, colors: ['rgba(10,8,14,.82)', 'rgba(10,8,14,.35)', 'rgba(10,8,14,0)'] } });
    if (lay.accent === 'block') layers.push({ type: 'shape', shape: 'rect', name: 'Colour block', x: 0, y: 0, w: 640, h: TH, fill: { type: 'solid', color: accent } });
    if (lay.accent === 'circle') layers.push({ type: 'shape', shape: 'ellipse', name: 'Circle', x: TW - 640, y: 60, w: 600, h: 600, fill: { type: 'solid', color: accent } });
    if (lay.accent === 'badge') layers.push({ type: 'shape', shape: 'rect', name: 'Badge', x: 620, y: 96, w: 230, h: 76, radius: 38, fill: { type: 'solid', color: accent } });
    var text = {
      type: 'text', name: 'Headline', text: head, font: T.font, weight: /Anton|Bebas|Archivo/.test(T.font) ? 400 : 700, size: size, color: T.color, align: T.align, uppercase: true,
      lineHeight: 0.98, letterSpacing: /Bebas/.test(T.font) ? 2 : 0, x: T.x, y: T.behind ? T.y : Math.max(lay.accent === 'badge' ? 196 : 36, Math.round((TH - th) / 2 - 70)), w: T.w, h: th
    };
    if (T.stroke) text.stroke = { width: Math.max(6, Math.round(size * 0.07)), color: T.stroke };
    var darkInk = /^#(1|0|2)/.test(T.color);
    if (!T.behind) text.shadow = darkInk ? { color: 'rgba(20,18,26,.16)', blur: 0, x: Math.round(size * 0.04), y: Math.round(size * 0.05) } : { color: 'rgba(0,0,0,.55)', blur: 0, x: Math.round(size * 0.05), y: Math.round(size * 0.06) };
    if (T.behind) text.y = T.y;
    if (lay.accent === 'banner') {
      layers.push({ type: 'shape', shape: 'rect', name: 'Banner', x: 0, y: TH - 170, w: TW, h: 170, fill: { type: 'solid', color: accent } });
      text.y = TH - 170 + (170 - th) / 2;
      text.color = '#FFFFFF';
    }
    if (T.behind) layers.push(text);
    var box = mask ? subjectBox(c, lay, photo, mask) : (function () { var s = TH * 0.9 / photo.height; var w = photo.width * s; return { x: lay.subject.side === 'left' ? 40 : lay.subject.side === 'right' ? TW - w - 40 : (TW - w) / 2, y: TH - photo.height * s, w: w, h: photo.height * s }; })();
    var subject = { type: 'image', name: 'Subject', src: opts.photo, x: box.x, y: box.y, w: box.w, h: box.h, shadow: { color: 'rgba(0,0,0,.45)', blur: 26, x: 0, y: 12 } };
    if (mask) subject.cutout = cutoutSpec(null, { asset: opts.mask, model: opts.model || 'u2netp', outline: opts.outline === false ? null : { width: 9, color: '#FFFFFF' } });
    layers.push(subject);
    if (lay.accent === 'bar') layers.push({ type: 'shape', shape: 'rect', name: 'Accent bar', x: T.x + 4, y: text.y + th + 18, w: 220, h: 18, radius: 9, fill: { type: 'solid', color: accent } });
    if (lay.accent === 'badge') layers.push({ type: 'text', name: 'Badge text', text: opts.badge || 'NEW', font: 'Archivo Black', weight: 400, size: 44, color: '#FFFFFF', align: 'center', uppercase: true, x: 620, y: 104, w: 230, h: 60, lineHeight: 1.1 });
    if (!T.behind) layers.push(text);
    return { v: 1, width: TW, height: TH, background: bg, layers: layers };
  }
  /* Rendered at full size and scaled down: canvas shadows do not scale with the transform, so a 1:4 render would
     show shadows four times too large. */
  function previewThumb(c, layoutId, opts, scale) {
    return thumbFonts().then(function () {
      var d = buildThumb(c, layoutId, opts);
      return c.hiddenRender(d, 1, { small: true });
    }).then(function (full) {
      var s = scale || 0.25;
      var out = document.createElement('canvas');
      out.width = Math.round(TW * s); out.height = Math.round(TH * s);
      var x = out.getContext('2d');
      x.imageSmoothingQuality = 'high';
      x.drawImage(full, 0, 0, out.width, out.height);
      full.width = full.height = 1;
      return out;
    });
  }
  function createThumb(c, layoutId, opts) {
    c = c || studio;
    return thumbFonts().then(function () { return createThumbNow(c, layoutId, opts); });
  }
  function createThumbNow(c, layoutId, opts) {
    var d = buildThumb(c, layoutId, opts);
    var metas = [opts.photo, opts.mask].filter(Boolean).map(function (id) { return c.mem[id] && c.mem[id].meta; }).filter(Boolean);
    c.newDesign(TW, TH, 'Thumbnail' + (opts.headline ? ' · ' + String(opts.headline).slice(0, 40) : ''));
    metas.forEach(function (m) { c.S.project.assets[m.id] = m; c.scene.addAsset(m.id, c.mem[m.id].canvas); });
    c.scene.load(d);
    c.syncProject();
    c.fit();
    c.scene.select([]);
    c.markDirty();
    c.renderToolbar();
    return Promise.resolve(c.scene.toJSON());
  }

  var TK = { photo: null, mask: null, model: null, headline: 'This changed everything', layout: null, busy: false };
  function maskFor(c, photoId) {
    var hit = null;
    c.scene.layers().forEach(function (l) { if (l.type === 'image' && l.src === photoId && l.cutout && c.mem[l.cutout.asset]) hit = l.cutout; });
    if (!hit && TK.photo === photoId && TK.mask && c.mem[TK.mask]) hit = { asset: TK.mask, model: TK.model };
    return hit;
  }
  function photoIds(c) {
    if (!c.S.project) return [];
    return Object.keys(c.S.project.assets || {}).filter(function (id) { var m = c.S.project.assets[id]; return c.mem[id] && !/^background-/.test((m && m.name) || ''); });
  }
  function cutForKit(c, photoId) {
    /* Run the remover on the photo without touching the design: a hidden one-off, using the same engine and model choice. */
    var mem = c.mem[photoId];
    if (!mem) return Promise.resolve(null);
    TK.busy = true;
    var ac = new AbortController();
    TK.abort = ac;
    TK.stage = 'Preparing…';
    var mid = null;
    return remover().then(function (bg) { return survey(function () {}).then(function () { return bg; }); }).then(function (bg) {
      /* Same policy as the panel, but never a question here: the chosen option if it is on the device or small enough,
         otherwise the automatic pick. */
      var own = ST.model && bg.model(ST.model);
      mid = own && usable(own.id) && (ST.cached[own.id] || silentOk(own)) ? own.id : autoPick(bg).now;
      var info = bg.model(mid);
      return bg.gate(mid, { title: 'Cut out the subject', run: function () {
        return bg.cutout(mem.canvas, { model: mid, signal: ac.signal, onProgress: function (p) {
          TK.stage = stageText(p, info);
          var s = document.getElementById('sxc-tk-stage');
          if (s) s.textContent = TK.stage;
        } });
      } });
    }).then(function (res) {
      if (!res || !res.mask) return null;
      return storeMask(c, res.mask).then(function (id) { TK.mask = id; TK.model = mid; return id; });
    }).then(function (id) { TK.busy = false; TK.error = null; scheduleUnload(90000); return id; }, function (err) {
      TK.busy = false;
      TK.error = err && (err.name === 'AbortError' || err.code === 'cancelled') ? null : { code: (err && err.code) || 'engine', message: err && err.message };
      return null;
    });
  }
  function renderThumbnailApp(c, body) {
    c.S.panelOpts.back = c.S.panelOpts.back || 'apps';
    var step = el(c, '<div class="sxc-tk"></div>');
    body.appendChild(step);
    body.appendChild(el(c, '<p class="sxc-lead">Make a 1280 × 720 video thumbnail: cut out the subject, add a bold headline, pick a layout. Everything stays editable. <span class="sxc-beta">Beta</span></p>'));
    var s1 = c.ui.section('1 · Photo');
    s1.setAttribute('data-le-help', 'apps.thumbnail.photo');
    var g = el(c, '<div class="sx-grid sx-grid-4 sx-thumbs sxc-tk-photos"></div>');
    var ids = photoIds(c);
    var sel = c.one();
    if (!TK.photo && sel && sel.type === 'image' && c.mem[sel.src]) TK.photo = sel.src;
    if (TK.photo && ids.indexOf(TK.photo) < 0 && !c.mem[TK.photo]) TK.photo = null;
    if (!TK.photo && ids.length) TK.photo = ids[ids.length - 1];
    ids.forEach(function (id) {
      var t = el(c, '<button type="button" class="sx-thumb" aria-pressed="' + (id === TK.photo) + '" aria-label="Use this photo"><img alt=""></button>');
      c.thumbUrl(id).then(function (u) { if (u) t.querySelector('img').src = u; });
      t.onclick = function () { if (TK.busy) return; TK.photo = id; TK.mask = null; c.renderPanel(true); };
      g.appendChild(t);
    });
    var up = el(c, '<button type="button" class="sx-thumb sxc-tk-add" aria-label="Upload a photo" title="Upload a photo">' + c.ic('plus') + '<span>Add photo</span></button>');
    var input = el(c, '<input type="file" accept="image/*" hidden>');
    up.onclick = function () { input.click(); };
    input.onchange = function () {
      var f = input.files && input.files[0];
      if (!f) return;
      var go = c.S.project ? c.ingest(f) : c.newFromPhoto(f).then(function () { var b = c.one() || c.targetImage(); return b ? { id: b.src } : null; });
      go.then(function (meta) { if (meta) { TK.photo = meta.id; TK.mask = null; } c.renderPanel(true); }).catch(function (err) { c.toast((err && err.message) || 'Could not read that image.'); });
    };
    g.appendChild(up);
    body.appendChild(input);
    s1.querySelector('.sx-sec-body').appendChild(g);
    body.appendChild(s1);
    if (!TK.photo) { body.appendChild(el(c, '<p class="sx-note">Upload a photo with one clear person or object to start.</p>')); return; }

    var s2 = c.ui.section('2 · Headline');
    s2.setAttribute('data-le-help', 'apps.thumbnail.headline');
    var hb = s2.querySelector('.sx-sec-body');
    var inp = el(c, '<input class="sx-input sxc-tk-head" type="text" maxlength="40" aria-label="Headline">');
    inp.value = TK.headline;
    /* Store the headline at once, whatever else is on screen (no cut-out yet, busy, or layouts showing); redraw only when the layouts are there. */
    var redraw = null;
    var redrawSoon = c.debounce(function () { if (redraw) redraw(); }, 400);
    inp.addEventListener('input', function () { TK.headline = inp.value.trim() || 'Watch this'; redrawSoon(); });
    hb.appendChild(inp);
    hb.appendChild(el(c, '<p class="sx-note">Two to four words read best on a phone.</p>'));
    body.appendChild(s2);

    var s3 = c.ui.section('3 · Layout');
    s3.setAttribute('data-le-help', 'apps.thumbnail.layout');
    var lb = s3.querySelector('.sx-sec-body');
    body.appendChild(s3);
    var cut = maskFor(c, TK.photo);
    if (cut) { TK.mask = cut.asset; TK.model = cut.model; }
    if (TK.busy) {
      if (LE.fb && LE.fb.think) { var orb = lb.appendChild(document.createElement('span')); orb.style.cssText = 'display:block;margin:0 auto 8px'; LE.fb.think(orb, '', 24); }
      lb.appendChild(el(c, '<div class="sxc-progress"><p class="sxc-stage" id="sxc-tk-stage">' + c.esc(TK.stage || 'Cutting out the subject…') + '</p><div class="sxc-bar is-busy"><i></i></div></div>'));
      lb.appendChild(btn(c, 'Cancel', 'x', 'btn btn-sm', function () { if (TK.abort) TK.abort.abort(); }));
      return;
    }
    if (!TK.mask) {
      if (TK.error) {
        var ec = errorCopy(TK.error.code);
        lb.appendChild(el(c, '<div class="sxc-alert" role="alert"><strong>' + c.esc(ec[0]) + '</strong><p>' + c.esc(ec[1].replace(' You can cut it out by hand with the brush.', ' You can still make a thumbnail with the whole photo.')) + '</p></div>'));
      }
      var row = el(c, '<div class="sxc-tk-go"></div>');
      row.appendChild(btn(c, 'Cut out the subject', 'cutout', 'btn btn-gold sx-block', function () {
        var p = cutForKit(c, TK.photo); c.renderPanel(true); p.then(function () { c.renderPanel(true); });
      }));
      row.appendChild(btn(c, 'Use the whole photo', null, 'btn btn-ghost btn-sm', function () { TK.mask = ''; TK.whole = true; c.renderPanel(true); }));
      lb.appendChild(row);
      var fu = el(c, '<p class="sx-note"></p>');
      lb.appendChild(fu);
      firstUseNote(c, fu, chosen());
      if (!TK.whole) return;
    }
    var grid = el(c, '<div class="sxc-tk-grid"></div>');
    lb.appendChild(grid);
    var opts = function () { return { photo: TK.photo, mask: TK.mask || null, model: TK.model, headline: TK.headline }; };
    var gen = 0;
    function draw() {
      var my = ++gen;
      grid.innerHTML = '';
      LAYOUTS.forEach(function (lay) {
        var card = el(c, '<button type="button" class="sxc-tk-card" aria-label="' + c.esc(lay.name) + '"><span class="sxc-tk-art"></span><small>' + c.esc(lay.name) + '</small></button>');
        card.onclick = function () { createThumb(c, lay.id, opts()).then(function () { c.toast('Thumbnail ready · every part is editable'); c.closePanel(); }); };
        grid.appendChild(card);
        previewThumb(c, lay.id, opts(), 0.25).then(function (cv) {
          if (my !== gen) return;
          cv.className = 'sxc-tk-canvas';
          card.querySelector('.sxc-tk-art').appendChild(cv);
        }).catch(function () {});
      });
    }
    draw();
    redraw = draw;
  }
  if (P._apps && !P._apps.some(function (a) { return a[0] === 'thumbnail'; })) P._apps.splice(0, 0, ['thumbnail', 'Thumbnail', 'thumb', 'Cut-out + bold title, 1280×720']);
  P._appRender = P._appRender || {};
  P._appRender.thumbnail = renderThumbnailApp;

  /* ---------- public ---------- */
  window.LEStudioCutout = {
    run: function (layerId, o) { return run(studio, layerId, o); },
    cancel: cancel,
    open: function (layerId) { return quick(studio, layerId || (studio.one() || {}).id); },
    editor: function (o) { if (typeof o === 'string') o = { layer: o }; return openEditor(studio, o || { layer: (studio.one() || {}).id }); },
    state: function () {
      return { running: !!ST.run, stage: ST.run ? ST.run.stage : null, fraction: ST.run ? ST.run.fraction : 0, error: ST.error ? { code: ST.error.code, layerId: ST.error.layerId, coverage: ST.error.coverage, model: ST.error.model, message: ST.error.message, downloadMB: ST.error.downloadMB } : null,
        model: chosen(), recommended: ST.rec, last: ST.last, brush: BR ? { layerId: BR.id, tool: BR.tool, mode: BR.mode, size: BR.size, hardness: BR.hardness, hard: BR.hardness >= 100,
          feather: BR.feather, tolerance: BR.tolerance, view: BR.view, hold: BR.hold, pen: BR.pen.pts.length, undo: BR.undo.length, redo: BR.redo.length, zoom: studio.scene.view().zoom } : null };
    },
    model: chosen,
    setModel: function (id) { ST.model = ST.insist = id; lsSet(MODEL_KEY, id); },
    refine: function (layerId, o) { return beginRefine(studio, layerId || (studio.one() || {}).id, o); },
    brush: {
      stroke: strokeDoc, pen: penDoc, lasso: lassoDoc, magic: magicDoc, set: setBrush, undo: brushUndo, redo: brushRedo, maskAt: maskAtDoc,
      view: setView, hold: setHold, zoom: zoomCmd,
      done: function (o) { return endRefine(studio, true, o); }, cancel: function (o) { return endRefine(studio, false, o); }
    },
    putOn: function (layerId, kind, color) { return putOn(studio, layerId, kind, color); },
    storeMask: function (canvas) { return storeMask(studio, canvas); },
    isMask: isMask,
    thumbnail: {
      layouts: function () { return LAYOUTS.map(function (l) { return { id: l.id, name: l.name }; }); },
      build: function (layoutId, o) { return thumbFonts().then(function () { return buildThumb(studio, layoutId, o); }); },
      preview: function (layoutId, o, scale) { return previewThumb(studio, layoutId, o, scale); },
      create: function (layoutId, o) { return createThumb(studio, layoutId, o); },
      cut: function (photoId) { return cutForKit(studio, photoId); }
    }
  };
})();
