/* JustEdit studio: Apps → Upscale. Loaded on demand (module "upscale" in le-studio-lazy.js) when that app opens.
 *
 * Enlarges the selected photo 2× or 4× on this device (assets/js/le-upscale.js):
 *   AI detail   Real-ESRGAN on the graphics card (WebGPU) or the processor (WASM). Downloads about 5 MB once, then offline.
 *   Standard    Lanczos resampling and a light sharpen. No download.
 * The result replaces the layer's pixels (one undo), keeps its framing and edits, and sets downloads to the same scale so
 * the new pixels reach the file; "Download photo" saves the enlarged photo on its own.
 */
(function () {
  'use strict';
  var P = window.LEStudioPanels;
  var LE = window.LE;
  if (!P || !LE) return;
  var U = P._u || {};
  var ST = { factor: 2, method: 'auto', job: null, result: null, status: null, statusAt: 0, forId: '' };

  function h(c, html) { return c.h(html); }
  function note(c, text, cls) { return U.note ? U.note(c, text, cls) : h(c, '<p class="sx-note' + (cls ? ' ' + cls : '') + '">' + c.esc(text) + '</p>'); }
  function mb(bytes) { return bytes >= 1e6 ? Math.round(bytes / 1e5) / 10 + ' MB' : Math.max(1, Math.round(bytes / 1e3)) + ' KB'; }
  function px(w, h2) { return w.toLocaleString('en') + ' × ' + h2.toLocaleString('en') + ' px'; }
  function srcCanvas(c, img) { var m = c.mem[img.src]; return m && m.canvas; }

  function refreshStatus(c) {
    if (!LE.upscale) return Promise.resolve(null);
    return LE.upscale.status().then(function (s) { ST.status = s; ST.statusAt = Date.now(); return s; }, function () { return null; });
  }

  function took(sec) { return sec < 10 ? 'a few seconds' : sec < 60 ? 'about ' + Math.round(sec / 10) * 10 + ' seconds' : 'about ' + Math.round(sec / 60) + ' minute' + (Math.round(sec / 60) === 1 ? '' : 's'); }
  function aiLine(s, w, h2) {
    if (!s) return 'Checking this device…';
    var where = s.ep === 'webgpu' ? 'on the graphics card' : 'on the processor';
    var t = ' This photo takes ' + took(LE.upscale.estimate(w, h2, s.ep)) + '.';
    if (s.ai === 'ready') return 'Ready. Runs offline ' + where + '.' + t;
    if (s.ai === 'download') return 'Downloads ' + mb(s.modelBytes || s.downloadBytes) + ' once from ' + (s.source || 'this site') + (s.engineBytes ? ' (and the ' + mb(s.engineBytes) + ' AI engine from this site)' : '') + ', checks it, then works offline. Runs ' + where + '.' + t;
    return s.reasons[0] || 'Cannot run here.';
  }

  function render(c, body) {
    var img = c.targetImage();
    c.S._appTarget = img ? img.id + '|' + img.src : '';
    if (!img || !img.src || !srcCanvas(c, img)) return U.noImage ? U.noImage(c, body, 'upscale it') : body.appendChild(note(c, 'Select a photo first.'));
    if (ST.forId !== img.id + '|' + img.src) { ST.forId = img.id + '|' + img.src; ST.result = null; ST.error = null; }
    var cv = srcCanvas(c, img), W = cv.width, H = cv.height;
    var lim = LE.upscale.limits(W, H);
    if (!lim[ST.factor].ok && lim[2].ok) ST.factor = 2;
    var root = h(c, '<div class="sxu" data-le-help="upscale-app"></div>');
    body.appendChild(root);

    /* The photo */
    var head = h(c, '<div class="sxu-photo"><span class="sxu-thumb"><img alt=""></span><span class="sxu-photo-t"><b></b><small></small></span></div>');
    head.querySelector('b').textContent = String((c.mem[img.src].meta || {}).name || img.name || 'Photo').replace(/\.[^.]+$/, '');
    head.querySelector('small').textContent = px(W, H) + ' now';
    c.thumbUrl(img.src).then(function (u) { if (u) head.querySelector('img').src = u; });
    root.appendChild(head);

    if (ST.job) { root.appendChild(progressView(c)); return; }
    if (ST.result) { root.appendChild(resultView(c, img)); return; }
    if (ST.error) root.appendChild(warning(c, img));

    /* Size */
    var sz = c.ui.section('Make it');
    var segHost = sz.querySelector('.sx-sec-body');
    var seg = c.ui.seg([['2', '2× bigger'], ['4', '4× bigger']], String(ST.factor), function (v) { ST.factor = +v; c.renderPanel(true); }, 'sxu-seg');
    seg.querySelectorAll('button').forEach(function (b, i) { var f = i ? 4 : 2; b.setAttribute('data-factor', String(f)); if (!lim[f].ok) { b.disabled = true; b.title = lim[f].why; } });
    segHost.appendChild(seg);
    var L = lim[ST.factor];
    segHost.appendChild(h(c, '<p class="sxu-dims" aria-live="polite">' + c.esc(px(L.width, L.height)) + '</p>'));
    [2, 4].forEach(function (f) { if (!lim[f].ok) segHost.appendChild(note(c, f + '×: ' + lim[f].why, 'is-muted')); });
    root.appendChild(sz);

    /* Method */
    var ms = c.ui.section('Method');
    var group = h(c, '<div class="sxu-methods" role="radiogroup" aria-label="Upscale method"></div>');
    var s = ST.status;
    var aiOk = !s || s.ai === 'ready' || s.ai === 'download';
    var aiText = aiLine(s, W, H);
    if (aiOk && s && W * H > LE.upscale.aiMaxPixels(s.ep)) {
      aiOk = false;
      aiText = 'This photo is ' + Math.round(W * H / 1e5) / 10 + ' megapixels. The AI method takes up to ' + LE.upscale.aiMaxPixels(s.ep) / 1e6 + '. Crop it first, or use Standard.';
    }
    /* Larger than the AI method picks on its own here: Standard is selected, and AI is one tap away, marked experimental. */
    var long = !!(aiOk && s && W * H > LE.upscale.aiAutoPixels(s.ep));
    if (long) { aiText = 'Experimental at this size. ' + aiText; if (ST.method === 'auto') ST.method = 'classic'; }
    else if (ST.method === 'ai') ST.method = 'auto';
    if (!aiOk && ST.method !== 'classic') ST.method = 'classic';
    function card(id, title, line, status, disabled, badge) {
      var on = (ST.method === 'auto' ? 'ai' : ST.method) === id;
      var b = h(c, '<button type="button" class="sxu-method" role="radio" data-method="' + id + '" data-le-help="upscale-' + id + '" aria-checked="' + on + '"' + (disabled ? ' aria-disabled="true"' : '') + '>' +
        '<span class="sxu-radio" aria-hidden="true"></span><span class="sxu-m-t"><b>' + c.esc(title) + (badge ? ' <em class="sxu-badge">' + c.esc(badge) + '</em>' : '') + '</b><small>' + c.esc(line) + '</small>' +
        '<span class="sxu-status' + (disabled ? ' is-off' : '') + '">' + c.esc(status) + '</span></span></button>');
      b.onclick = function () { if (disabled) { c.toast(status); return; } ST.method = id === 'ai' ? (long ? 'ai' : 'auto') : 'classic'; c.renderPanel(true); };
      return b;
    }
    group.appendChild(card('ai', 'AI detail', 'Rebuilds fine texture and cleans up blur and JPEG blocks. Best for photos.', aiText, !aiOk, 'Real-ESRGAN'));
    group.appendChild(card('classic', 'Standard', 'Smooth enlargement with a light sharpen. Adds no new detail. Instant, nothing to download.', 'Always available', false, 'Lanczos'));
    ms.querySelector('.sx-sec-body').appendChild(group);
    root.appendChild(ms);

    var go = h(c, '<button type="button" class="btn btn-gold sx-block sxu-go" data-le-help="upscale-run">' + c.ic('upscale') + '<span></span></button>');
    go.querySelector('span').textContent = 'Upscale ' + ST.factor + '×' + (ST.method === 'classic' ? '' : s && s.ai === 'download' ? ' (download ' + mb(s.downloadBytes) + ')' : '');
    go.disabled = !L.ok;
    go.onclick = function () { start(c, img); };
    root.appendChild(go);
    root.appendChild(note(c, 'Runs on this device. Your photo is not uploaded. Text, shapes and stickers need no upscaling: they are redrawn sharp at any download size.', 'is-muted'));
    if (!s || Date.now() - ST.statusAt > 15000) refreshStatus(c).then(function () { if (c.S.panel === 'apps' && (c.S.panelOpts || {}).app === 'upscale' && !ST.job) c.renderPanel(true); });
  }

  function progressView(c) {
    var j = ST.job;
    var n = h(c, '<div class="sxu-progress" aria-live="polite"><p class="sxu-stage"></p><div class="sxu-bar" role="progressbar" aria-valuemin="0" aria-valuemax="100"><i></i></div><p class="sxu-sub"></p></div>');
    var cancel = h(c, '<button type="button" class="btn sx-block sxu-cancel">' + c.ic('x') + '<span>Cancel</span></button>');
    cancel.onclick = function () { if (ST.job && ST.job.ac) ST.job.ac.abort(); };
    if (LE.fb && LE.fb.think) { var orb = document.createElement('span'); orb.style.margin = '0 auto'; LE.fb.think(n.insertBefore(orb, n.firstChild), '', 24); }   /* the thinking orb */
    var wrap = document.createElement('div');
    wrap.appendChild(n); wrap.appendChild(cancel);
    j.paint = function () {
      var p = j.p || {}, f = Math.max(0, Math.min(1, p.fraction || 0));
      var stage = p.stage === 'download' ? 'Downloading the AI model, once only… ' + mb(p.loaded || 0) + ' of ' + mb(p.total || 0)
        : p.stage === 'start' ? 'Starting the AI engine…'
        : p.stage === 'upscale' ? (p.tiles ? 'Adding detail… ' + Math.round(f * 100) + '%' : 'Enlarging… ' + Math.round(f * 100) + '%')
        : 'Getting ready…';
      n.querySelector('.sxu-stage').textContent = stage;
      n.querySelector('.sxu-bar i').style.width = (f * 100).toFixed(1) + '%';
      n.querySelector('.sxu-bar').setAttribute('aria-valuenow', String(Math.round(f * 100)));
      n.querySelector('.sxu-sub').textContent = p.tiles ? 'Part ' + (p.done || 0) + ' of ' + p.tiles + (j.ep ? ' · ' + (j.ep === 'webgpu' ? 'graphics card' : 'processor') : '') : 'Cancel leaves your design as it was.';
    };
    j.paint();
    return wrap;
  }

  /* The run did not finish: what happened, and what to do. Both methods stay where they were. */
  function warning(c, img) {
    var e = ST.error, ai = e.method !== 'classic';
    var w = h(c, '<div class="sxc-alert" role="alert"><strong>' + (ai ? 'AI detail did not finish' : 'The upscale did not finish') + '</strong><p>' + c.esc((e.memory ? (ai ? 'AI detail' : 'It') + ' ran out of memory on this photo.' : e.message) + ' Nothing was changed.') + '</p><div class="sxc-alert-act"></div></div>');
    var act = w.querySelector('.sxc-alert-act'), add = function (label, cls, fn) { var b = h(c, '<button type="button" class="btn btn-sm' + cls + '"><span>' + c.esc(label) + '</span></button>'); b.onclick = fn; act.appendChild(b); };
    add('Try again', '', function () { ST.error = null; start(c, img, e.method); });
    if (ai) add('Use Standard', ' btn-ghost', function () { ST.error = null; start(c, img, 'classic'); });
    add('Cancel', ' btn-ghost', function () { ST.error = null; c.renderPanel(true); });
    return w;
  }
  function start(c, img, how) {
    var method = how || ST.method;
    ST.error = null;
    var cv = srcCanvas(c, img);
    if (!cv) return;
    var ac = new AbortController();
    ST.job = { ac: ac, p: null, layer: img.id, src: img.src, t0: Date.now() };
    /* The working overlay over the photo on the canvas (le-ai-shimmer.js); the panel keeps its progress and Cancel. */
    var shim = LE.aiWorkingLayer ? LE.aiWorkingLayer(c, img.id, { text: 'Enlarging photo', delay: 120 }) : null;
    var unshim = function () { if (shim) shim.stop(); shim = null; };
    c.renderPanel(true);
    LE.upscale.run(cv, { factor: ST.factor, method: method, signal: ac.signal, onProgress: function (p) {
      if (!ST.job) return;
      ST.job.p = p;
      if (shim) { shim.setText(p.stage === 'download' ? 'Downloading ' + mb(p.total || 0) + ', once only' : 'Enlarging photo'); shim.setProgress(p.stage === 'download' ? p.fraction : p.tiles ? (p.done || 0) / p.tiles : null); }
      if (p.stage === 'start') LE.upscale.gpu().then(function (g) { if (ST.job) ST.job.ep = g ? 'webgpu' : 'wasm'; });
      if (ST.job.paint) ST.job.paint();
    } }).then(function (r) {
      if (shim && shim.done) { shim.done(); shim = null; }
      unshim();
      ST.job = null;
      ST.result = { canvas: r.canvas, method: r.method, ep: r.ep, ms: r.ms, note: r.note, aiFailed: r.aiFailed, factor: ST.factor, layer: img.id, src: img.src };
      if (r.note) c.toast(r.note);
      refreshStatus(c);
      c.renderPanel(true);
    }, function (e) {
      unshim();
      ST.job = null;
      if (e && e.code === 'cancelled') c.toast('Cancelled. Nothing changed.');
      else ST.error = { method: method, memory: !!e && e.code === 'memory', message: (e && e.message) || 'It stopped before it finished.' };
      refreshStatus(c).then(function () { c.renderPanel(true); });
    });
  }

  function resultView(c, img) {
    var r = ST.result, cv = r.canvas, before = srcCanvas(c, img);
    var wrap = h(c, '<div class="sxu-result"></div>');
    /* Before / after at the same spot and the same on-screen size: the centre of the photo, enlarged. */
    var cmp = h(c, '<div class="sxu-compare"><figure><canvas aria-hidden="true"></canvas><figcaption>Before</figcaption></figure><figure><canvas aria-hidden="true"></canvas><figcaption>After</figcaption></figure></div>');
    var side = 240, cs = cmp.querySelectorAll('canvas');
    var k = r.factor, sw = Math.min(before.width, Math.round(side / 2)), sh = Math.min(before.height, Math.round(side / 2));
    var sx = Math.max(0, Math.round(before.width / 2 - sw / 2)), sy = Math.max(0, Math.round(before.height / 2 - sh / 2));
    [[before, 1], [cv, k]].forEach(function (pair, i) {
      var canvas = cs[i]; canvas.width = side; canvas.height = Math.round(side * sh / sw);
      var x = canvas.getContext('2d');
      x.imageSmoothingEnabled = i === 1; x.imageSmoothingQuality = 'high';
      x.drawImage(pair[0], sx * pair[1], sy * pair[1], sw * pair[1], sh * pair[1], 0, 0, canvas.width, canvas.height);
    });
    wrap.appendChild(cmp);
    var how = r.method === 'ai' ? 'AI detail on the ' + (r.ep === 'webgpu' ? 'graphics card' : 'processor') : 'Standard (Lanczos)';
    wrap.appendChild(h(c, '<p class="sxu-done"><b>' + c.esc(px(cv.width, cv.height)) + '</b><small>' + c.esc(how + ' · ' + (r.ms / 1000).toFixed(1) + ' s') + '</small></p>'));
    if (r.note) wrap.appendChild(note(c, r.note, 'is-warn'));
    if (r.aiFailed) {
      var re = h(c, '<button type="button" class="btn btn-sm sx-block"><span>Try AI detail again</span></button>');
      re.onclick = function () { ST.result = null; start(c, img); };
      wrap.appendChild(re);
    }
    var use = h(c, '<button type="button" class="btn btn-gold sx-block" data-le-help="upscale-use">' + c.ic('check') + '<span>Use in design</span></button>');
    use.onclick = function () { apply(c, use); };
    var dl = h(c, '<button type="button" class="btn btn-ghost sx-block">' + c.ic('download') + '<span>Download the enlarged photo</span></button>');
    dl.onclick = function () {
      var alpha = hasAlpha(cv);
      LE.toBlob(cv, alpha ? 'image/png' : 'image/jpeg', alpha ? undefined : 0.95).then(function (b) { c.download(b, baseName(c, img) + '-' + r.factor + 'x.' + (alpha ? 'png' : 'jpg')); });
    };
    var again = h(c, '<button type="button" class="btn btn-ghost btn-sm sxu-again">Start over</button>');
    again.onclick = function () { ST.result = null; c.renderPanel(true); };
    wrap.appendChild(use); wrap.appendChild(dl); wrap.appendChild(again);
    return wrap;
  }
  function baseName(c, img) { return String((c.mem[img.src] && c.mem[img.src].meta && c.mem[img.src].meta.name) || 'photo').replace(/\.[^.]+$/, '').replace(/[^\w.-]+/g, '-').slice(0, 60) || 'photo'; }
  function hasAlpha(cv) {
    try { var t = LE.fit ? LE.fit(cv, 256) : cv, d = t.getContext('2d').getImageData(0, 0, t.width, t.height).data; for (var i = 3; i < d.length; i += 4) if (d[i] < 250) return true; } catch (e) { /* assume opaque */ }
    return false;
  }

  function apply(c, btnEl) {
    var r = ST.result;
    var cur = c.L(r.layer);
    if (!cur || cur.src !== r.src) { c.toast('That photo changed in the meantime. Start over to upscale it again.'); ST.result = null; c.renderPanel(true); return; }
    btnEl.disabled = true;
    var alpha = hasAlpha(r.canvas), type = alpha ? 'image/png' : 'image/jpeg';
    var name = baseName(c, cur) + '-' + r.factor + 'x.' + (alpha ? 'png' : 'jpg');
    LE.toBlob(r.canvas, type, alpha ? undefined : 0.95).then(function (blob) {
      var file = new File([blob], name, { type: type });
      file._leResized = true;   /* already the size we want: ingest keeps it as it is */
      var m0 = c.mem[cur.src] && c.mem[cur.src].meta;
      if (m0 && m0.source) file.source = m0.source;   /* a free or stock photo keeps its credit and licence */
      return c.ingest(file);
    }).then(function (meta) {
      var now = c.L(r.layer);
      if (!now) throw new Error('The photo is gone.');
      c.patch(r.layer, { src: meta.id });
      var scale = Math.min(r.factor, Math.floor(c.maxScale() * 2) / 2);
      if (scale > (c.S.exportOpts.scale || 1)) { c.S.exportOpts.scale = scale; c.lsSet('le-studio-export', c.S.exportOpts); }
      ST.result = null;
      c.toast('Upscaled to ' + px(r.canvas.width, r.canvas.height) + '. Downloads are set to ' + scale + '× so the new detail reaches the file.', { action: { label: 'Undo', fn: function () { c.cmd('undo'); } } });
      c.renderPanel(true);
    }).catch(function (e) { btnEl.disabled = false; c.toast((e && e.message) || 'Could not use the result.'); });
  }

  P._appRender = P._appRender || {};
  P._appRender.upscale = render;
  /* Follow the selection: tapping another photo while this app is open shows that photo. */
  (P._hooks = P._hooks || {}).select = P._hooks.select || [];
  P._hooks.select.push(function (c) {
    if (!c || !c.S || c.S.panel !== 'apps' || (c.S.panelOpts || {}).app !== 'upscale' || c.S.preview || ST.job) return;
    var img = c.targetImage();
    if ((img ? img.id + '|' + img.src : '') !== c.S._appTarget) c.renderPanel(true);
  });
  window.LEStudioUpscale = { state: ST, render: render };
})();
