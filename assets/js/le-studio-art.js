/* JustEdit studio: "Turn into art" (docs/ART.md). Turns the selected photo into a sketch, a painting or another
   style with the engine in le-art.js (LE.art) and the shared controls in le-art-ui.js (LE.artUI). Loaded on
   first use by le-studio-lazy.js; nothing is uploaded and no model is downloaded.

   It does not destroy the photo. "Use this" draws the art at the photo's full size, keeps it as a new picture and
   patches the layer once: { src: the art, art: { style, strength, ..., orig: the photo } }. One undo takes it
   back. Later, "Edit again" opens the same settings and draws from the photo in art.orig, and "Back to the
   photo" puts art.orig back. The record goes through the scene, project and design-file gates (le-objects.js
   artOf), so it survives a save, a reload, a .jepack and a design file. The art is as large as the photo, so
   its crop, its shape and its cut-out mask all still fit.
   Styles: le-art.css (prefix sart-, the controls art-). */
(function () {
  'use strict';
  var LE = window.LE;
  var P = window.LEStudioPanels = window.LEStudioPanels || {};
  var CMDS = P._cmds = P._cmds || {};
  if (!LE || !LE.art || !LE.artUI) return;
  var A = LE.art;
  function U() { return P._u || {}; }
  function pk() { return LE.pk || {}; }
  var KEYS = ['style', 'strength', 'detail', 'line', 'brush', 'colour', 'paper', 'face', 'seed'];

  /* src: the photo the session reads (art.orig when the layer is art already) */
  var ST = { target: null, src: '', sess: null, opening: null, o: null, group: 'sketch', last: null, busy: false, held: false, seq: 0, ms: 0, error: '' };
  var view = null;

  function photoLayer(c) { var l = c.one && c.one(); return l && l.type === 'image' && l.src && !l.geomap && !l.model3d && !l.redact ? l : null; }
  function targetOf(c) {
    var sel = photoLayer(c);
    if (sel) return sel;
    if (c.sel && c.sel().length) return null;
    var l = ST.target && c.L ? c.L(ST.target) : null;
    return l && l.type === 'image' && l.src && !l.geomap && !l.model3d ? l : null;
  }
  function sourceOf(l) { return l.art && l.art.orig ? l.art.orig : l.src; }
  function recOf(o, orig) { var r = { v: 1, orig: orig }; KEYS.forEach(function (k) { r[k] = o[k]; }); return r; }
  function optsOf(rec) { var o = {}; KEYS.forEach(function (k) { if (rec[k] != null) o[k] = rec[k]; }); return A.options(o); }
  function same(a, b) { return KEYS.every(function (k) { return a[k] === b[k]; }); }
  function nameOf(c, l) {
    var m = c.mem && c.mem[sourceOf(l)], n = (m && m.meta && m.meta.name) || l.name || 'photo';
    return String(n).replace(/\.[a-z0-9]{2,5}$/i, '').replace(/[^\w.-]+/g, '-').slice(0, 60) || 'photo';
  }
  function canvasOf(c, id) {      /* the stored picture, read back if the studio let it go */
    var m = c.mem && c.mem[id];
    if (m && m.canvas) return Promise.resolve(m.canvas);
    if (!LE.project || !LE.project.assetRecord) return Promise.reject(new Error('missing'));
    return LE.project.assetRecord(id).then(function (rec) {
      if (!rec || !rec.blob) throw new Error('missing');
      return createImageBitmap(rec.blob).then(function (bm) {
        var cv = document.createElement('canvas'); cv.width = bm.width; cv.height = bm.height; cv.getContext('2d').drawImage(bm, 0, 0); if (bm.close) bm.close();
        return cv;
      });
    });
  }
  function session(c, id) {
    if (ST.sess && ST.src === id) return Promise.resolve(ST.sess);
    if (ST.opening && ST.opening.id === id) return ST.opening.p;
    drop();
    var p = canvasOf(c, id).then(function (cv) { return A.open(cv); }).then(function (s) {
      if (!ST.opening || ST.opening.id !== id) { s.close(); throw { code: 'cancelled' }; }
      ST.sess = s; ST.src = id; ST.opening = null; ST.pic = null;
      return s;
    }, function (e) { if (ST.opening && ST.opening.id === id) ST.opening = null; throw e; });
    ST.opening = { id: id, p: p };
    return p;
  }
  function drop() { if (ST.sess) ST.sess.close(); ST.sess = null; ST.src = ''; ST.opening = null; ST.last = null; ST.seq++; }

  /* ---------- the panel ---------- */
  P.art = {
    title: 'Turn into art', eyebrow: 'Photo', select: true,
    render: function (c, body, o) {
      view = null;
      if (U().needProject && U().needProject(c, body)) return;
      var host = c.h('<div class="sart" data-le-help="art"></div>');
      body.appendChild(host);
      if (o && o.group && /^(sketch|painting|more)$/.test(o.group) && ST.asked !== o.group) { ST.asked = ST.group = o.group; if (ST.o && styleGroup(ST.o.style) !== o.group) ST.o = null; }
      var l = targetOf(c);
      if (!l) { chooser(c, host); return; }
      editor(c, host, body, l);
    },
    close: function () { if (ST.sess) ST.sess.cancel(); ST.seq++; ST.busy = false; view = null; }
  };
  function styleGroup(id) { var s = A.styles().filter(function (x) { return x.id === id; })[0]; return s ? s.group : 'sketch'; }

  function chooser(c, host) {
    var box = c.h('<div class="sart-empty"><strong>Choose a photo to turn into art</strong><p>A pencil sketch, a watercolour, a cartoon and more, drawn on this device. Your photo is not uploaded.</p></div>');
    box.appendChild(U().btn(c, 'Choose a photo', 'image', 'btn btn-primary sart-choose', function () { c.pickFiles('add'); }));
    host.appendChild(box);
    var photos = (c.scene.layers() || []).filter(function (x) { return x.type === 'image' && x.src && x.visible !== false && !x.geomap && !x.model3d; });
    if (!photos.length) return;
    var sec = pk().section(host, { title: 'Photos in this design' });
    var grid = c.h('<div class="sart-photos" role="list"></div>');
    photos.slice(-12).reverse().forEach(function (ph, i) {
      var b = c.h('<button type="button" class="sart-photo" role="listitem"><span class="sart-photo-art"><img alt=""></span><span class="sart-photo-n"></span></button>');
      b.querySelector('.sart-photo-n').textContent = ph.name || 'Photo ' + (i + 1);
      b.setAttribute('data-layer', ph.id);
      b.onclick = function () { c.scene.select([ph.id]); };
      if (c.thumbUrl) c.thumbUrl(ph.src).then(function (u) { if (u && b.isConnected) b.querySelector('img').src = u; }, function () {});
      grid.appendChild(b);
    });
    sec.appendChild(grid);
  }

  function editor(c, host, body, l) {
    var isArt = !!(l.art && l.art.orig && l.art.orig !== l.src), srcId = sourceOf(l);
    if (ST.target !== l.id || ST.key !== l.id + '|' + srcId || !ST.o) {
      ST.target = l.id; ST.key = l.id + '|' + srcId; ST.last = null;
      ST.o = isArt ? optsOf(l.art) : A.options(ST.o && styleGroup(ST.o.style) === ST.group ? ST.o : { style: A.styles().filter(function (s) { return s.group === ST.group; })[0].id });
      if (isArt) ST.group = styleGroup(ST.o.style);
    }
    var head = c.h('<div class="sart-head"><div class="sart-prev"><canvas role="img" aria-label="Your photo as art"></canvas></div>' +
      '<div class="sart-bar"><p class="sart-status" role="status" aria-live="polite"></p><button type="button" class="btn btn-ghost btn-sm sart-hold" aria-pressed="false"><span>Hold to see the photo</span></button></div></div>');
    host.appendChild(head);
    view = { c: c, layer: l.id, canvas: head.querySelector('canvas'), status: head.querySelector('.sart-status'), hold: head.querySelector('.sart-hold'), use: null, dl: null, ui: null, isArt: isArt };
    var hb = view.hold;
    function hold(on) { if (ST.held === on) return; ST.held = on; hb.setAttribute('aria-pressed', on ? 'true' : 'false'); paint(); }
    hb.addEventListener('pointerdown', function (e) { e.preventDefault(); hold(true); });
    ['pointerup', 'pointercancel', 'pointerleave', 'blur'].forEach(function (ev) { hb.addEventListener(ev, function () { hold(false); }); });
    hb.addEventListener('keydown', function (e) { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); hold(true); } });
    hb.addEventListener('keyup', function () { hold(false); });
    hb.addEventListener('contextmenu', function (e) { e.preventDefault(); });

    if (isArt) {
      var back = c.h('<div class="sart-was"><p class="sart-note">This photo is art now. Change the style below, or go back to the photo as it was.</p><button type="button" class="btn btn-sm sart-back"><span>Back to the photo</span></button></div>');
      back.querySelector('button').onclick = function () { revert(c, l.id); };
      host.appendChild(back);
    }
    var sec = pk().section(host, { title: 'Style' });
    if (ST.tcSrc !== srcId) { ST.tc = {}; ST.tcSrc = srcId; }
    view.ui = LE.artUI.mount(sec, { group: ST.group, value: ST.o, cache: ST.tc, onChange: function (o, live) { ST.o = o; ST.group = styleGroup(o.style); preview(c, live); sync(); } });
    host.appendChild(c.h('<p class="sx-note is-muted sart-privacy">Drawn on this device. Your photo is not uploaded.</p>'));

    var f = pk().footer(body, { label: isArt ? 'Update the art' : 'Use this', icon: 'check', onClick: function () { apply(c); } }, { label: 'Download picture', onClick: function () { download(c); } });
    if (f.primary) f.primary.classList.add('sart-use');
    if (f.secondary) f.secondary.classList.add('sart-dl');
    view.use = f.primary; view.dl = f.secondary;
    sync();

    var my = view;
    status('Getting your photo ready…');
    session(c, srcId).then(function (s) {
      if (view !== my) return;
      my.ui.thumbs(s, true);
      if (ST.last && ST.lastKey === ST.key) { paint(); status(sizeLine()); }
      preview(c, false);
    }, function (e) { if (view === my && !(e && e.code === 'cancelled')) { ST.error = 'This photo could not be read. Select it again, or add it again.'; status(ST.error, true); } });
  }
  function sizeLine() { return ST.sess ? Number(ST.sess.width).toLocaleString('en') + ' × ' + Number(ST.sess.height).toLocaleString('en') + ' px, the size of your photo' : ''; }
  function status(t, err) { if (view) { view.status.textContent = t; view.status.classList.toggle('is-error', !!err); } }
  function sync() {
    if (!view) return;
    var l = view.c.L(view.layer), unchanged = view.isArt && l && l.art && same(optsOf(l.art), ST.o);
    if (view.use) view.use.disabled = ST.busy || !!unchanged;
    if (view.dl) view.dl.disabled = ST.busy;
  }
  function paint() {
    if (!view) return;
    var cv = view.canvas, g;
    if (ST.held && ST.sess && ST.pic) { g = cv.getContext('2d'); g.clearRect(0, 0, cv.width, cv.height); g.drawImage(ST.pic, 0, 0, cv.width, cv.height); return; }
    var im = ST.last; if (!im) return;
    if (cv.width !== im.width || cv.height !== im.height) { cv.width = im.width; cv.height = im.height; }
    cv.getContext('2d').putImageData(im, 0, 0);
  }
  function preview(c, live) {
    if (!ST.sess || !view) return Promise.resolve();
    var my = ++ST.seq, t0 = Date.now(), v = view, phone = c.isPhone && c.isPhone();
    var th = !live && v.ui && v.ui.thumb();
    if (th && !ST.held) { var cv0 = v.canvas, t0c = document.createElement('canvas'); t0c.width = th.width; t0c.height = th.height; t0c.getContext('2d').putImageData(th, 0, 0); if (!ST.last) { cv0.width = th.width * 3; cv0.height = th.height * 3; } cv0.getContext('2d').drawImage(t0c, 0, 0, cv0.width, cv0.height); }
    if (!ST.pic) canvasOf(c, ST.src).then(function (cv) { ST.pic = cv; }, function () {});
    var job = ST.sess.preview(ST.o, { size: phone ? 640 : 760, onRough: function (im) {
      if (my !== ST.seq || view !== v) return;
      var cv = v.canvas, t = document.createElement('canvas'); t.width = im.width; t.height = im.height; t.getContext('2d').putImageData(im, 0, 0);
      if (!ST.last) { cv.width = im.width * 2; cv.height = im.height * 2; }
      if (!ST.held) { var g = cv.getContext('2d'); g.clearRect(0, 0, cv.width, cv.height); g.drawImage(t, 0, 0, cv.width, cv.height); }
    } }).then(function (im) {
      if (my !== ST.seq) return;
      ST.last = im; ST.lastKey = ST.key; ST.ms = Date.now() - t0; ST.error = '';
      if (view === v) { paint(); status(sizeLine()); }
    }, function (e) { if (e && e.code !== 'cancelled' && my === ST.seq && view === v) status('That style did not work on this photo. Try another.', true); });
    if (!live && LE.fb && LE.fb.stale) LE.fb.stale(v.canvas, job);
    return job;
  }

  /* ---------- using it ---------- */
  function full(c, label) {      /* -> Promise of { canvas, alpha } at the photo's own size */
    var s = ST.sess, o = A.options(ST.o);
    if (!s) return Promise.reject(new Error('not ready'));
    ST.busy = true; sync(); status(label);
    var end = function () { ST.busy = false; sync(); status(sizeLine()); };
    return s.render(o, { onProgress: function (p) { if (view) status(label + ' ' + Math.round(p * 100) + '%'); } }).then(function (cv) { end(); return { canvas: cv, o: o }; }, function (e) { end(); throw e; });
  }
  function hasAlpha(cv) {
    try { var t = LE.fit ? LE.fit(cv, 256) : cv, d = t.getContext('2d').getImageData(0, 0, t.width, t.height).data; for (var i = 3; i < d.length; i += 4) if (d[i] < 250) return true; } catch (e) { /* assume opaque */ }
    return false;
  }
  function blobOf(cv, type, q) { return LE.toBlob ? LE.toBlob(cv, type, q) : new Promise(function (res) { cv.toBlob(res, type, q); }); }
  function apply(c) {
    var id = ST.target, l = id && c.L(id);
    if (!l || ST.busy || !ST.sess) return Promise.resolve(null);
    var key = ST.key, orig = sourceOf(l), name = nameOf(c, l);
    var job = full(c, 'Drawing it at full size…').then(function (r) {
      var alpha = hasAlpha(r.canvas), type = alpha ? 'image/png' : 'image/jpeg';
      return blobOf(r.canvas, type, alpha ? undefined : 0.92).then(function (blob) {
        r.canvas.width = r.canvas.height = 1;
        if (!blob) throw new Error('This device ran short of memory. Close other tabs and try again.');
        var file = new File([blob], name + '-' + r.o.style + (alpha ? '.png' : '.jpg'), { type: type });
        file._leResized = true;   /* already the size we want: ingest keeps it as it is */
        var m0 = c.mem[orig] && c.mem[orig].meta;
        if (m0 && m0.source) file.source = m0.source;   /* a free or stock photo keeps its credit and licence */
        return c.ingest(file);
      }).then(function (meta) {
        var now = c.L(id);
        if (!now || now.id + '|' + sourceOf(now) !== key) throw new Error('That photo changed in the meantime. Select it again.');
        c.patch(id, { src: meta.id, art: recOf(r.o, orig) });
        ST.key = id + '|' + orig;
        c.toast('Your photo is art now. The photo itself is kept.', { action: { label: 'Undo', fn: function () { c.cmd('undo'); } } });
        c.renderPanel(true);
        return { ok: true, src: meta.id };
      });
    });
    if (LE.aiWhile) LE.aiWhile(c, id, 'Drawing your art…', job);
    return job.catch(function (e) {
      if (e && e.code === 'cancelled') return null;
      c.toast((e && e.message && !/^not ready/.test(e.message) && e.message) || 'The art could not be made. Try again.');
      return null;
    });
  }
  function revert(c, id) {
    var l = id && c.L(id);
    if (!l || !l.art || !l.art.orig) return false;
    c.patch(id, { src: l.art.orig, art: null });
    c.toast('Back to the photo.', { action: { label: 'Undo', fn: function () { c.cmd('undo'); } } });
    c.renderPanel(true);
    return true;
  }
  function download(c) {
    var l = ST.target && c.L(ST.target);
    if (!l || ST.busy) return Promise.resolve(null);
    var name = nameOf(c, l);
    return full(c, 'Making the picture…').then(function (r) {
      var alpha = hasAlpha(r.canvas);
      return blobOf(r.canvas, alpha ? 'image/png' : 'image/jpeg', alpha ? undefined : 0.92).then(function (b) {
        r.canvas.width = r.canvas.height = 1;
        if (!b) throw new Error('memory');
        c.download(b, name + '-' + r.o.style + (alpha ? '.png' : '.jpg'));
        return b;
      });
    }).catch(function (e) { if (!(e && e.code === 'cancelled')) c.toast('The picture could not be made. Try again.'); return null; });
  }

  /* Follow the selection: tapping another photo while the panel is open shows that photo. */
  (P._hooks = P._hooks || {}).select = P._hooks.select || [];
  P._hooks.select.push(function (c) {
    if (!c || !c.S || c.S.panel !== 'art' || ST.busy) return;
    var l = photoLayer(c);
    if (l && l.id + '|' + sourceOf(l) !== ST.key) c.renderPanel(true);
  });
  CMDS.art = function (c) { c.openPanel('art'); };
  CMDS.artBack = function (c) { var l = photoLayer(c); if (l) revert(c, l.id); };
  window.LEStudioArt = { state: ST, apply: apply, revert: revert, download: download, preview: preview, set: function (o) { ST.o = A.options(o); ST.group = styleGroup(ST.o.style); if (view) { view.ui.set(ST.o); sync(); return preview(view.c, false); } return Promise.resolve(); } };
})();
