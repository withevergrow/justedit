/* JustEdit studio: Trace to vector (LE.trace traces, le-trace.js; docs/VECTOR.md). The "trace" panel turns the selected
   photo (a logo, a sketch, a signature, any picture) into vector shapes, one per colour, that can be recoloured, combined
   and point-edited like any other shape.
     Opened from: the Trace button on a selected photo's toolbar and the Apps row (both in le-studio-lazy.js and
     le-studio-panels-more.js, so nothing here loads before it is asked for), and the command "trace".
     The panel: a live preview with Compare with photo, four presets, Colours (or Black level), Detail, Smoothness, Corners,
     Remove background colour, the colours found (tap one to change it), Keep or Replace the photo, then
     Add as shapes (one undo step, placed exactly over the photo, grouped and selected) and Download SVG.
   While a slider moves the preview is traced from a small copy of the photo; letting go traces the full one. A newer
   trace always replaces an older one. Nothing is uploaded, fetched or stored.
   Styles: studio-trace.css (prefix trc-). */
(function () {
  'use strict';
  var LE = window.LE;
  var P = window.LEStudioPanels = window.LEStudioPanels || {};
  var CMDS = P._cmds = P._cmds || {};
  if (!LE || !LE.trace || !LE.vector) return;
  var T = LE.trace, V = LE.vector;
  function U() { return P._u || {}; }
  function pk() { return LE.pk || {}; }
  function num(n) { return Number(n).toLocaleString('en'); }
  function plural(n, one, many) { return num(n) + ' ' + (n === 1 ? one : many); }

  var FULL = 1200, DRAFT = 420;
  /* key: which pixels (layer, picture, crop); o: the options; colors: the person's own colour for a layer, by its traced colour */
  var ST = { target: null, key: '', preset: 'logo', o: null, keep: true, full: null, draft: null, photo: null, result: null, resultKey: '', isDraft: false, busy: false, error: '', colors: {}, compare: false, timer: 0, seq: 0 };
  function presetOptions(id) {
    var p = T.presets().filter(function (x) { return x.id === id; })[0] || T.presets()[0];
    return T.options(p.options);
  }
  ST.o = presetOptions('logo');

  /* ---------- the photo ---------- */
  function photoLayer(c) { var l = c.one && c.one(); return l && l.type === 'image' && l.src ? l : null; }
  function targetOf(c) {
    var sel = photoLayer(c);
    if (sel) return sel;
    var l = ST.target && c.L ? c.L(ST.target) : null;
    return l && l.type === 'image' && l.src ? l : null;
  }
  function keyOf(l) { return l.id + '|' + l.src + '|' + JSON.stringify(l.crop || null); }
  function nameOf(c, l) {
    var m = c.mem && c.mem[l.src], n = (m && m.meta && m.meta.name) || l.name || 'photo';
    n = String(n).replace(/\.[a-z0-9]{2,5}$/i, '').replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 40);
    return n || 'photo';
  }
  /* The photo's visible pixels (its crop), at most `long` on the long side. */
  function pixels(c, l, long) {
    var m = c.mem && c.mem[l.src];
    if (!m || !m.canvas) return null;
    var cr = l.crop || { x: 0, y: 0, w: 1, h: 1 }, cw = m.canvas.width, ch = m.canvas.height;
    var sw = Math.max(1, cw * (cr.w || 1)), sh = Math.max(1, ch * (cr.h || 1)), k = Math.min(1, long / Math.max(sw, sh));
    var o = document.createElement('canvas');
    o.width = Math.max(1, Math.round(sw * k)); o.height = Math.max(1, Math.round(sh * k));
    var g = o.getContext('2d', { willReadFrequently: true });
    g.imageSmoothingEnabled = true;
    try { g.imageSmoothingQuality = 'high'; } catch (e) { /* older browsers */ }
    g.drawImage(m.canvas, cw * (cr.x || 0), ch * (cr.y || 0), sw, sh, 0, 0, o.width, o.height);
    return o;
  }
  function load(c, l) {
    var key = keyOf(l);
    if (ST.key === key && ST.full) return true;
    var cv = pixels(c, l, FULL);
    if (!cv) return false;
    T.cancel();
    ST.key = key; ST.target = l.id; ST.photo = cv; ST.result = null; ST.resultKey = ''; ST.error = ''; ST.colors = {}; ST.compare = false; ST.busy = false;
    try {
      ST.full = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height);
      var small = Math.max(cv.width, cv.height) > DRAFT * 1.4 ? pixels(c, l, DRAFT) : null;
      ST.draft = small ? small.getContext('2d').getImageData(0, 0, small.width, small.height) : null;
    } catch (e) { ST.full = null; return false; }
    return true;
  }
  function optKey(draft) { return ST.key + '|' + (draft ? 'd' : 'f') + '|' + JSON.stringify(ST.o); }

  /* ---------- tracing ---------- */
  var view = null;   /* the open panel's nodes: { c, canvas, status, swatches, add, svg, compareBtn } */
  function message(err) {
    if (!err) return '';
    if (err.code === 'small') return 'This photo is too small to trace. Pick one at least 16 pixels wide.';
    if (err.code === 'empty') return err.reason === 'background' ? 'Nothing is left once the background colour is removed. Turn off "Remove background colour" or choose more colours.' : 'There is nothing to trace: this photo is fully see-through.';
    return 'The trace did not work. Try other settings.';
  }
  function run(draft) {
    if (!ST.full) return Promise.resolve(null);
    var useDraft = !!(draft && ST.draft), key = optKey(useDraft), my = ++ST.seq;
    if (ST.result && ST.resultKey === key) { paint(); return Promise.resolve(ST.result); }
    ST.busy = true; ST.error = '';
    paintStatus();
    return T.run(useDraft ? ST.draft : ST.full, Object.assign({}, ST.o, { maxSize: useDraft ? DRAFT : FULL })).then(function (r) {
      if (my !== ST.seq) return null;
      ST.busy = false; ST.result = r; ST.resultKey = key; ST.isDraft = useDraft;
      paint();
      return r;
    }, function (err) {
      if (my !== ST.seq || (err && err.code === 'cancelled')) return null;
      ST.busy = false; ST.result = null; ST.resultKey = ''; ST.error = message(err);
      paint();
      return null;
    });
  }
  function later(draft, ms) {
    clearTimeout(ST.timer);
    ST.timer = setTimeout(function () { run(draft); }, ms == null ? 140 : ms);
  }
  function colorOf(layer) { return ST.colors[layer.color] || layer.color; }

  /* ---------- painting the open panel ---------- */
  function paintStatus() {
    if (!view || !view.status.isConnected) return;
    var r = ST.result, s = view.status;
    if (LE.fb) LE.fb.work(view.canvas, ST.busy);   /* the wave over the preview (docs/FEEDBACK.md) */
    s.classList.toggle('is-error', !!ST.error);
    if (ST.error) s.textContent = ST.error;
    else if (!r) s.textContent = ST.busy ? 'Tracing…' : '';
    else {
      var line = plural(r.layers.length, 'colour', 'colours') + ', ' + plural(r.stats.shapes, 'shape', 'shapes') + ', ' + plural(r.stats.points, 'point', 'points');
      s.textContent = ST.busy ? 'Tracing… ' + line : (ST.isDraft ? 'Quick preview: ' : 'Done: ') + line + (r.stats.reduced && !ST.isDraft ? '. Simplified to stay light to edit.' : '');
    }
    if (view.threshold && r && ST.o.mode === 'bw' && ST.o.threshold == null && r.stats.threshold) view.threshold.set(r.stats.threshold);
    var ok = !!r && !ST.error;
    if (view.add) view.add.disabled = !ok;
    if (view.svg) view.svg.disabled = !ok;
  }
  function paintPreview() {
    if (!view || !view.canvas.isConnected) return;
    var cv = view.canvas, r = ST.result, ph = ST.photo;
    var w = r ? r.width : ph ? ph.width : 4, h = r ? r.height : ph ? ph.height : 3, long = Math.max(w, h), k = Math.min(2, 720 / long);
    var cw = Math.max(1, Math.round(w * k)), chh = Math.max(1, Math.round(h * k));
    if (cv.width !== cw || cv.height !== chh) { cv.width = cw; cv.height = chh; }
    var g = cv.getContext('2d');
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, cw, chh);
    var showPhoto = ST.compare || !r;
    if (showPhoto && ph) { g.imageSmoothingEnabled = true; g.globalAlpha = r || ST.error ? 1 : 0.45; g.drawImage(ph, 0, 0, cw, chh); g.globalAlpha = 1; }
    else if (r) {
      g.setTransform(cw / r.width, 0, 0, chh / r.height, 0, 0);
      r.layers.forEach(function (l) {
        try { g.fillStyle = colorOf(l); g.fill(new Path2D(T.toD(l, 2)), 'evenodd'); } catch (e) { /* a shape the browser cannot draw is skipped */ }
      });
    }
    cv.setAttribute('aria-label', showPhoto ? 'The photo' : 'The traced shapes, ' + (r ? plural(r.layers.length, 'colour', 'colours') : ''));
    if (view.compareBtn) view.compareBtn.setAttribute('aria-pressed', String(!!ST.compare));
  }
  function paintSwatches() {
    if (!view || !view.swatches.isConnected) return;
    var host = view.swatches, r = ST.result, c = view.c;
    host.innerHTML = '';
    if (!r) return;
    r.layers.forEach(function (l, i) {
      var b = c.h('<button type="button" class="trc-sw"><i></i><span></span></button>');
      var col = colorOf(l);
      b.querySelector('i').style.background = col;
      b.querySelector('span').textContent = col.toUpperCase();
      b.setAttribute('data-color', l.color);
      b.setAttribute('aria-label', 'Colour ' + (i + 1) + ', ' + col.toUpperCase() + '. Change it');
      b.title = 'Change this colour';
      b.onclick = function () {
        c.colorPop(b, { value: colorOf(l), onChange: function (v) {
          if (typeof v !== 'string' || !/^#[0-9a-f]{6}$/i.test(v)) return;
          ST.colors[l.color] = v.toLowerCase();
          b.querySelector('i').style.background = v;
          b.querySelector('span').textContent = v.toUpperCase();
          paintPreview();
        } });
      };
      host.appendChild(b);
    });
  }
  function paint() { paintStatus(); paintPreview(); paintSwatches(); }

  /* ---------- the panel ---------- */
  P.trace = {
    title: 'Trace to vector', eyebrow: 'Shapes', select: true,
    render: function (c, body) {
      view = null;
      if (U().needProject && U().needProject(c, body)) return;
      var host = c.h('<div class="trc" data-le-help="trace"></div>');
      body.appendChild(host);
      var l = targetOf(c);
      if (!l || !load(c, l)) { chooser(c, host, !!l); return; }
      editor(c, host, body, l);
    },
    close: function () { clearTimeout(ST.timer); T.cancel(); ST.busy = false; view = null; }
  };

  function chooser(c, host, loading) {
    var box = c.h('<div class="trc-empty"><strong>Choose a photo to trace</strong><p></p></div>');
    box.querySelector('p').textContent = loading ? 'This photo is still loading. Try again in a moment.' : 'A logo, a sketch, a signature or any picture becomes shapes you can recolour. Everything happens on this device.';
    var add = U().btn(c, 'Choose a photo', 'image', 'btn btn-primary trc-choose', function () { c.pickFiles('add'); });
    box.appendChild(add);
    host.appendChild(box);
    var photos = (c.scene.layers() || []).filter(function (x) { return x.type === 'image' && x.src && x.visible !== false; });
    if (!photos.length) return;
    var sec = pk().section(host, { title: 'Photos in this design' });
    var grid = c.h('<div class="trc-photos" role="list"></div>');
    photos.slice(-12).reverse().forEach(function (ph, i) {
      var b = c.h('<button type="button" class="trc-photo" role="listitem"><span class="trc-photo-art"><img alt=""></span><span class="trc-photo-n"></span></button>');
      b.querySelector('.trc-photo-n').textContent = nameOf(c, ph) || 'Photo ' + (i + 1);
      b.setAttribute('data-layer', ph.id);
      b.onclick = function () { c.scene.select([ph.id]); };
      if (c.thumbUrl) c.thumbUrl(ph.src).then(function (u) { if (u && b.isConnected) b.querySelector('img').src = u; }, function () {});
      grid.appendChild(b);
    });
    sec.appendChild(grid);
  }

  function editor(c, host, body, l) {
    var o = ST.o, bw = o.mode === 'bw';
    /* preview */
    var head = c.h('<div class="trc-head"><div class="trc-prev"><canvas role="img" aria-label="The traced shapes"></canvas></div>' +
      '<div class="trc-bar"><p class="trc-status" role="status" aria-live="polite"></p><button type="button" class="btn btn-ghost btn-sm trc-compare" aria-pressed="false"><span>Compare with photo</span></button></div></div>');
    host.appendChild(head);
    var cmp = head.querySelector('.trc-compare');
    cmp.onclick = function () { ST.compare = !ST.compare; paintPreview(); };
    view = { c: c, canvas: head.querySelector('canvas'), status: head.querySelector('.trc-status'), compareBtn: cmp, swatches: null, add: null, svg: null };

    /* presets */
    var s0 = pk().section(host, { title: 'What is it?' });
    pk().chips(s0, T.presets().map(function (p) { return { id: p.id, label: p.name }; }), { value: ST.preset, label: 'Kind of picture', scroll: false, onChange: function (id) {
      if (!id) return;
      ST.preset = id; ST.o = presetOptions(id); ST.colors = {};
      c.renderPanel(true);
    } });
    s0.querySelector('.pk-chips').classList.add('trc-presets');
    [].forEach.call(s0.querySelectorAll('.pk-chip'), function (b) { b.setAttribute('data-preset', b.getAttribute('data-id')); });

    /* settings */
    var s1 = pk().section(host, { title: 'Settings' });
    function slider(key, label, min, max, def, extra) {
      var sl = pk().slider(s1, Object.assign({ label: label, min: min, max: max, step: 1, value: o[key] == null ? def : o[key], reset: def,
        onInput: function (v) { ST.o[key] = v; later(true, 60); },
        onChange: function (v) { ST.o[key] = v; later(false, 60); } }, extra || {}));
      sl.el.setAttribute('data-opt', key);
      return sl;
    }
    var base = presetOptions(ST.preset);
    if (bw) {
      var auto = ST.result && ST.result.stats.threshold ? ST.result.stats.threshold : 128;
      var th = slider('threshold', 'Black level', 1, 254, auto);
      var ab = c.h('<button type="button" class="btn btn-ghost btn-sm trc-auto"><span>Pick the level for me</span></button>');
      ab.onclick = function () { ST.o.threshold = null; run(false).then(function (r) { if (r && r.stats.threshold) th.set(r.stats.threshold); }); };
      s1.appendChild(ab);
      view.threshold = th;
    } else slider('colors', 'Colours', 2, 24, base.colors);
    slider('detail', 'Detail', 0, 100, base.detail);
    slider('smoothness', 'Smoothness', 0, 100, base.smoothness);
    slider('corners', 'Corners', 0, 100, base.corners);
    var tg = c.h('<label class="sx-toggle trc-bg"><span><b>Remove background colour</b><small>Leaves out the colour around the edge, so a logo on white has no white box.</small></span><input type="checkbox"><i aria-hidden="true"></i></label>');
    tg.querySelector('input').checked = !!o.removeBackground;
    tg.querySelector('input').onchange = function () { ST.o.removeBackground = this.checked; later(false, 0); };
    s1.appendChild(tg);

    /* colours found */
    var s2 = pk().section(host, { title: 'Colours', desc: 'Tap a colour to change it before you add the shapes.' });
    var sw = c.h('<div class="trc-sws" role="group" aria-label="Colours found"></div>');
    s2.appendChild(sw);
    view.swatches = sw;

    /* keep or replace */
    var s3 = pk().section(host, { title: 'The photo' });
    pk().seg(s3, [{ id: 'keep', label: 'Keep the photo' }, { id: 'replace', label: 'Replace the photo' }], { value: ST.keep ? 'keep' : 'replace', label: 'What happens to the photo', onChange: function (v) { ST.keep = v !== 'replace'; hint.textContent = keepLine(); } });
    s3.querySelector('.pk-seg').classList.add('trc-keep');
    var hint = c.h('<p class="sx-note trc-keep-note"></p>');
    function keepLine() { return ST.keep ? 'The shapes go on top of the photo. The photo stays where it is.' : 'The photo is taken out and the shapes take its place. Undo brings it back.'; }
    hint.textContent = keepLine();
    s3.appendChild(hint);
    host.appendChild(c.h('<p class="sx-note is-muted trc-privacy">Traced on this device. Your photo is not uploaded.</p>'));

    var f = pk().footer(body, { label: 'Add as shapes', icon: 'check', onClick: function () { addShapes(c); } }, { label: 'Download SVG', onClick: function () { downloadSvg(c); } });
    if (f.primary) f.primary.classList.add('trc-add');
    if (f.secondary) f.secondary.classList.add('trc-svg');
    view.add = f.primary; view.svg = f.secondary;

    paint();
    if (!ST.result || ST.resultKey !== optKey(false)) later(false, 0);
  }

  /* ---------- results ---------- */
  /* A full-quality trace of the current settings (the preview may be the quick one, or still running). */
  function finished() {
    clearTimeout(ST.timer);
    if (ST.result && !ST.busy && ST.resultKey === optKey(false)) return Promise.resolve(ST.result);
    return run(false);
  }
  function recoloured(r) {
    return { width: r.width, height: r.height, stats: r.stats, layers: r.layers.map(function (l) { return { color: colorOf(l), paths: l.paths, area: l.area, points: l.points }; }) };
  }
  function busyButtons(on) { if (view) [view.add, view.svg].forEach(function (b) { if (b) b.disabled = !!on; }); }

  function addShapes(c) {
    var id = ST.target;
    busyButtons(true);
    return finished().then(function (r) {
      busyButtons(false);
      paintStatus();
      var l = id && c.L(id);
      if (!r) { if (!ST.error) c.toast('The trace is not ready yet. Try again in a moment.'); return null; }
      if (!l || l.type !== 'image' || keyOf(l) !== ST.key) { c.toast('That photo changed in the meantime. Select it again to trace it.'); return null; }
      var w = Math.max(1, l.w), h = Math.max(1, l.h), kx = w / r.width, ky = h / r.height, toPage = V.toPage(l), specs = [], name = 'Traced ' + nameOf(c, l);
      r.layers.forEach(function (layer, i) {
        var page = V.map(layer.paths, function (x, y) { return toPage(x * kx, y * ky); }), spec = null;
        for (var places = 2; places >= 0 && !spec; places--) spec = V.toLayer(page, { rotation: l.rotation || 0, places: places });
        if (!spec) return;
        spec.name = r.layers.length > 1 ? name + ', colour ' + (i + 1) : name;
        spec.fill = { type: 'solid', color: colorOf(layer) };
        if (l.opacity != null && l.opacity < 1) spec.opacity = l.opacity;
        specs.push(spec);
      });
      if (!specs.length) { c.toast('There were no shapes to add. Try other settings.'); return null; }
      var keep = ST.keep, made = c.batch(function () {
        var got = c.addLayers(specs, { group: true, name: name });
        if (!keep) c.scene.remove([l.id]);
        var ids = typeof got === 'string' ? [got] : got;
        c.scene.select(ids);
        return ids;
      });
      if (!keep) { ST.target = null; ST.key = ''; ST.full = ST.draft = ST.photo = null; ST.result = null; ST.resultKey = ''; }
      c.toast('Added ' + plural(specs.length, 'shape', 'shapes') + (keep ? ' over the photo.' : ' in place of the photo.'), { action: { label: 'Undo', fn: function () { c.cmd('undo'); } } });
      if (c.S.panel === 'trace') c.renderPanel(true);
      return made;
    });
  }
  function downloadSvg(c) {
    var id = ST.target;
    busyButtons(true);
    return finished().then(function (r) {
      busyButtons(false);
      paintStatus();
      if (!r) { if (!ST.error) c.toast('The trace is not ready yet. Try again in a moment.'); return null; }
      var l = id && c.L(id), svg = T.toSvg(recoloured(r));
      c.download(new Blob([svg], { type: 'image/svg+xml' }), c.safeName('traced ' + (l ? nameOf(c, l) : 'photo')) + '.svg');
      return svg;
    });
  }

  /* c.cmd('trace'): the panel, on the selected photo */
  CMDS.trace = function (c) { (c || window.LEStudio).openPanel('trace'); };
  window.LEStudioTrace = { state: ST, add: addShapes, svg: downloadSvg, run: run, ready: finished };
})();
