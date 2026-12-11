/* JustEdit studio: Enhance photo. Module "enhance" in le-studio-lazy.js.
 *
 * Looks at the photo, says what it found, and makes it clearer in one press (LE.enhance, le-enhance.js). Light and colour
 * shows at once; the AI steps run when Enhance is pressed. Every step has a strength, and the strengths can be changed
 * afterwards without running anything again. Nothing reaches the design until "Use photo", one undo step there.
 *
 * The workspace (stage, zoom, before and after) is le-studio-bench.js.
 *
 * window.LEStudioEnhance: open(layerId) -> Promise<{ applied } | null>, and for tests: state(),
 *   set({ light, clean, face, size, tier }), run(), use(), result()
 */
(function () {
  'use strict';
  var P = window.LEStudioPanels, LE = window.LE;
  if (!P || !LE) return;
  var PREVIEW = 1500;
  var E = null;   /* the open editor */

  function studio() { return window.LEStudio; }
  function esc(s) { return String(s).replace(/[&<>"']/g, function (m) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]; }); }
  function mb(n) { return n >= 1e7 ? Math.round(n / 1e6) + ' MB' : n >= 1e6 ? (n / 1e6).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1e3)) + ' KB'; }
  function px(w, h) { return w.toLocaleString('en') + ' × ' + h.toLocaleString('en') + ' px'; }
  function say(t, warn) { if (E) E.W.status(t, warn); }
  function stopped(e) { return e && (e.name === 'AbortError' || e.code === 'cancelled'); }
  function left(ms) { if (ms == null) return ''; var s = ms / 1000; return s < 4 ? ' Almost there.' : s < 55 ? ' About ' + Math.max(5, Math.round(s / 5) * 5) + ' seconds left.' : ' About ' + Math.round(s / 60) + ' minute' + (Math.round(s / 60) > 1 ? 's' : '') + ' left.'; }

  /* ================================================================ the picture */
  /* What is shown: at once a small copy with the strengths as they are, then (a moment later) the same at full size. */
  function parts() { var d = E.done || {}; return { photo: E.photo, cleaned: d.cleaned || null, faces: d.faces || null, size: d.size || 1, clean: E.clean, face: E.face }; }
  function changed(now) {
    var ed = E, p = parts(), long = Math.max(ed.w, ed.h) * p.size;
    ed.token++;
    var small = LE.enhance.compose(Object.assign({ side: PREVIEW }, p));
    LE.enhance.light(small, ed.report, ed.light, true);
    ed.shown = small; ed.full = long <= PREVIEW ? small : null;
    ed.W.draw(); buttons();
    clearTimeout(ed.timer);
    if (!ed.full) ed.timer = setTimeout(function () { if (E === ed) full(); }, now ? 0 : 450);
  }
  /* The full-size result for the strengths as they are: shared by the stage, Download and Use photo. */
  function full() {
    var ed = E, token = ed.token;
    if (ed.full) return Promise.resolve(ed.full);
    if (ed.fullJob && ed.fullJob.token === token) return ed.fullJob.p;
    var job = { token: token };
    job.p = Promise.resolve().then(function () { return LE.enhance.light(LE.enhance.compose(parts()), ed.report, ed.light); }).then(function (cv) {
      if (E !== ed) throw Object.assign(new Error('Closed'), { code: 'cancelled' });
      if (ed.token !== token) return full();   /* a slider moved meanwhile */
      ed.full = ed.shown = cv; ed.W.draw();
      return cv;
    });
    job.p.catch(function () { /* told to whoever asked */ });
    ed.fullJob = job;
    return job.p;
  }

  /* ================================================================ Enhance */
  function aiWanted() { return E.clean > 0 || E.size > 1 || (E.tier === 'best' && E.face > 0); }
  function fresh() { var d = E.done; return !!d && d.size === E.size && d.tier === E.tier; }
  function ask(html, yes, no) {
    return new Promise(function (resolve) {
      var ed = E, go = function (v) { return function () { resolve(v); }; };
      ed.asking = go(false);
      ed.W.ask(html, [{ label: yes, id: 'yes', gold: true, fn: go(true) }, { label: no, id: 'no', fn: go(false) }]);
    }).then(function (v) { if (E) E.asking = null; return v; });
  }
  /* Before another try: every model the app has loaded leaves memory. */
  function free() {
    ['bgRemove', 'enhance', 'inpaint', 'upscale', 'maps', 'detect'].forEach(function (k) { var x = LE[k]; if (x && typeof x.unload === 'function') { try { x.unload(); } catch (e) { /* not loaded */ } } });
  }
  /* A run that did not finish: what happened, in plain words, and what to do. Both qualities stay where they were. */
  function bad(ed, tier, e) {
    if (e.code === 'missing') e.code = 'download';
    var name = tier === 'best' ? 'Best' : 'Quick', low = e.code === 'memory';
    var why = e.code === 'crash' ? 'Best stopped last time. Try again?' : (low ? name + ' ran out of memory on this photo.' : /^(download|offline|integrity|unsupported)$/.test(e.code || '') ? e.message : name + ' stopped before it finished.') + ' Nothing was changed.';
    say(why, true);
    var list = [{ label: 'Try again', gold: true, id: 'again', fn: function () { if (E === ed) { ed.tier = tier; tiers(); run({ again: true }); } } }];
    if (tier === 'best') list.push({ label: 'Use Quick', id: 'quick', fn: function () { if (E === ed) { ed.tier = 'quick'; ed.instead = true; tiers(); run(); } } });
    list.push({ label: 'Cancel', id: 'dismiss' });
    ed.W.ask(esc(why), list);
  }
  function run(o) {
    var ed = E;
    if (!ed || ed.ac) return Promise.resolve(null);
    o = o && o.again ? o : {};
    if (!o.again && ed.tier === 'best' && ed.status && ed.status.best.crashed) { bad(ed, 'best', { code: 'crash' }); return Promise.resolve(null); }
    if (o.again) free();
    if (!aiWanted()) { say('Turn up Clean up and sharpen, or pick a bigger size, then press Enhance.', true); return Promise.resolve(null); }
    var ac = ed.ac = new AbortController(), signal = ac.signal, stop = function () { ac.abort(); }, tier = ed.tier, size = ed.size, notes = [], steps = {};
    ed.W.compare(false); ed.W.hideAsk(); buttons();
    ed.W.busy('Getting ready…', null, stop);
    function progress(p) {
      if (E !== ed) return;
      if (p.stage === 'download') ed.W.busy('Downloading, once only… ' + mb(p.loaded || 0) + ' of ' + mb(p.total || 0), p.fraction, stop);
      else if (p.stage === 'start') ed.W.busy('Starting the AI…', null, stop);
      else if (p.stage === 'clean') ed.W.busy('Cleaning up and sharpening…' + left(p.left), p.fraction, stop);
      else if (p.stage === 'faces') ed.W.busy(p.count === 1 ? 'Making the face clearer…' : 'Making faces clearer… ' + Math.min(p.face, p.count) + ' of ' + p.count, p.fraction, stop);
    }
    function room(id, name, bytes, reason) {
      if (!bytes || !LE.downloads || typeof LE.downloads.request !== 'function') return Promise.resolve();
      /* the button or the question already said the size, so only free space can stop this (docs/DOWNLOADS.md) */
      return LE.downloads.request({ id: id, name: name, bytes: bytes, kind: 'model', reason: reason, confirmed: true }).then(function (r) {
        if (r && !r.ok) { var e = new Error(r.why === 'space' ? 'There is not enough free space on this device for the download.' : 'The download was not started.'); e.code = 'declined'; throw e; }
      });
    }
    return LE.enhance.status().then(function (s) {
      ed.status = s;
      var t = LE.enhance.pick(s, tier).tier;
      return room(t === 'best' ? LE.enhance.MODELS.sharp.id : LE.upscale.model.id, 'Photo enhancer', s[t].state === 'download' ? s[t].downloadBytes : 0, 'Make photos clearer on this device');
    }).then(function () {
      return LE.enhance.clean(ed.photo, { tier: tier, size: size, report: ed.report, signal: signal, onProgress: progress });
    }).then(function (r) {
      steps.cleaned = r.canvas; steps.model = r.model; steps.at = r.at; steps.ran = r.tier;
      if (r.note) notes.push(r.note);
      else if (ed.instead && tier === 'quick') notes.push('Quick was used instead of Best. Choose Best to try it again.');
      ed.instead = false;
      if (r.tier !== 'best') return null;
      /* ---- faces: only in Best, only when there are some, and never at the cost of the rest */
      ed.W.busy('Looking for faces…', null, stop);
      return LE.enhance.findFaces(ed.photo, { signal: signal }).then(function (list) {
        steps.found = list.length;
        if (!list.length) return null;
        return LE.enhance.status().then(function (s) {
          if (s.faces.state === 'unsupported') { notes.push(s.faces.why); return null; }
          if (s.faces.state === 'ready') return list;
          ed.W.busy(null);
          ed.done = { size: size, tier: tier, cleaned: steps.cleaned };   /* the cleaned photo shows behind the question */
          changed(true); strengths();
          return ask('<b>' + (list.length === 1 ? '1 face found.' : list.length + ' faces found.') + '</b> Making ' + (list.length === 1 ? 'it' : 'them') + ' clear needs one more download, ' + esc(mb(s.faces.downloadBytes)) + ', once. After that it works offline.', 'Download faces model (' + mb(s.faces.downloadBytes) + ')', 'Skip faces').then(function (yes) {
            if (E !== ed || signal.aborted) { var c = new Error('Cancelled'); c.code = 'cancelled'; throw c; }
            if (!yes) return null;
            return room(LE.enhance.MODELS.faces.id, 'Photo enhancer (faces)', s.faces.downloadBytes, 'Make faces clear on this device').then(function () { return list; });
          });
        });
      }).then(function (list) {
        if (!list) return null;
        ed.W.busy('Getting ready…', null, stop);
        return LE.enhance.faces(ed.photo, list, { report: ed.report, signal: signal, onProgress: progress }).then(function (f) { steps.faces = f; });
      }).catch(function (e) {
        if (stopped(e) || signal.aborted) throw e;
        notes.push('Faces were left as they are: ' + ((e && e.message) || 'the face model could not run.'));
      });
    }).then(function () {
      if (E !== ed) return null;
      ed.done = { size: size, tier: tier, ran: steps.ran, model: steps.model, at: steps.at, cleaned: steps.cleaned, faces: steps.faces || null, found: steps.found };
      changed(true);
      ed.W.compare(true);
      var n = steps.faces ? steps.faces.length : 0;
      say((notes.length ? notes.join(' ') + ' ' : '') + 'Done' + (n ? ', with ' + (n === 1 ? '1 face' : n + ' faces') + ' made clearer' : '') + '. Drag the line to compare. Change any strength below.', !!notes.length);
      return ed.done;
    }).catch(function (e) {
      if (E !== ed) return null;
      if (stopped(e)) say('Stopped. Your photo is unchanged.');
      else if (e && e.code !== 'declined') bad(ed, tier, e);
      else say((e && e.message) || 'The photo could not be enhanced.', true);
      return null;
    }).then(function (r) {
      if (E === ed) { ed.ac = null; ed.W.busy(null); buttons(); refresh(); }
      return r;
    });
  }

  /* ================================================================ the panel */
  var STEPS = [
    ['light', 'Light and colour', 'Fixes dark, dull and tinted photos.'],
    ['clean', 'Clean up and sharpen', 'Takes out grain and blur.'],
    ['face', 'Faces', 'Makes eyes, skin and hair clear again.']
  ];
  function side(el) {
    el.innerHTML =
      '<section class="bench-sec" data-k="found"><h3>What we found</h3><div class="bench-tags"></div></section>' +
      '<section class="bench-sec bench-stick"><button type="button" class="btn btn-gold bench-go" data-act="enhance"></button></section>' +
      '<section class="bench-sec"><h3>How strong</h3>' + STEPS.map(function (s) {
        return '<div class="bench-rng" data-step="' + s[0] + '"><label for="enh-' + s[0] + '">' + s[1] + '</label><output for="enh-' + s[0] + '"></output><input type="range" id="enh-' + s[0] + '" min="0" max="100" step="5"><p class="bench-note"></p></div>';
      }).join('') + '</section>' +
      '<section class="bench-sec"><h3>Size</h3><div class="bench-grid" role="radiogroup" aria-label="Size" data-k="sizes"></div></section>' +
      '<section class="bench-sec"><h3>Quality</h3><div class="bench-opts" role="radiogroup" aria-label="Quality" data-k="tiers"></div></section>';
    el.querySelector('[data-act="enhance"]').onclick = run;
    STEPS.forEach(function (s) {
      var i = el.querySelector('#enh-' + s[0]);
      i.oninput = function () { E[s[0]] = +i.value; strengths(); changed(); };
    });
  }
  function found() {
    var host = E.W.side.querySelector('.bench-tags'), list = E.report.found;
    host.innerHTML = (list.length ? list : [{ id: 'fine', label: 'Looks good already' }]).map(function (f) { return '<span class="bench-tag" data-found="' + esc(f.id) + '">' + esc(f.label) + '</span>'; }).join('') +
      '<span class="bench-tag is-plain">' + esc(px(E.w, E.h)) + '</span>';
  }
  function strengths() {
    var d = E.done;
    STEPS.forEach(function (s) {
      var row = E.W.side.querySelector('[data-step="' + s[0] + '"]'), i = row.querySelector('input'), o = row.querySelector('output'), note = row.querySelector('.bench-note');
      i.value = E[s[0]]; o.textContent = E[s[0]] ? E[s[0]] + '%' : 'Off';
      var t = s[2];
      if (s[0] === 'clean' && !d) t += ' Shows after you press Enhance.';
      if (s[0] === 'face') t = !d ? t + ' Shows after you press Enhance.' : t;
      /* Faces is a step of Best, and only when the photo has some: otherwise the slider does nothing, so it is not shown */
      row.hidden = i.disabled = s[0] === 'face' && (E.tier !== 'best' || !!(d && d.found === 0));
      note.textContent = t;
    });
  }
  function sizesUi() {
    var host = E.W.side.querySelector('[data-k="sizes"]'), lim = LE.enhance.sizes(E.w, E.h);
    host.innerHTML = '';
    [[1, 'Same size'], [2, '2× bigger'], [4, '4× bigger']].forEach(function (d) {
      var l = lim[d[0]], b = document.createElement('button');
      b.type = 'button'; b.className = 'bench-tool is-text'; b.setAttribute('role', 'radio'); b.setAttribute('data-size', d[0]); b.setAttribute('aria-checked', String(E.size === d[0]));
      if (!l.ok) b.setAttribute('aria-disabled', 'true');
      b.innerHTML = '<b>' + d[1] + '</b><small>' + (l.ok ? esc(l.width.toLocaleString('en') + ' × ' + l.height.toLocaleString('en')) : 'Too big here') + '</small>';
      b.onclick = function () { if (!l.ok) { say(l.why, true); return; } E.size = d[0]; sizesUi(); buttons(); };
      host.appendChild(b);
    });
  }
  function tiers() {
    var host = E.W.side.querySelector('[data-k="tiers"]'), s = E.status;
    host.innerHTML = '';
    [['quick', 'Quick', 'For everyday photos. Takes out grain and sharpens, usually in under a minute.'], ['best', 'Best', 'For old, blurry or small photos, and for faces. Fills in finer detail. Takes longer.']].forEach(function (d) {
      var st = s && s[d[0]], off = !!(st && st.state === 'unsupported'), b = document.createElement('button'), line;
      if (!st) line = 'Checking this device…'; else if (off) line = st.why; else line = (st.failed ? (st.crashed ? 'It stopped last time. You can try again. ' : 'Didn\u2019t finish last time. You can try again. ') : '') + (st.experimental ? 'Experimental. It may be slower on this device. ' : '') + (st.state === 'ready' ? 'Ready. Works offline.' : 'Downloads ' + mb(st.downloadBytes) + ' once, then works offline.');
      if (d[0] === 'best' && st && !off && s.faces.state === 'download') line += ' Photos with faces need ' + mb(s.faces.downloadBytes) + ' more, and we ask first.';
      b.type = 'button'; b.className = 'bench-opt'; b.setAttribute('role', 'radio'); b.setAttribute('data-tier', d[0]); b.setAttribute('aria-checked', String(E.tier === d[0]));
      if (off) b.setAttribute('aria-disabled', 'true');
      b.innerHTML = '<i aria-hidden="true"></i><span><b>' + d[1] + '</b><small>' + d[2] + '</small><small class="' + (off ? 'is-off' : '') + '">' + esc(line) + '</small></span>';
      b.onclick = function () { if (off) { say(st.why, true); return; } E.tier = d[0]; E.tierSet = true; tiers(); strengths(); buttons(); };
      host.appendChild(b);
    });
  }
  function buttons() {
    if (!E) return;
    var s = E.status, t = s && LE.enhance.pick(s, E.tier).tier, dl = s && !E.ac && s[t].state === 'download' ? s[t].downloadBytes : 0, go = E.W.side.querySelector('[data-act="enhance"]');
    go.innerHTML = studio().ic('wand') + '<span>' + (E.done ? (fresh() ? 'Enhance again' : 'Enhance with these settings') : 'Enhance photo') + (dl ? '<small>Downloads ' + mb(dl) + ' once</small>' : '') + '</span>';
    go.disabled = !!E.ac || !!(s && s[t].state === 'unsupported');
    var any = !!E.done || E.light > 0;
    ['use', 'download'].forEach(function (id) { var b = E.W.action(id); if (b) b.disabled = !!E.ac || !any; });
  }
  function refresh() {
    var ed = E;
    return LE.enhance.status().then(function (s) {
      if (E !== ed) return;
      ed.status = s;
      if (!ed.tierSet) { ed.tierSet = true; ed.tier = s.best.state === 'ready' && !s.best.failed ? 'best' : 'quick'; }   /* Best when it is already here: nothing big downloads unasked */
      tiers(); strengths(); buttons();
    });
  }

  /* ================================================================ using the result */
  function alpha(cv) {
    var t = document.createElement('canvas'), x, d; t.width = t.height = 64; x = t.getContext('2d', { willReadFrequently: true });
    x.drawImage(cv, 0, 0, 64, 64); d = x.getImageData(0, 0, 64, 64).data;
    for (var i = 3; i < d.length; i += 4) if (d[i] < 250) return true;
    return false;
  }
  function baseName(c) { return String((c.mem[E.src] && c.mem[E.src].meta && c.mem[E.src].meta.name) || 'photo').replace(/\.[^.]+$/, '').replace(/[^\w.-]+/g, '-').slice(0, 60) || 'photo'; }
  function file() {   /* -> { blob, name } of the result at full size */
    var c = studio(), name = baseName(c) + '-enhanced';
    return full().then(function (cv) {
      var see = alpha(cv);
      return LE.toBlob(cv, see ? 'image/png' : 'image/jpeg', see ? undefined : 0.95).then(function (b) { return { blob: b, name: name + (see ? '.png' : '.jpg'), width: cv.width, height: cv.height }; });
    });
  }
  function use() {
    var ed = E, c = studio(), l = ed && c.L(ed.layerId);
    if (!ed || ed.ac) return Promise.resolve(null);
    if (!l || l.src !== ed.src) { say('That photo changed in the design in the meantime. Download your result, or close and start again.', true); return Promise.resolve(null); }
    var W = ed.W, size = ed.done ? ed.done.size : 1, m0 = c.mem[ed.src] && c.mem[ed.src].meta, out;
    W.busy('Saving…', null);
    return file().then(function (f) {
      out = f;
      var up = new File([f.blob], f.name, { type: f.blob.type });
      up._leResized = true;   /* keep it as it is */
      if (m0 && m0.source) up.source = m0.source;   /* a free photo keeps its credit and licence */
      return c.ingest(up);
    }).then(function (meta) {
      if (!c.L(ed.layerId)) throw new Error('That photo is no longer in the design.');
      c.patch(ed.layerId, { src: meta.id });
      var more = '';
      if (size > 1) {   /* a bigger photo only reaches the file when the download is bigger too */
        var scale = Math.min(size, Math.floor(c.maxScale() * 2) / 2);
        if (scale > (c.S.exportOpts.scale || 1)) { c.S.exportOpts.scale = scale; c.lsSet('le-studio-export', c.S.exportOpts); more = ' Downloads are set to ' + scale + '× so the new detail reaches the file.'; }
      }
      W.close({ applied: true, layerId: ed.layerId });
      c.toast('Your photo is enhanced' + (size > 1 ? ', now ' + px(out.width, out.height) : '') + '.' + more, { action: { label: 'Undo', fn: function () { c.cmd('undo'); } } });
      c.renderPanel(true);
      return meta;
    }).catch(function (e) { if (E === ed) { W.busy(null); say((e && e.message) || 'The photo could not be saved.', true); } return null; });
  }
  function download() {
    var ed = E, c = studio();
    ed.W.busy('Saving…', null);
    file().then(function (f) { if (E === ed) ed.W.busy(null); c.download(f.blob, f.name); }).catch(function (e) { if (E === ed) { ed.W.busy(null); say((e && e.message) || 'The photo could not be saved.', true); } });
  }

  /* ================================================================ open */
  var opening = null;
  function open(layerId) {
    if (E) return E.W.done;
    if (opening) return opening;
    opening = start(layerId).then(function (ed) { opening = null; return ed ? ed.W.done : null; }, function (e) { opening = null; throw e; });
    return opening;
  }
  function start(layerId) {
    var c = studio(), l = layerId ? c.L(layerId) : c.targetImage();
    if (!l || l.type !== 'image') return Promise.resolve(null);
    var S = window.LEStudioStock, up = S && typeof S.upgrade === 'function' ? Promise.resolve(S.upgrade(c, l.id, { quiet: true })).catch(function () { return false; }) : Promise.resolve(false);
    return up.then(function () {
      l = c.L(l.id);
      var m = l && c.mem[l.src];
      if (!m || !m.canvas) { c.toast('This photo is still loading. Try again in a moment.'); return null; }
      var rep = LE.enhance.analyse(m.canvas), g = rep.suggest;
      var ed = { layerId: l.id, src: l.src, photo: m.canvas, w: m.canvas.width, h: m.canvas.height, report: rep, light: g.light, clean: g.clean, face: 75, size: LE.enhance.sizes(m.canvas.width, m.canvas.height)[g.size].ok ? g.size : 1,
        tier: 'quick', status: null, done: null, shown: null, full: null, token: 0, ac: null, W: null };
      E = ed;
      ed.touched = false;
      window.LEBench.open({
        title: 'Enhance photo', sub: 'Works offline after the first download. Your photo never leaves your device.', label: 'Enhance photo',
        width: ed.w, height: ed.h,
        paint: function (x) { x.drawImage(ed.shown || ed.photo, 0, 0, ed.w, ed.h); }, before: function (x) { x.drawImage(ed.photo, 0, 0); },
        side: function (el, W) { ed.W = W; side(el); },
        actions: [{ id: 'download', label: 'Download', icon: 'download', fn: download }, { id: 'use', label: 'Use photo', icon: 'check', gold: true, fn: use }],
        dirty: function () { return !!ed.done; },
        closed: function () {
          clearTimeout(ed.timer);
          if (ed.asking) ed.asking();
          if (ed.ac) ed.ac.abort();
          if (E === ed) E = null;
          LE.enhance.unload();
        }
      });
      found(); strengths(); sizesUi(); tiers(); changed();
      say(rep.found.length ? 'Press Enhance to fix it. The light and colour are already fixed: use Before and after to see.' : 'This photo is in good shape. Press Enhance to make it crisper.');
      refresh();
      return ed;
    });
  }

  /* ---------- the Apps page (and ?tool=photo-enhancer) ---------- */
  function render(c, body) {
    var U = P._u || {}, img = c.targetImage(), opts = c.S.panelOpts || {};
    c.S._appTarget = img ? img.id + '|' + img.src : '';
    if (!img || !img.src || !c.mem[img.src] || !c.mem[img.src].canvas) {
      opts.armed = !!opts.start;   /* the next photo opens the editor straight away */
      return U.noImage ? U.noImage(c, body, 'enhance it') : null;
    }
    var n = c.h('<div class="sxu"><div class="sxu-photo"><span class="sxu-thumb"><img alt=""></span><span class="sxu-photo-t"><b></b><small></small></span></div>' +
      '<button type="button" class="btn btn-gold sx-block" data-act="open-enhance">' + c.ic('wand') + '<span>Enhance this photo</span></button>' +
      '<p class="sx-note">Fixes dark, grainy, blurry and small photos, and makes faces clear. Works offline after the first download. Your photo never leaves your device.</p></div>');
    n.querySelector('b').textContent = String((c.mem[img.src].meta || {}).name || img.name || 'Photo').replace(/\.[^.]+$/, '');
    n.querySelector('small').textContent = px(c.mem[img.src].canvas.width, c.mem[img.src].canvas.height);
    c.thumbUrl(img.src).then(function (u) { if (u) n.querySelector('img').src = u; });
    n.querySelector('[data-act="open-enhance"]').onclick = function () { open(img.id); };
    body.appendChild(n);
    var go = opts.armed;
    opts.start = opts.armed = false;
    if (go) setTimeout(function () { if (!E) open(img.id); }, 0);
  }
  P._appRender = P._appRender || {};
  P._appRender.enhance = render;
  (P._cmds = P._cmds || {}).enhancePhoto = function (c) {
    if (c.closePop) c.closePop();
    var img = c.targetImage();
    if (img && c.mem[img.src] && c.mem[img.src].canvas) open(img.id); else c.openPanel('apps', { app: 'enhance', start: true });
  };
  P._hooks = P._hooks || {};
  (P._hooks.select = P._hooks.select || []).push(function (c) {
    if (!c || !c.S || c.S.panel !== 'apps' || (c.S.panelOpts || {}).app !== 'enhance' || c.S.preview || E) return;
    var img = c.targetImage();
    if ((img ? img.id + '|' + img.src : '') !== c.S._appTarget) c.renderPanel(true);
  });

  window.LEStudioEnhance = {
    open: open, run: run, use: use,
    set: function (p) { if (!E) return; ['light', 'clean', 'face', 'size', 'tier'].forEach(function (k) { if (p[k] != null) E[k] = p[k]; }); if (p.tier) E.tierSet = true; strengths(); sizesUi(); tiers(); changed(); },
    result: function () { return E ? full() : Promise.resolve(null); },
    state: function () {
      if (!E) return { open: false };
      var d = E.done;
      return { open: true, busy: !!E.ac, light: E.light, clean: E.clean, face: E.face, size: E.size, tier: E.tier, width: E.w, height: E.h, report: E.report, status: E.status, hasFull: !!E.full,
        done: d && { size: d.size, tier: d.tier, ran: d.ran, model: d.model, at: d.at, found: d.found, faces: d.faces ? d.faces.length : 0, width: d.cleaned && d.cleaned.width, height: d.cleaned && d.cleaned.height } };
    }
  };
})();
