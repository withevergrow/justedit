/* JustEdit: the Remove background editor (lazy; loaded by LEStudioCutout.editor).
 *
 * A full-screen workspace on an off-canvas copy of a photo: the model mask, the subjects found in it (LE.detect),
 * edge controls and a large preview on checkerboard / colours / a photo, with a before-after slider and zoom.
 * Nothing touches the design until Apply ("Add to design" for a photo that is not placed yet); applying is one
 * undo step. The engine is le-cutout-kit.js (ownership, recompose, refine, decontaminate) and le-bgremove.js.
 *
 * window.LEStudioCutoutEditor:
 *   open({ layer: id } | { asset: id, at? }) -> Promise<{ applied, layerId } | null>   (resolves when it closes)
 *   state() -> { open, busy, model, subjects:[{id,label,keep}], bg, zoom, compare, shift, smooth, matte, clean, stage }
 *   set(patch)   same fields as state (bg, compare, zoom, shift, smooth, matte, clean, model) for tests
 *   toggle(subjectId), keepAll(), apply(), cancel(), close()
 */
(function () {
  'use strict';
  var LE = window.LE = window.LE || {};
  var me = (document.currentScript && document.currentScript.src) || location.href;
  var ROOT = new URL('../../', me).href;
  var WORK = 2048;          /* the working size: interactive, and above the canvas brush's 1024 */
  var BGS = [['checker', 'Checkerboard'], ['white', 'White'], ['black', 'Black'], ['green', 'Green'], ['magenta', 'Magenta'], ['custom', 'Colour'], ['photo', 'Photo']];
  var BG_COL = { white: '#FFFFFF', black: '#000000', green: '#00E05A', magenta: '#FF00CC' };
  var LS_BG = 'le-cxe-bg';
  var E = null;   /* the open editor */

  function studio() { return window.LEStudio; }
  function K() { return window.LECutoutKit || (LE.cutoutKit) || null; }
  function lsGet(k, d) { try { var v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } }
  function lsSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* private mode */ } }
  function esc(s) { return String(s).replace(/[&<>"']/g, function (m) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]; }); }
  function mb(n) { return n >= 1e6 ? (n / 1e6).toFixed(n >= 1e7 ? 0 : 1) + ' MB' : Math.max(1, Math.round(n / 1e3)) + ' KB'; }
  function reduced() { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } }
  function canvas(w, h) { var cv = document.createElement('canvas'); cv.width = w; cv.height = h; return cv; }
  function ic(n) { var c = studio(); return c && c.ic ? c.ic(n) : ''; }
  function kit() {
    var k = K();
    if (k) return Promise.resolve(k);
    return LE.lazy(ROOT + 'assets/js/le-cutout-kit.js').then(function () { return K(); });
  }
  function remover() {
    var p = LE.bgRemove ? Promise.resolve() : LE.lazy(ROOT + 'assets/js/le-bgremove.js');
    return p.then(function () {
      if (navigator.gpu && !LE.bgRemovePro) return LE.lazy(ROOT + 'assets/js/le-bgremove-pro.js').catch(function () { /* no pro models here */ });
    }).then(function () { return LE.bgRemove; });
  }
  function detector() { return LE.detect ? Promise.resolve(LE.detect) : LE.lazy(ROOT + 'assets/js/le-detect.js').then(function () { return LE.detect; }); }
  function alphaOf(cv, w, h) {
    var t = canvas(w, h), x = t.getContext('2d', { willReadFrequently: true });
    x.drawImage(cv, 0, 0, w, h);
    var d = x.getImageData(0, 0, w, h).data, n = w * h, a = new Float32Array(n), opaque = true, i;
    for (i = 3; i < d.length; i += 4) if (d[i] < 255) { opaque = false; break; }
    for (i = 0; i < n; i++) a[i] = opaque ? d[i * 4] / 255 : d[i * 4 + 3] / 255;
    return a;
  }

  /* ================================================================ styles */
  var CSS = [
    '.cxe{position:fixed;inset:0;z-index:1200;display:flex;flex-direction:column;background:var(--bg,#F5F5F7);color:var(--ink,#1D1D1F);font:inherit}',
    '.cxe *{box-sizing:border-box}',
    '.cxe-top{display:flex;align-items:center;gap:8px;padding:8px 12px;border-bottom:1px solid var(--line,rgba(60,60,67,.16));background:var(--surface,#fff);min-height:56px}',
    '.cxe-title{font-weight:600;font-size:var(--text-md,1rem);margin:0 auto 0 4px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '.cxe-title small{display:block;font-weight:400;font-size:var(--text-xs,.75rem);color:var(--text-2,var(--muted,#5E5E63))}',
    '.cxe-hint{display:flex;justify-content:space-between;grid-column:1/-1;font-size:var(--text-xs,.75rem);color:var(--muted,#5E5E63)}',
    '.cxe-tip{padding:10px 12px;border-radius:var(--radius-xs,10px);background:var(--warn-soft,rgba(255,159,10,.12));font-size:var(--text-sm,.875rem)}',
    '.cxe-tip p{margin:0 0 8px}.cxe-tip p:last-child{margin:0}',
    '.cxe-tip[hidden],.cxe-ask[hidden]{display:none}',
    '.cxe-acts{display:flex;flex-wrap:wrap;gap:6px}',
    '.cxe-grip{display:none}',
    '.cxe-main{flex:1;display:flex;min-height:0}',
    '.cxe-stagewrap{flex:1;position:relative;min-width:0;display:flex;flex-direction:column}',
    '.cxe-stage{flex:1;position:relative;overflow:hidden;touch-action:none;cursor:grab;outline:none}',
    '.cxe-stage:focus-visible{box-shadow:inset 0 0 0 3px var(--focus-ring,#0369DA)}',
    '.cxe-stage canvas{position:absolute;inset:0;width:100%;height:100%;display:block}',
    '.cxe-stage.is-panning{cursor:grabbing}',
    '.cxe-busy{position:absolute;z-index:4;left:50%;top:50%;transform:translate(-50%,-50%);min-width:240px;max-width:calc(100% - 32px);padding:16px 18px;border-radius:var(--radius-sm,12px);background:var(--surface,#fff);box-shadow:0 10px 40px rgba(0,0,0,.18);text-align:center;font-size:var(--text-sm,.875rem)}',
    '.cxe-busy[hidden]{display:none}',
    '.cxe-bar{height:6px;border-radius:3px;background:var(--fill-2,rgba(120,120,128,.2));overflow:hidden;margin:10px 0 4px}',
    '.cxe-bar i{display:block;height:100%;width:0;background:var(--primary,#0369DA);transition:width .2s}',
    '.cxe-bar.is-ind i{width:35%;animation:cxeInd 1.2s ease-in-out infinite}',
    '@keyframes cxeInd{0%{transform:translateX(-100%)}100%{transform:translateX(300%)}}',
    '.cxe-view{display:flex;align-items:center;gap:6px;padding:8px 12px;flex-wrap:wrap;border-top:1px solid var(--line,rgba(60,60,67,.16));background:var(--surface,#fff)}',
    '.cxe-view .cxe-sp{flex:1}',
    '.cxe-sw{width:44px;height:44px;border-radius:50%;border:0;padding:6px;background-clip:content-box!important;cursor:pointer;position:relative;flex:none;outline:1px solid var(--border,#D2D2D7);outline-offset:-7px}',
    '.cxe-sw[aria-pressed="true"]{outline:2px solid var(--primary,#0369DA);outline-offset:-3px}',
    '.cxe-sw:focus-visible{outline:3px solid var(--focus-ring,#0369DA);outline-offset:-3px}',
    '.cxe-sw[data-bg="checker"]{background:repeating-conic-gradient(#CFCFD4 0 25%,#fff 0 50%) 50%/12px 12px}',
    '.cxe-sw[data-bg="custom"]{background:conic-gradient(red,#ff0,lime,cyan,blue,#f0f,red)}',
    '.cxe-sw[data-bg="photo"]{background:linear-gradient(160deg,#9ec9ff,#3d6b4a 60%,#c7a26b)}',
    '.cxe-sw input{position:absolute;left:0;top:0;opacity:0;width:0;height:0;padding:0;border:0;pointer-events:none;visibility:hidden}',
    '.cxe-zoom{display:inline-flex;align-items:center;border:1px solid var(--border,#D2D2D7);border-radius:999px;overflow:hidden}',
    '.cxe-zoom button{min-width:44px;min-height:44px;border:0;background:none;color:inherit;font:inherit;font-size:var(--text-sm,.875rem);cursor:pointer}',
    '.cxe-zoom button[aria-pressed="true"]{background:var(--selected-bg,#E6F0FB);color:var(--primary,#0369DA);font-weight:600}',
    '.cxe-side{width:340px;flex:none;overflow:auto;background:var(--surface,#fff);border-left:1px solid var(--line,rgba(60,60,67,.16));padding:14px 16px 24px;display:flex;flex-direction:column;gap:18px}',
    '.cxe-sec h3{margin:0 0 8px;font-size:var(--text-xs,.75rem);letter-spacing:.04em;text-transform:uppercase;color:var(--muted,#5E5E63);font-weight:600;display:flex;align-items:center;gap:8px}',
    '.cxe-sec h3 button.btn{margin-left:auto;text-transform:none;letter-spacing:0;min-height:44px;padding:4px 12px;font-size:var(--text-xs,.75rem)}',
    '.cxe-sec h3 button[hidden]{display:none}',
    '.cxe-view [data-act=compare2][aria-pressed=true]{background:var(--selected-bg,#E6F0FB);color:var(--primary,#0369DA);border-color:var(--primary,#0369DA)}',
    '.cxe-note{margin:0;font-size:var(--text-xs,.75rem);color:var(--muted,#5E5E63);line-height:1.45}',
    '.cxe-chips{display:flex;gap:8px;overflow-x:auto;padding:2px 2px 6px;scrollbar-width:thin}',
    '.cxe-chip{flex:none;width:76px;border:1px solid var(--border,#D2D2D7);border-radius:var(--radius-xs,10px);background:var(--surface,#fff);color:inherit;padding:4px;cursor:pointer;font:inherit;text-align:center;position:relative}',
    '.cxe-chip img{display:block;width:66px;height:66px;object-fit:cover;border-radius:6px;background:repeating-conic-gradient(#E3E3E8 0 25%,#fff 0 50%) 50%/10px 10px}',
    '.cxe-chip span{display:block;font-size:11px;line-height:1.2;margin-top:4px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '.cxe-chip b{position:absolute;top:6px;left:6px;min-width:20px;height:20px;border-radius:10px;font-size:11px;line-height:20px;background:var(--primary,#0369DA);color:var(--on-primary,#fff)}',
    '.cxe-chip[aria-pressed="false"]{opacity:.55;border-style:dashed}',
    '.cxe-chip[aria-pressed="false"] b{background:#C62828}',
    '.cxe-chip[aria-pressed="false"] img{filter:grayscale(1)}',
    '.cxe-chip[aria-pressed="true"]{border-color:var(--primary,#0369DA);box-shadow:0 0 0 1px var(--primary,#0369DA)}',
    '.cxe-models{display:flex;flex-direction:column;gap:6px}',
    '.cxe-model{display:flex;align-items:center;gap:10px;min-height:48px;padding:8px 10px;border:1px solid var(--border,#D2D2D7);border-radius:var(--radius-xs,10px);background:var(--surface,#fff);color:inherit;font:inherit;text-align:left;cursor:pointer}',
    '.cxe-model[aria-pressed="true"]{border-color:var(--primary,#0369DA);background:var(--selected-bg,#E6F0FB)}',
    '.cxe-model strong{display:block;font-size:var(--text-sm,.875rem)}',
    '.cxe-model[aria-disabled="true"]{cursor:default;color:var(--muted,#5E5E63);background:transparent}',
    '.cxe-ask .btn{margin:0 8px 8px 0}',
    '.cxe-model em{font-style:normal;font-size:11px;color:var(--muted,#5E5E63)}',
    '.cxe-model .cxe-tag{margin-left:auto;font-size:10px;font-weight:600;padding:2px 7px;border-radius:999px;background:var(--accent-soft,rgba(3,105,218,.1));color:var(--accent,#035FC5);white-space:nowrap}',
    '.cxe-row{display:flex;align-items:center;justify-content:space-between;gap:10px;min-height:44px}',
    '.cxe-row{cursor:pointer;font-size:var(--text-sm,.875rem)}',
    '.cxe-row input[type=checkbox]{width:20px;height:20px;accent-color:var(--primary,#0369DA)}',
    '.cxe-rng{display:grid;grid-template-columns:1fr auto;gap:2px 10px;align-items:center;min-height:44px}',
    '.cxe-rng label{font-size:var(--text-sm,.875rem)}',
    '.cxe-rng output{font-size:var(--text-xs,.75rem);color:var(--muted,#5E5E63);font-variant-numeric:tabular-nums}',
    '.cxe-rng input{grid-column:1/-1;width:100%;accent-color:var(--primary,#0369DA);min-height:28px}',
    '.cxe-tools{display:grid;grid-template-columns:1fr 1fr;gap:6px}',
    '.cxe .btn{min-height:44px}',
    '.cxe-ask{padding:12px;border-radius:var(--radius-xs,10px);background:var(--accent-softer,rgba(3,105,218,.06));font-size:var(--text-sm,.875rem)}',
    '.cxe-ask p{margin:0 0 8px}',
    '.cxe-ask[hidden]{display:none}',
    '.cxe-warn{color:#B3261E}',
    '@media (max-width:767px){',
    ' .cxe-main{flex-direction:column;position:relative;overflow:hidden}',
    /* the settings lie over the bottom of the preview, which keeps that room (less the rounded top); a drag sets the height */
    ' .cxe-stagewrap{flex:1 1 auto;min-height:0;margin-bottom:calc(var(--cxe-sheet-h,36vh) - 16px);padding-bottom:16px}',
    ' .cxe-side{position:absolute;left:0;right:0;bottom:0;z-index:2;height:var(--cxe-sheet-h,36vh);box-sizing:border-box;overscroll-behavior:contain;width:auto;border-left:0;border-top:1px solid var(--line,rgba(60,60,67,.16));border-radius:16px 16px 0 0;box-shadow:0 -8px 24px rgba(0,0,0,.08);padding:6px 16px calc(16px + env(safe-area-inset-bottom))}',
    ' .cxe-grip{display:block;position:sticky;top:-6px;z-index:2;flex:none;height:26px;margin:-6px -16px -14px;background:inherit;cursor:grab;touch-action:none}',
    ' .cxe-grip::before{content:"";display:block;width:36px;height:5px;border-radius:3px;background:var(--fill-2,rgba(120,120,128,.3));margin:0 auto;transform:translateY(9px)}',
    ' .cxe-title small{display:none}',
    /* the name is read whole between Cancel and the blue button: two short lines, not "Remove backgrou..." */
    ' .cxe-title{white-space:normal;font-size:.875rem;line-height:1.2;min-width:0;text-wrap:balance}',
    ' .cxe-top .cxe-hide-sm{display:none}',
    ' .cxe-view{padding:4px 12px;gap:2px;flex-wrap:nowrap;overflow-x:auto;scrollbar-width:none}',
    ' .cxe-view .cxe-sp{flex:0 0 4px}',
    ' .cxe-view>*{flex:none}',
    '}',
    '@media (prefers-reduced-motion:reduce){.cxe-bar i{transition:none}.cxe-bar.is-ind i{animation:none;width:100%;opacity:.5}}'
  ].join('\n');
  function styles() {
    if (document.getElementById('cxe-css')) return;
    var s = document.createElement('style'); s.id = 'cxe-css'; s.textContent = CSS; document.head.appendChild(s);
  }

  /* ================================================================ the mask pipeline (all engine calls) */
  function compute() {
    var k = K(), w = E.w, h = E.h, a;
    if (!E.base) { E.alpha = null; return; }
    a = E.owner && E.subjects.length ? k.recompose(E.base, E.base, E.owner, w, h, null, E.subjects) : new Float32Array(E.base);
    if (E.shift || E.smooth) {
      var r = k.core['cutout.refine']({ f: E.f, w: w, h: h, base: a, rgb: E.rgb }, { matte: false, shift: E.shift, smooth: E.smooth, feather: 0, decontaminate: false });
      if (r) a = r.a;
    }
    E.alpha = a;
    E.clean = E.cleanOn ? k.decontaminate(E.rgb(), a, w, h, Math.max(3, Math.round(Math.max(w, h) * 0.008))) : null;
    var cv = E.cut, x = cv.getContext('2d'), img = x.createImageData(w, h), d = img.data, src = E.clean || E.rgb();
    for (var i = 0, j = 0; i < a.length; i++, j += 4) { d[j] = src[j]; d[j + 1] = src[j + 1]; d[j + 2] = src[j + 2]; d[j + 3] = Math.round(Math.max(0, Math.min(1, a[i])) * 255); }
    x.putImageData(img, 0, 0);
    draw();
  }
  var computeT = 0;
  function recompute(now) {
    clearTimeout(computeT);
    if (now) { compute(); return; }
    computeT = setTimeout(compute, 60);
  }
  function findSubjects() {
    if (!E.base) return Promise.resolve();
    var k = K(), stored = E.stored;
    E.stored = null;
    var p = stored ? Promise.resolve(stored.map(function (s) { return { label: s.label, box: s.box, score: s.score, from: s.from }; }))
      : detector().then(function (D) { return D.analyze(E.photo, { quiet: !E.detOk, confirmed: !!E.detOk }); }).then(function (det) {
        E.det = det; E.detErr = null;
        if (det && det.suggestModel && !E.suggested) { E.suggested = det.suggestModel; paintModels(); }
        return k.candidates(det);
      });
    return p.then(function (cands) {
      if (!E) return;
      var O = k.ownership(E.base, E.w, E.h, cands, 0.002, E.rgb);
      E.owner = O.owner; E.missing = stored ? [] : (O.missing || []);
      E.subjects = O.subjects;
      if (stored) { var by = {}; stored.forEach(function (s) { by[JSON.stringify([s.label, s.box])] = s; }); E.subjects.forEach(function (s) { var o = by[JSON.stringify([s.label, s.box])]; if (o) { s.id = o.id; s.keep = o.keep !== false; } }); }
      E.subjects.rest = true;
      var chosen = E.subjects.map(function (s) { return s.keep; });
      E.subjects.forEach(function (s) { s.keep = true; }); recompute(true);
      E.subjects.forEach(function (s) { s._t = thumb(s); });
      E.subjects.forEach(function (s, i) { s.keep = chosen[i]; });
      recompute(true); paintSubjects(); paintTip();
    }).catch(function (e) { if (E) { E.detErr = e || {}; E.subjects = []; E.owner = null; E.missing = []; paintSubjects(); } });
  }
  /* The object finder needs a download the policy wants asked about (metered network, "ask first"): a button, not a surprise. */
  function findWithDownload() {
    if (!E) return;
    E.detOk = true; E.detErr = null;
    var note = E.root.querySelector('.cxe-subjects .cxe-note'); if (note) note.textContent = 'Finding people and objects…';
    findSubjects();
  }
  /* What the kit's checks say about this cut-out, in plain words, with one button that fixes it when there is one. */
  function tipFor() {
    var k = K(), out = null;
    if (!E || !E.alpha || !k || !k.analyse) return null;
    var people = (E.det && E.det.people && E.det.people.length) || E.subjects.some(function (s) { return s.label === 'person'; });
    if (E.missing && E.missing.length) {
      var n = E.missing.length, alt = altModel();
      return { text: n + (n > 1 ? ' people or animals were' : (E.missing[0].label === 'person' ? ' person was' : ' ' + E.missing[0].label + ' was')) + ' found but not cut out.' + (alt ? ' Try ' + alt.name + '.' : ' Try another model below.'), act: alt ? { label: 'Try ' + alt.name, fn: function () { mark(); runModel(alt.id); } } : null };
    }
    try {
      var M = k.analyse(E.alpha, E.w, E.h, E.photo, { subjects: E.subjects }), S = k.suggestions(M, { id: 'editor', x: 0, y: 0, w: E.w, h: E.h, cutout: { model: E.model, subjects: E.subjects } }, { people: people });
      var top = S.issues.filter(function (q) { return q.severity === 'high' || q.severity === 'medium'; })[0];
      if (!top) return null;
      var alt2 = altModel();
      if (top.issue === 'empty') out = { text: 'Almost nothing was kept.' + (alt2 ? ' Try ' + alt2.name + '.' : ''), act: alt2 ? { label: 'Try ' + alt2.name, fn: function () { mark(); runModel(alt2.id); } } : null };
      else if (top.issue === 'backdrop-kept') out = { text: 'Some background was kept.' + (alt2 ? ' ' + alt2.name + ' may separate it better.' : ' The Colour tool removes it.'), act: alt2 ? { label: 'Try ' + alt2.name, fn: function () { mark(); runModel(alt2.id); } } : null };
      else if (top.issue === 'halo') out = { text: 'A light or dark rim shows around the edge.', act: E.cleanOn && E.shift < 0 ? null : { label: 'Clean the edge', fn: function () { mark(); setEdge(-2, true); } } };
      else if (top.issue === 'islands') out = { text: 'Small loose bits away from the subject were kept. Hints or Brush (Precise tools) remove them.' };
      else if (top.issue === 'holes' || top.issue === 'see-through' || top.issue === 'soft-inside') out = { text: 'Parts of the subject are see-through, so the background shows through them.', act: E.shift > 0 ? null : { label: 'Grow the edge', fn: function () { mark(); setEdge(2, E.cleanOn); } } };
      else if (top.issue === 'hard-edge') out = E.matte ? null : { text: 'Hair edges look cut with scissors.', act: { label: 'Soften hair', fn: function () { mark(); E.matte = true; E.root.querySelector('[data-k="matte"]').checked = true; if (E.model) runModel(E.model, true); } } };
      else if (top.issue === 'model' && alt2) out = { text: alt2.name + ' keeps hair and fine edges better on this device.', act: { label: 'Try ' + alt2.name, fn: function () { mark(); runModel(alt2.id); } } };
    } catch (e) { return null; }
    return out;
  }
  /* The next model to try: the detector's suggestions this device has, then any better one, never the one just used. */
  function altModel() {
    var rows = good(), ids = rows.map(function (r) { return r.m.id; });
    var order = ((E.det && E.det.suggestModels) || []).concat(['ben2', 'birefnet', 'u2net_human_seg-int8', 'u2net-int8', 'u2netp']);
    var people = E.det && E.det.people && E.det.people.length;
    if (!people) order = order.filter(function (id) { return id !== 'u2net_human_seg-int8'; });
    for (var i = 0; i < order.length; i++) if (order[i] !== E.model && ids.indexOf(order[i]) >= 0) { var m = rows[ids.indexOf(order[i])].m; return { id: m.id, name: modelName(m) }; }
    return null;
  }
  function setEdge(shift, clean) {
    E.shift = shift; E.cleanOn = !!clean;
    var R = E.root, si = R.querySelector('[data-k="shift"]'); si.value = shift; si.parentNode.querySelector('output').textContent = (shift > 0 ? '+' : '') + shift + ' px';
    R.querySelector('[data-k="clean"]').checked = E.cleanOn;
    recompute(true); paintTip();
  }
  function paintTip() {
    if (!E) return;
    var host = E.root.querySelector('.cxe-tip'), t = E.ac ? null : tipFor();
    E.tip = t ? t.text : null;
    host.innerHTML = '';
    if (!t) { host.hidden = true; return; }
    host.hidden = false;
    var p = document.createElement('p'); p.textContent = t.text; host.appendChild(p);
    if (t.act) { var b = document.createElement('button'); b.type = 'button'; b.className = 'btn btn-ghost btn-sm'; b.textContent = t.act.label; b.setAttribute('data-act', 'tip'); b.onclick = t.act.fn; var d = document.createElement('p'); d.appendChild(b); host.appendChild(d); }
  }
  function mark() { if (E) E.dirty = true; }
  function touch() { return !!(window.matchMedia && matchMedia('(pointer:coarse)').matches); }

  /* ================================================================ the model */
  function models() {   /* every option, always: what failed before keeps its place, what this browser lacks says why */
    return remover().then(function (bg) {
      var list = bg.models().filter(function (m) { return m.listed !== false; });
      return Promise.all(list.map(function (m) {
        var chk = m.tier === 'pro' && LE.bgRemovePro ? LE.bgRemovePro.check(m.id) : bg.support(m.id);
        return Promise.all([chk.catch(function () { return { status: 'unknown' }; }), bg.isCached(m.id).catch(function () { return false; })])
          .then(function (r) { return { m: m, off: r[0].status === 'unsupported', ok: r[0].status === 'ok' && !r[0].failed, cached: r[1], why: (r[0].reasons || [])[0] || '' }; });
      }));
    });
  }
  function modelName(m) { return m.label || m.name || m.id; }
  /* What is remembered about an option (LE.support): it never hides one, it only stops an automatic pick. */
  function pastOf(id) {
    return LE.bgRemove && LE.bgRemove.past ? LE.bgRemove.past(id) : {};
  }
  function good() { return (E.modelRows || []).filter(function (r) { return r.ok && !pastOf(r.m.id).failed; }); }
  function freeAll() {
    ['bgRemove', 'enhance', 'inpaint', 'upscale', 'maps'].forEach(function (k) { var x = LE[k]; if (x && typeof x.unload === 'function') { try { x.unload(); } catch (e) { /* not loaded */ } } });
  }
  /* o: { again: the person chose this knowing it stopped, maxSide: a smaller working size, instead: what Quick stands in for } */
  function runModel(id, confirmed, o) {
    if (!E) return Promise.resolve();
    o = o || {};
    if (!o.again && pastOf(id).crashed) { failed(LE.bgRemove.model(id), { code: 'crash' }); return Promise.resolve(); }
    return remover().then(function (bg) {
      var m = bg.model(id);
      if (!m) return;
      return bg.isCached(id).then(function (have) {
        if (!have && !confirmed && m.bytes) { askDownload(m); return; }
        E.model = id; paintModels(); hideAsk(); E.trying = { instead: o.instead };
        if (E.ac) E.ac.abort();
        var ac = E.ac = new AbortController(), S = LE.support;
        if (o.again) freeAll();
        var keep = S && S.guard ? function (fn) { return S.guard(m.supportId, fn); } : function (fn) { return fn(); };
        busy('Preparing ' + modelName(m) + '…', 0, true);
        var tipEl = E.root.querySelector('.cxe-tip'); if (tipEl) { tipEl.hidden = true; E.tip = null; }
        return keep(function () { return bg.cutout(E.photo, {
          model: id, signal: ac.signal, matte: E.matte, maxSide: o.maxSide || undefined,
          onProgress: function (p) {
            if (p.total && !p.cached && !p.stage) busy('Downloading ' + modelName(m) + ' · ' + mb(p.loaded || 0) + ' of ' + mb(p.total) + ', once only', p.fraction || (p.loaded / p.total), false);
            else busy(p.stage === 'running' ? 'Finding the subject…' + (m.speed === 'slow' ? ' This can take a minute.' : '') : 'Starting ' + modelName(m) + '…', 0, true);
          }
        }); }).then(function (res) {
          if (!E || ac !== E.ac) return;
          E.ac = null;
          busy(null);
          if (!res || !res.mask) { failed(m, null); return; }
          if (S && S.reportSuccess) S.reportSuccess(m.supportId);
          E.base = alphaOf(res.mask, E.w, E.h);
          E.ran = { model: id, coverage: res.coverage, band: res.band }; E.failed = null; hideAsk();
          (E.modelRows || []).forEach(function (r) { if (r.m.id === id) r.cached = true; }); paintModels();
          status('Cut out with ' + modelName(m) + '.');
          /* never another quality or a smaller size without saying so */
          if (o.instead && o.instead !== id) used(bg.model(o.instead), modelName(m) + ' was used instead of ' + modelName(bg.model(o.instead)) + '.');
          else if (res.retried || o.maxSide) used(m, modelName(m) + ' ran at a smaller size, to fit in this device\u2019s memory.');
          recompute(true);
          return findSubjects();
        });
      });
    }).catch(function (e) {
      if (!E) return;
      E.ac = null; busy(null);
      if (e && (e.name === 'AbortError' || e.code === 'cancelled')) { status('Cancelled. Nothing changed.'); return; }
      failed(LE.bgRemove && LE.bgRemove.model(E.model || '') || { id: E.model, label: E.model }, e);
    });
  }
  /* What was used instead, with the way back beside it. */
  function used(m, text) {
    status(text);
    var a = E.root.querySelector('.cxe-ask'), b = document.createElement('button');
    a.hidden = false; a.innerHTML = '<p>' + esc(text) + '</p>';
    b.type = 'button'; b.className = 'btn btn-sm'; b.textContent = 'Try ' + modelName(m) + ' again'; b.setAttribute('data-act', 'again');
    b.onclick = function () { mark(); runModel(m.id, false, { again: true }); };
    a.appendChild(b);
  }
  /* A run that found nothing or stopped: say it plainly and offer the next model (a finished state, not a spinner). */
  function failed(m, e) {
    var code = e && e.code, name = m ? modelName(m) : 'This model';
    E.failed = { model: m && m.id, code: code || 'no-subject' };
    if (code && code !== 'no-subject') {
      var ran = { memory: name + ' ran out of memory on this photo.', lost: name + ' lost the graphics card before it finished.', timeout: name + ' did not finish in time.', crash: name + ' stopped last time.', background: name + ' stops when this page is not in front.',
        download: name + ' could not be downloaded.', offline: 'You are offline and ' + name + ' is not on this device yet.', quota: 'There is not enough free space on this device for ' + name + '.' }[code] || name + ' stopped before it finished.';
      var smaller = code === 'memory' && e.maxSide ? Math.max(256, Math.round(e.maxSide / 2)) : 0, prior = E.trying && E.trying.instead;
      status(E.base ? 'Your cut-out is as it was.' : 'Pick an option below to start.');
      var box = E.root.querySelector('.cxe-ask'), act = function (label, cls, id, fn) {
        var b = document.createElement('button'); b.type = 'button'; b.className = 'btn btn-sm ' + cls; b.textContent = label; b.setAttribute('data-act', id); b.onclick = fn; box.appendChild(b);
      };
      box.hidden = false;
      box.innerHTML = '<p>' + esc(ran + (code === 'crash' ? ' Try again?' : ' Nothing was changed.') + (smaller ? ' Try again runs it at a smaller working size.' : '')) + '</p>';
      act('Try again', 'btn-gold', 'again', function () { mark(); runModel(m.id, true, { again: true, maxSide: smaller, instead: prior }); });
      if (m && m.id !== 'u2netp') act('Use Quick', 'btn-ghost', 'quick', function () { mark(); runModel('u2netp', true, { again: true, instead: m.id }); });
      act('Cancel', 'btn-ghost', 'dismiss', hideAsk);
      paintModels();
      return;
    }
    var why = code === 'offline' ? 'You are offline and ' + name + ' is not on this device yet.'
      : code === 'quota' ? 'There is not enough free space on this device for ' + name + '.'
      : !e || code === 'no-subject' ? name + ' could not find the subject in this photo.'
      : name + ' stopped before it finished.';
    status(why, true);
    var alt = altModel(), a = E.root.querySelector('.cxe-ask');
    a.hidden = false; a.innerHTML = '<p>' + esc(why) + (alt ? ' Try ' + esc(alt.name) + ' instead.' : ' Try the Precise tools below.') + '</p>';
    if (alt) {
      var b = document.createElement('button'); b.type = 'button'; b.className = 'btn btn-gold btn-sm'; b.textContent = 'Try ' + alt.name; b.setAttribute('data-act', 'retry');
      b.onclick = function () { mark(); runModel(alt.id); };
      a.appendChild(b);
    }
  }

  /* ================================================================ drawing */
  function fitScale() { var r = E.stageEl.getBoundingClientRect(); return Math.min((r.width - 32) / E.w, (r.height - 32) / E.h); }
  function view() {
    var r = E.stageEl.getBoundingClientRect(), fs = fitScale();
    var s = E.zoom === 'fit' ? fs : E.zoom * (E.w > 0 ? E.photo.width / E.w : 1);
    s = Math.max(0.02, s);
    var cx = r.width / 2 + E.pan.x, cy = r.height / 2 + E.pan.y;
    return { s: s, x: cx - E.w * s / 2, y: cy - E.h * s / 2, W: r.width, H: r.height };
  }
  function draw() {
    if (!E || !E.disp) return;
    var cv = E.disp, dpr = Math.min(2, window.devicePixelRatio || 1), r = E.stageEl.getBoundingClientRect();
    var W = Math.max(1, Math.round(r.width * dpr)), H = Math.max(1, Math.round(r.height * dpr));
    if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
    var x = cv.getContext('2d'), v = view();
    x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, W, H);
    x.fillStyle = getComputedStyle(E.root).getPropertyValue('--bg-2') || '#EDEDF0'; x.fillRect(0, 0, W, H);
    x.setTransform(dpr, 0, 0, dpr, 0, 0);
    var px = v.x, py = v.y, pw = E.w * v.s, ph = E.h * v.s;
    x.save(); x.beginPath(); x.rect(px, py, pw, ph); x.clip();
    if (E.bg === 'checker') { x.fillStyle = E.checker || (E.checker = checker(x)); x.fillRect(px, py, pw, ph); }
    else if (E.bg === 'photo' && E.bgPhoto) { var bp = E.bgPhoto, cs = Math.max(pw / bp.width, ph / bp.height); x.drawImage(bp, px + (pw - bp.width * cs) / 2, py + (ph - bp.height * cs) / 2, bp.width * cs, bp.height * cs); }
    else { x.fillStyle = E.bg === 'custom' ? E.custom : (BG_COL[E.bg] || '#FFFFFF'); x.fillRect(px, py, pw, ph); }
    x.imageSmoothingQuality = 'high';
    x.imageSmoothingEnabled = v.s < 1.5;
    var split = E.compare ? px + pw * E.split : px;
    if (E.compare || !E.alpha) {
      x.save(); x.beginPath(); x.rect(px, py, (E.alpha ? split : px + pw) - px, ph); x.clip(); x.drawImage(E.photo, px, py, pw, ph); x.restore();
    }
    if (E.alpha) { x.save(); x.beginPath(); x.rect(split, py, px + pw - split, ph); x.clip(); x.drawImage(E.cut, px, py, pw, ph); x.restore(); }
    x.restore();
    /* subject numbers on the photo (erased ones dashed red) */
    if (E.subjects.length > 1 && E.alpha && !E.compare) {
      x.font = '600 12px system-ui,sans-serif'; x.textBaseline = 'middle'; x.textAlign = 'center';
      E.subjects.forEach(function (s, i) {
        var b = s.box, bx = px + b.x * pw, by = py + b.y * ph, bw = b.w * pw, bh = b.h * ph;
        if (!s.keep || E.hover === s.id) { x.setLineDash(s.keep ? [] : [6, 4]); x.lineWidth = 2; x.strokeStyle = s.keep ? '#0369DA' : '#E53935'; x.strokeRect(bx, by, bw, bh); x.setLineDash([]); }
        var tx = Math.max(px + 12, Math.min(px + pw - 12, bx + 12)), ty = Math.max(py + 12, by + 12);
        x.beginPath(); x.arc(tx, ty, 11, 0, Math.PI * 2); x.fillStyle = s.keep ? '#0369DA' : '#E53935'; x.fill();
        x.fillStyle = '#fff'; x.fillText(String(i + 1), tx, ty + 0.5);
      });
    }
    if (E.compare && E.alpha) {
      x.fillStyle = '#fff'; x.fillRect(split - 1, py, 2, ph);
      x.beginPath(); x.arc(split, py + ph / 2, 16, 0, Math.PI * 2); x.fillStyle = '#fff'; x.shadowColor = 'rgba(0,0,0,.3)'; x.shadowBlur = 8; x.fill(); x.shadowBlur = 0;
      x.strokeStyle = '#1D1D1F'; x.lineWidth = 2; x.beginPath(); x.moveTo(split - 5, py + ph / 2 - 5); x.lineTo(split - 9, py + ph / 2); x.lineTo(split - 5, py + ph / 2 + 5); x.moveTo(split + 5, py + ph / 2 - 5); x.lineTo(split + 9, py + ph / 2); x.lineTo(split + 5, py + ph / 2 + 5); x.stroke();
      x.font = '600 11px system-ui,sans-serif'; x.textAlign = 'left'; x.fillStyle = 'rgba(0,0,0,.6)';
      x.fillRect(px + 8, py + 8, 52, 20); x.fillRect(px + pw - 52, py + 8, 44, 20);
      x.fillStyle = '#fff'; x.textBaseline = 'middle'; x.fillText('Before', px + 14, py + 18); x.fillText('After', px + pw - 46, py + 18);
    }
  }
  function checker(x) {
    var t = canvas(16, 16), c = t.getContext('2d');
    c.fillStyle = '#FFFFFF'; c.fillRect(0, 0, 16, 16); c.fillStyle = '#D7D7DC'; c.fillRect(0, 0, 8, 8); c.fillRect(8, 8, 8, 8);
    return x.createPattern(t, 'repeat');
  }
  /* screen point -> work pixel (or null outside the photo) */
  function toPhoto(cx, cy) {
    var r = E.stageEl.getBoundingClientRect(), v = view(), X = (cx - r.left - v.x) / v.s, Y = (cy - r.top - v.y) / v.s;
    return X < 0 || Y < 0 || X >= E.w || Y >= E.h ? null : [Math.floor(X), Math.floor(Y)];
  }
  function subjectAt(p) {
    if (!p || !E.subjects.length) return null;
    var i = p[1] * E.w + p[0], o = E.owner ? E.owner[i] : 0, hit = null;
    if (o > 0) hit = E.subjects[o - 1] || null;
    if (!hit) {   /* outside the mask (or erased): the smallest box under the point */
      var nx = p[0] / E.w, ny = p[1] / E.h;
      E.subjects.filter(function (s) { return nx >= s.box.x && nx <= s.box.x + s.box.w && ny >= s.box.y && ny <= s.box.y + s.box.h; })
        .forEach(function (s) { if (!hit || s.box.w * s.box.h < hit.box.w * hit.box.h) hit = s; });
    }
    return hit;
  }

  /* ================================================================ interaction on the stage */
  function bindStage() {
    var st = E.stageEl, pts = {}, start = null, pinch = null;
    st.addEventListener('pointerdown', function (e) {
      st.setPointerCapture(e.pointerId);
      pts[e.pointerId] = { x: e.clientX, y: e.clientY };
      var ids = Object.keys(pts);
      if (ids.length === 2) {
        var a = pts[ids[0]], b = pts[ids[1]];
        pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), z: view().s, pan: { x: E.pan.x, y: E.pan.y } }; start = null; return;
      }
      var v = view(), r = st.getBoundingClientRect(), split = v.x + E.w * v.s * E.split;
      start = { x: e.clientX, y: e.clientY, pan: { x: E.pan.x, y: E.pan.y }, moved: false, slider: E.compare && E.alpha && Math.abs(e.clientX - r.left - split) < 28 };
    });
    st.addEventListener('pointermove', function (e) {
      if (pts[e.pointerId]) pts[e.pointerId] = { x: e.clientX, y: e.clientY };
      var ids = Object.keys(pts);
      if (pinch && ids.length === 2) {
        var a = pts[ids[0]], b = pts[ids[1]], d = Math.hypot(a.x - b.x, a.y - b.y);
        setScale(pinch.z * d / Math.max(1, pinch.d)); return;
      }
      if (!start) { var s = subjectAt(toPhoto(e.clientX, e.clientY)); var hv = s ? s.id : null; if (hv !== E.hover) { E.hover = hv; draw(); } return; }
      var dx = e.clientX - start.x, dy = e.clientY - start.y;
      if (Math.abs(dx) + Math.abs(dy) > 4) start.moved = true;
      if (start.slider) { var v = view(), r = st.getBoundingClientRect(); E.split = Math.max(0, Math.min(1, (e.clientX - r.left - v.x) / (E.w * v.s))); draw(); return; }
      if (start.moved) { st.classList.add('is-panning'); E.pan.x = start.pan.x + dx; E.pan.y = start.pan.y + dy; draw(); }
    });
    function end(e) {
      var was = start;
      delete pts[e.pointerId];
      if (Object.keys(pts).length < 2) pinch = null;
      st.classList.remove('is-panning');
      start = null;
      if (e.type === 'pointerup' && was && !was.moved && !was.slider) {
        var s = subjectAt(toPhoto(e.clientX, e.clientY));
        if (s && E.subjects.length > 1) toggle(s.id);
      }
    }
    st.addEventListener('pointerup', end);
    st.addEventListener('pointercancel', end);
    st.addEventListener('pointerleave', function () { if (E.hover) { E.hover = null; draw(); } });
    st.addEventListener('wheel', function (e) { e.preventDefault(); setScale(view().s * Math.exp(-e.deltaY * 0.0015)); }, { passive: false });
    st.addEventListener('keydown', function (e) {
      var step = e.shiftKey ? 80 : 24, k = e.key;
      if (k === '+' || k === '=') setScale(view().s * 1.25);
      else if (k === '-') setScale(view().s / 1.25);
      else if (k === '0') setZoom('fit');
      else if (k === '1') setZoom(1);
      else if (k === 'ArrowLeft') E.pan.x += step; else if (k === 'ArrowRight') E.pan.x -= step;
      else if (k === 'ArrowUp') E.pan.y += step; else if (k === 'ArrowDown') E.pan.y -= step;
      else if (k === 'c' || k === 'C') setCompare(!E.compare);
      else return;
      e.preventDefault(); draw();
    });
  }
  function setScale(s) {   /* free zoom (wheel, pinch): stored as photo-pixel zoom */
    var z = s / (E.photo.width / E.w);
    E.zoom = Math.max(0.05, Math.min(8, z)); paintZoom(); draw();
  }
  function setZoom(z) { E.zoom = z; if (z === 'fit') E.pan = { x: 0, y: 0 }; paintZoom(); draw(); }
  function setCompare(on) { E.compare = !!on; var b = E.root.querySelector('[data-act="compare2"]'); if (b) b.setAttribute('aria-pressed', String(E.compare)); draw(); }

  /* ================================================================ the panel */
  function busy(text, frac, ind) {
    var n = E.root.querySelector('.cxe-busy');
    E.stage = text;
    /* the wave over the part of the photo that is in view (docs/FEEDBACK.md) */
    var ed = E;
    if (text && !ed.wave && LE.aiWorking) ed.wave = LE.aiWorking(ed.stageEl, { delay: 120, before: n, rect: function () {
      if (E !== ed) return null;
      var r = ed.stageEl.getBoundingClientRect(), v = view(), x = Math.max(0, v.x), y = Math.max(0, v.y);
      return { left: r.left + x, top: r.top + y, width: Math.min(r.width, v.x + E.w * v.s) - x, height: Math.min(r.height, v.y + E.h * v.s) - y };
    } });
    else if (!text && ed.wave) { ed.wave.done(); ed.wave = null; }
    if (!text) { n.hidden = true; return; }
    n.hidden = false;
    if (LE.fb && LE.fb.think && !n.querySelector('.cxe-orb')) { var orb = document.createElement('span'); orb.className = 'cxe-orb'; LE.fb.think(n.insertBefore(orb, n.firstChild), '', 24); }
    n.querySelector('[data-act="stop"]').style.display = '';
    n.querySelector('p').textContent = text;
    var bar = n.querySelector('.cxe-bar'); bar.classList.toggle('is-ind', !!ind); bar.querySelector('i').style.width = ind ? '' : Math.round((frac || 0) * 100) + '%';
  }
  function status(t, warn) { var s = E.root.querySelector('.cxe-status'); s.textContent = t; s.classList.toggle('cxe-warn', !!warn); }
  function askDownload(m) {
    var a = E.root.querySelector('.cxe-ask');
    a.hidden = false;
    a.innerHTML = '<p><strong>Download ' + esc(modelName(m)) + '?</strong> ' + mb(m.bytes) + ', once. After that it works offline; your photo never leaves this device.</p>';
    var go = document.createElement('button'); go.type = 'button'; go.className = 'btn btn-gold btn-sm'; go.textContent = 'Download and cut out'; go.setAttribute('data-act', 'download');
    go.onclick = function () { runModel(m.id, true); };
    var no = document.createElement('button'); no.type = 'button'; no.className = 'btn btn-ghost btn-sm'; no.textContent = 'Not now';
    no.onclick = hideAsk;
    a.appendChild(go); a.appendChild(no);
    go.focus();
  }
  function hideAsk() { var a = E && E.root.querySelector('.cxe-ask'); if (a) { a.hidden = true; a.innerHTML = ''; } }
  function paintZoom() {
    E.root.querySelectorAll('.cxe-zoom [data-z]').forEach(function (b) { var z = b.getAttribute('data-z'); b.setAttribute('aria-pressed', String(String(E.zoom) === z)); });
  }
  function paintBg() { E.root.querySelectorAll('.cxe-sw').forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-bg') === E.bg)); }); }
  function paintModels() {
    var host = E.root.querySelector('.cxe-models');
    if (!host || !E.modelRows) return;
    host.innerHTML = '';
    E.modelRows.forEach(function (r) {
      var m = r.m, b = document.createElement('button');
      b.type = 'button'; b.className = 'cxe-model'; b.setAttribute('data-model', m.id); b.setAttribute('aria-pressed', String(E.model === m.id));
      var past = r.off ? {} : pastOf(m.id);
      var hint = r.off ? r.why || 'This browser cannot run it.' : [past.failed ? (past.crashed ? 'It stopped last time. You can try again.' : 'Didn\u2019t finish last time. You can try again.') : '', m.bestFor || m.qualityLabel || '', r.cached ? 'on this device' : (m.bytes ? mb(m.bytes) + ' download' : '')].filter(Boolean).join(' · ');
      b.innerHTML = '<span><strong>' + esc(modelName(m)) + '</strong><em>' + esc(hint) + '</em></span>' + (suggestedHere() === m.id ? '<span class="cxe-tag">Suggested</span>' : (m.tier === 'pro' ? '<span class="cxe-tag">Pro</span>' : ''));
      if (r.off) b.setAttribute('aria-disabled', 'true');
      b.onclick = function () { if (r.off) { status(hint, true); return; } if (E.model !== m.id || !E.base) { mark(); runModel(m.id); } };
      host.appendChild(b);
    });
  }
  /* The detector's pick when this device has it, else its next choice that is here. */
  function suggestedHere() {
    var ids = good().map(function (r) { return r.m.id; }), list = (E.det && E.det.suggestModels) || (E.suggested ? [E.suggested] : []);
    for (var i = 0; i < list.length; i++) if (ids.indexOf(list[i]) >= 0) return list[i];
    return null;
  }
  function thumb(s) {
    var b = s.box, sx = Math.floor(b.x * E.w), sy = Math.floor(b.y * E.h), sw = Math.max(1, Math.ceil(b.w * E.w)), sh = Math.max(1, Math.ceil(b.h * E.h));
    var side = Math.max(sw, sh), t = canvas(132, 132), x = t.getContext('2d'), k = 132 / side;
    x.drawImage(E.alpha ? E.cut : E.photo, sx * (E.alpha ? 1 : E.photo.width / E.w), sy * (E.alpha ? 1 : E.photo.height / E.h), sw * (E.alpha ? 1 : E.photo.width / E.w), sh * (E.alpha ? 1 : E.photo.height / E.h), (132 - sw * k) / 2, (132 - sh * k) / 2, sw * k, sh * k);
    return t.toDataURL('image/png');
  }
  function paintSubjects() {
    var sec = E.root.querySelector('.cxe-subjects'), host = sec.querySelector('.cxe-chips'), note = sec.querySelector('.cxe-note');
    host.innerHTML = '';
    var list = E.subjects || [];
    sec.querySelector('[data-act="keepall"]').hidden = !(list.length > 1 && list.some(function (s) { return !s.keep; }));
    var miss = E.missing && E.missing.length ? ' ' + E.missing.length + ' more found but not in the cut-out.' : '';
    if (E.detErr && E.detErr.code === 'needs-download' && !list.length) {
      note.textContent = 'To choose people and objects one by one, this needs the object finder.';
      var fb = document.createElement('button'); fb.type = 'button'; fb.className = 'btn btn-ghost btn-sm'; fb.setAttribute('data-act', 'find');
      fb.textContent = 'Find people and objects (' + ((LE.detect && LE.detect.downloadMB) || 10) + ' MB)'; fb.onclick = findWithDownload;
      host.hidden = false; host.appendChild(fb); return;
    }
    if (list.length < 2) { note.textContent = (!E.base ? 'Subjects appear after the cut-out.' : list.length ? 'One subject found.' : 'No separate subjects found.') + miss; host.hidden = true; return; }
    host.hidden = false;
    var kept = list.filter(function (s) { return s.keep; }).length;
    note.textContent = kept + ' of ' + list.length + ' kept. ' + (touch() ? 'Tap' : 'Click') + ' one to remove or keep it.' + miss;
    list.forEach(function (s, i) {
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'cxe-chip'; b.setAttribute('data-subject', s.id); b.setAttribute('aria-pressed', String(!!s.keep));
      b.setAttribute('aria-label', (s.keep ? 'Erase ' : 'Keep ') + s.label + ' ' + (i + 1));
      b.innerHTML = '<img alt="" src="' + (s._t || (s._t = thumb(s))) + '"><b>' + (i + 1) + '</b><span>' + esc(s.label.charAt(0).toUpperCase() + s.label.slice(1)) + '</span>';
      b.onclick = function () { toggle(s.id); };
      b.onmouseenter = function () { E.hover = s.id; draw(); };
      b.onmouseleave = function () { E.hover = null; draw(); };
      host.appendChild(b);
    });
  }
  function toggle(id) {
    var s = E.subjects.filter(function (x) { return x.id === id; })[0];
    if (!s) return;
    s.keep = !s.keep; mark();
    paintSubjects();
    var focus = E.root.querySelector('[data-subject="' + id + '"]'); if (focus && document.activeElement && document.activeElement.classList.contains('cxe-chip')) focus.focus();
    recompute(true); paintTip();
  }
  function keepAll() { E.subjects.forEach(function (s) { s.keep = true; }); mark(); paintSubjects(); recompute(true); paintTip(); }

  function build(title) {
    var root = document.createElement('div');
    root.className = 'cxe'; root.setAttribute('role', 'dialog'); root.setAttribute('aria-modal', 'true'); root.setAttribute('aria-label', 'Remove background');
    var sw = BGS.map(function (b) { return '<button type="button" class="cxe-sw" data-bg="' + b[0] + '" aria-label="' + b[1] + ' background" title="' + b[1] + '"' + (BG_COL[b[0]] ? ' style="background:' + BG_COL[b[0]] + '"' : '') + '>' + (b[0] === 'custom' ? '<input type="color" tabindex="-1" aria-hidden="true">' : '') + '</button>'; }).join('');
    root.innerHTML =
      '<header class="cxe-top">' +
        '<button type="button" class="btn btn-ghost btn-sm" data-act="cancel">' + ic('x') + '<span>Cancel</span></button>' +
        '<h2 class="cxe-title">Remove background<small>Runs on this device. Your photo is not uploaded.</small></h2>' +
        '<button type="button" class="btn btn-gold btn-sm" data-act="apply" disabled>' + esc(title) + '</button>' +
      '</header>' +
      '<div class="cxe-main">' +
        '<div class="cxe-stagewrap">' +
          '<div class="cxe-stage" tabindex="0" aria-label="Preview. Drag to pan, scroll or pinch to zoom, click a subject to erase or keep it. Keys: plus, minus, 0 fit, 1 actual size, C compare."><canvas aria-hidden="true"></canvas>' +
            '<div class="cxe-busy" role="status" aria-live="polite" hidden><p></p><div class="cxe-bar"><i></i></div><button type="button" class="btn btn-ghost btn-sm" data-act="stop">Stop</button></div>' +
          '</div>' +
          '<div class="cxe-view" role="toolbar" aria-label="Preview">' + sw +
            '<span class="cxe-sp"></span>' +
            '<button type="button" class="btn btn-ghost btn-sm" data-act="compare2" aria-pressed="false" aria-label="Before and after">' + ic('adjust') + '<span class="cxe-hide-sm">Compare</span></button>' +
            '<span class="cxe-zoom" role="group" aria-label="Zoom"><button type="button" data-z="fit">Fit</button><button type="button" data-z="1">100%</button><button type="button" data-z="4">400%</button></span>' +
          '</div>' +
        '</div>' +
        '<aside class="cxe-side" aria-label="Cut-out settings">' +
          '<div class="cxe-grip" aria-hidden="true"></div>' +
          '<p class="cxe-note cxe-status" aria-live="polite">Getting ready…</p>' +
          '<div class="cxe-ask" hidden></div>' +
          '<div class="cxe-tip" role="status" hidden></div>' +
          '<section class="cxe-sec cxe-subjects"><h3>Subjects <button type="button" class="btn btn-ghost btn-sm" data-act="keepall" hidden>Keep all</button></h3><div class="cxe-chips" role="group" aria-label="Subjects"></div><p class="cxe-note"></p></section>' +
          '<section class="cxe-sec"><h3>Edges</h3>' +
            '<label class="cxe-row" for="cxe-matte"><span>Soft hair edges</span><input type="checkbox" id="cxe-matte" data-k="matte"></label>' +
            '<label class="cxe-row" for="cxe-clean"><span>Clean colour fringes</span><input type="checkbox" id="cxe-clean" data-k="clean"></label>' +
            '<div class="cxe-rng"><label for="cxe-shift">Edge shift</label><output for="cxe-shift">0 px</output><input type="range" id="cxe-shift" data-k="shift" min="-12" max="12" step="1" value="0" aria-describedby="cxe-shift-h"><span class="cxe-hint" id="cxe-shift-h" aria-hidden="true"><span>&larr; Shrink</span><span>Grow &rarr;</span></span></div>' +
            '<div class="cxe-rng"><label for="cxe-smooth">Smooth edge</label><output for="cxe-smooth">0 px</output><input type="range" id="cxe-smooth" data-k="smooth" min="0" max="12" step="1" value="0"></div>' +
          '</section>' +
          '<section class="cxe-sec"><h3>Model</h3><div class="cxe-models"><p class="cxe-note">Checking this device…</p></div></section>' +
          '<section class="cxe-sec"><h3>Precise tools</h3><p class="cxe-note" style="margin-bottom:8px">These save your cut-out to the design first (one undo step), then edit it there.</p>' +
            '<div class="cxe-tools"><button type="button" class="btn btn-ghost btn-sm" data-tool="lasso">Outline</button><button type="button" class="btn btn-ghost btn-sm" data-tool="points">Hints</button><button type="button" class="btn btn-ghost btn-sm" data-tool="color">Colour</button><button type="button" class="btn btn-ghost btn-sm" data-tool="brush">Brush</button><button type="button" class="btn btn-ghost btn-sm" data-tool="box">Box</button><button type="button" class="btn btn-ghost btn-sm" data-tool="crop">Crop</button></div>' +
          '</section>' +
        '</aside>' +
      '</div>';
    return root;
  }
  /* On a phone the settings are a sheet over the bottom of the preview: the grip and the settings drag it (LE.motion.grab,
     le-motion.js) to a peek, a third of the screen, or full; the settings scroll at full. Cancel closes the editor. */
  function dragSide(R) {
    var M = window.LE && LE.motion, side = R.querySelector('.cxe-side'), main = R.querySelector('.cxe-main');
    if (!M || !M.sheet || !M.grab || !window.matchMedia) return;
    var mq = matchMedia('(max-width:767px)'), at = 'half';
    function sizes() {
      var L = main.clientHeight, half = Math.round(innerHeight * 0.36), out = { half: half, full: L - 8 };
      if (half > 190) out.peek = 110;
      return out;
    }
    var drv = M.sheet(side, { root: R, prop: '--cxe-sheet-h', max: function () { return sizes().full; }, onReserve: function () { if (E && E.root === R) draw(); } });
    M.grab({
      sheet: drv, handles: [R.querySelector('.cxe-grip')], host: side, body: side,
      on: function () { return mq.matches; },
      sizes: sizes, at: function () { return at; },
      shown: function () { if (!drv.moving()) drv.forget(); return drv.visible(); },
      go: function (name, fl) { at = name; drv.snap(sizes()[name], { velocity: fl.velocity }); }
    });
  }
  function wire() {
    var R = E.root;
    R.querySelector('[data-act="cancel"]').onclick = cancel;
    R.querySelector('[data-act="apply"]').onclick = function () { apply(); };
        R.querySelector('[data-act="compare2"]').onclick = function () { setCompare(!E.compare); };
    R.querySelector('[data-act="stop"]').onclick = function () { if (E.ac) E.ac.abort(); };
    R.querySelector('[data-act="keepall"]').onclick = keepAll;
    R.querySelectorAll('.cxe-zoom [data-z]').forEach(function (b) { b.onclick = function () { var z = b.getAttribute('data-z'); setZoom(z === 'fit' ? 'fit' : +z); }; });
    R.querySelectorAll('.cxe-sw').forEach(function (b) {
      b.onclick = function () {
        var k = b.getAttribute('data-bg');
        if (k === 'custom') { var inp = b.querySelector('input'); inp.value = E.custom; inp.oninput = function () { E.custom = inp.value; b.style.background = inp.value; draw(); }; inp.click(); }
        if (k === 'photo' && !E.bgPhoto) loadBgPhoto();
        E.bg = k; lsSet(LS_BG, k); paintBg(); draw();
      };
    });
    R.querySelector('[data-k="matte"]').onchange = function (e) { mark(); E.matte = e.target.checked; if (E.model) runModel(E.model, true); };
    R.querySelector('[data-k="clean"]').onchange = function (e) { mark(); E.cleanOn = e.target.checked; recompute(true); paintTip(); };
    ['shift', 'smooth'].forEach(function (k) {
      var inp = R.querySelector('[data-k="' + k + '"]'), out = inp.parentNode.querySelector('output');
      inp.onchange = function () { paintTip(); };
      inp.oninput = function () { mark(); E[k] = +inp.value; out.textContent = (k === 'shift' && E[k] > 0 ? '+' : '') + E[k] + ' px'; recompute(); };
    });
    R.querySelectorAll('[data-tool]').forEach(function (b) { b.onclick = function () { apply({ tools: true }).then(function (r) { if (r && r.layerId) openTools(r.layerId, b.getAttribute('data-tool')); }); }; });
    R.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); cancel(); return; }
      if (e.key === 'Tab') {   /* keep focus inside */
        var f = Array.prototype.filter.call(R.querySelectorAll('button:not([disabled]),input:not([tabindex="-1"]),[tabindex="0"]'), function (n) { return n.offsetParent !== null; });
        if (!f.length) return;
        if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
        else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
      }
    });
    E.onResize = function () { draw(); };
    window.addEventListener('resize', E.onResize);
    dragSide(R);
    /* the studio's own shortcuts stay off while the editor is open; Escape cancels */
    E.onKey = function (e) { if (!E || !E.root.contains(e.target) && e.target !== document.body) return; if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); cancel(); return; } if (!E.root.contains(e.target)) e.stopPropagation(); };
    document.addEventListener('keydown', E.onKey, true);
  }
  function loadBgPhoto() {
    var url = ROOT + 'assets/photos/stock/campaign-drinks/campaign-drinks-12.webp';
    var img = new Image(); img.decoding = 'async';
    img.onload = function () { if (E) { E.bgPhoto = img; draw(); } };
    img.src = url;
  }
  function openTools(layerId, tool) {
    var need = window.LEStudioCutoutTools ? Promise.resolve() : LE.lazy(ROOT + 'assets/js/le-studio-cutout-tools.js');
    need.then(function () {
      if (tool === 'crop') { var c = studio(); if (c && c.cmd) c.cmd('crop'); return; }
      return window.LEStudioCutoutTools.open(layerId, tool === 'lasso' ? 'lasso' : tool);
    });
  }

  /* ================================================================ apply / close */
  function maskCanvas(a) { return K().planeCanvas(a, E.w, E.h); }
  function apply(ao) {
    ao = ao || {};
    if (!E || !E.alpha) return Promise.resolve(null);
    var c = studio(), C = window.LEStudioCutout, ed = E, k = K();
    ed.root.querySelector('[data-act="apply"]').disabled = true;
    busy('Applying…', 0, true);
    var sub = ed.subjects.length ? ed.subjects : null;
    var jobs = [C.storeMask(maskCanvas(ed.alpha)), sub ? C.storeMask(maskCanvas(ed.base)) : Promise.resolve(null)];
    var photoP = Promise.resolve(null);
    if (ed.clean) {
      var cv = canvas(ed.w, ed.h); cv.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(ed.clean), ed.w, ed.h), 0, 0);
      photoP = new Promise(function (res) { cv.toBlob(res, 'image/png'); }).then(function (blob) { return LE.project.putAsset({ blob: blob, name: 'photo-decontaminated.png', type: 'image/png', width: cv.width, height: cv.height }); }).then(function (meta) {
        c.mem[meta.id] = { meta: meta, canvas: cv }; c.scene.addAsset(meta.id, cv); if (c.S.project) c.S.project.assets[meta.id] = meta;
        return meta.id;
      });
    }
    jobs.push(photoP);
    return Promise.all(jobs).then(function (ids) {
      var old = ed.layerId && c.L(ed.layerId) ? c.L(ed.layerId).cutout || {} : {};
      var cut = Object.assign({ asset: '', enabled: true, model: 'manual', feather: 0, refine: 'none', version: 1, outline: null }, old,
        { asset: ids[0], enabled: true, model: (ed.ran && ed.ran.model) || old.model || 'manual', refine: 'guided' });
      if (sub) { cut.base = ids[1]; cut.subjects = sub.map(function (s) { return { id: s.id, label: s.label, box: s.box, area: s.area, score: s.score, from: s.from, keep: s.keep !== false }; }); cut.rest = true; }
      else { delete cut.base; delete cut.subjects; delete cut.rest; }
      var id = ed.layerId;
      if (id) {
        var patch = { cutout: cut };
        if (ids[2]) { patch.src = ids[2]; patch.crop = c.L(id).crop; }
        c.patch(id, patch);
      } else {
        id = place(c, ids[2] || ed.asset, cut, ed.at);
      }
      if (c.markDirty) c.markDirty();
      close({ applied: true, layerId: id });
      if (ao.tools) c.toast('Cut-out saved to the design. The tools below edit it there.');
      else if (ed.layerId && c.scene.cutBarNote && c.scene.cutBarNote()) { /* the cut-out bar says it (le-studio-lazy.js) */ }
      else c.toast(ed.layerId ? 'Background removed' : 'Added to the design', { action: { label: 'Undo', fn: function () { c.scene.undo(); } } });
      void k;
      return { applied: true, layerId: id };
    }).catch(function (e) {
      if (!E) return null;
      busy(null); ed.root.querySelector('[data-act="apply"]').disabled = false;
      status('Could not apply: ' + String((e && e.message) || e).slice(0, 120), true);
      return null;
    });
  }
  /* A photo that is not on the design yet: added with its cut-out in one step (one undo). */
  function place(c, assetId, cut, at) {
    var m = c.mem[assetId], d = c.doc();
    var s = Math.min(d.width * 0.62 / m.canvas.width, d.height * 0.62 / m.canvas.height), w = m.canvas.width * s, h = m.canvas.height * s;
    var x = at ? at.x - w / 2 : (d.width - w) / 2, y = at ? at.y - h / 2 : (d.height - h) / 2;
    if (c.scene.setTool) c.scene.setTool('select');
    var nid = c.scene.add({ type: 'image', src: assetId, x: x, y: y, w: w, h: h, name: ((m.meta && m.meta.name) || 'Photo').replace(/\.[^.]+$/, '').slice(0, 40), cutout: cut });
    if (nid && c.scene.select) c.scene.select([nid]);
    return nid;
  }
  /* Cancel with choices made: ask once, inside the editor, before throwing them away. */
  function cancel(force) {
    if (!E) return;
    if (force === true || !E.dirty || E.confirming) { close(null); return; }
    E.confirming = true;
    var a = E.root.querySelector('.cxe-ask');
    a.hidden = false; a.innerHTML = '<p><strong>Discard your changes?</strong> The design stays as it was.</p>';
    var acts = document.createElement('div'); acts.className = 'cxe-acts';
    var keep = document.createElement('button'); keep.type = 'button'; keep.className = 'btn btn-ghost btn-sm'; keep.textContent = 'Keep editing'; keep.setAttribute('data-act', 'keep-editing');
    keep.onclick = function () { E.confirming = false; hideAsk(); var st = E.root.querySelector('.cxe-stage'); if (st) st.focus(); };
    var drop = document.createElement('button'); drop.type = 'button'; drop.className = 'btn btn-ghost btn-sm'; drop.textContent = 'Discard'; drop.setAttribute('data-act', 'discard');
    drop.onclick = function () { close(null); };
    acts.appendChild(keep); acts.appendChild(drop); a.appendChild(acts);
    keep.focus();
  }
  function close(result) {
    if (!E) return;
    var ed = E; E = null;
    clearTimeout(computeT);
    if (ed.ac) ed.ac.abort();
    if (ed.wave) ed.wave.stop();
    window.removeEventListener('resize', ed.onResize);
    document.removeEventListener('keydown', ed.onKey, true);
    ed.root.remove();
    document.documentElement.style.overflow = ed.overflow || '';
    /* the object finder's worker holds about 10 MB of model: let it go with the editor */
    if (LE.detect && LE.detect.unload) { try { LE.detect.unload(); } catch (e0) { /* already gone */ } }
    /* focus back where it came from; that button may have been re-drawn, so find its replacement by class */
    var ret = ed.ret && ed.ret.isConnected ? ed.ret : (ed.retSel && document.querySelector(ed.retSel)) || null;
    if (ret && ret.focus) try { ret.focus(); } catch (e) { /* gone */ }
    ed.resolve(result);
  }

  /* ================================================================ open */
  function open(o) {
    o = o || {};
    if (E) close(null);
    var c = studio();
    if (!c) return Promise.resolve(null);
    var l = o.layer ? c.L(o.layer) : null;
    var assetId = l ? l.src : o.asset;
    var mem = assetId && c.mem[assetId];
    if (!mem || !mem.canvas) { c.toast('This photo is still loading.'); return Promise.resolve(null); }
    styles();
    return kit().then(function (k) {
      return new Promise(function (resolve) {
        var photo = mem.canvas, s = Math.min(1, WORK / Math.max(photo.width, photo.height));
        var w = Math.max(1, Math.round(photo.width * s)), h = Math.max(1, Math.round(photo.height * s));
        var rgbC = null;
        E = {
          resolve: resolve, layerId: l ? l.id : null, asset: assetId, at: o.at || null, photo: photo, w: w, h: h,
          f: k.frameOf({ x: 0, y: 0, w: w, h: h }), rgb: function () { if (!rgbC) { var t = canvas(w, h), x = t.getContext('2d', { willReadFrequently: true }); x.drawImage(photo, 0, 0, w, h); rgbC = x.getImageData(0, 0, w, h).data; } return rgbC; },
          base: null, alpha: null, owner: null, subjects: [], model: null, suggested: null, matte: lsGet('le-cutout-matte', true) !== false, cleanOn: false, clean: null,
          shift: 0, smooth: 0, bg: lsGet(LS_BG, 'checker'), custom: '#2F6BFF', zoom: 'fit', pan: { x: 0, y: 0 }, compare: false, split: 0.5, hover: null,
          cut: canvas(w, h), ret: o.ret || document.activeElement, retSel: o.retSel || (document.activeElement && document.activeElement.classList && document.activeElement.classList.contains('sxc-editor') ? '.sxc-editor' : null), overflow: document.documentElement.style.overflow, matteUser: lsGet('le-cutout-matte', null) != null
        };
        if (E.bg === 'photo') loadBgPhoto();
        E.root = build(l ? 'Apply' : 'Add to design');
        document.body.appendChild(E.root);
        document.documentElement.style.overflow = 'hidden';
        E.stageEl = E.root.querySelector('.cxe-stage'); E.disp = E.stageEl.querySelector('canvas');
        E.root.querySelector('[data-k="matte"]').checked = E.matte;
        wire(); bindStage(); paintBg(); paintZoom(); paintSubjects();
        requestAnimationFrame(draw);
        E.stageEl.focus({ preventScroll: true });
        var ed = E;
        /* An existing cut-out is the starting point (with its stored subjects); otherwise the suggested model runs. */
        var cut = l && l.cutout && l.cutout.asset ? l.cutout : null;
        var start = cut ? Promise.resolve(c.mem[cut.base || cut.asset] || null).then(function (mm) {
          if (!mm || !mm.canvas) return false;
          ed.base = alphaOf(mm.canvas, w, h);
          ed.model = cut.model && cut.model !== 'manual' ? cut.model : null;
          ed.ran = { model: cut.model };
          ed.stored = cut.base && Array.isArray(cut.subjects) && cut.subjects.length ? cut.subjects : null;
          status('Your cut-out. Tap a subject to erase or keep it, or pick another model.');
          recompute(true);
          return findSubjects().then(function () { return true; });
        }) : Promise.resolve(false);
        start.then(function (had) {
          if (E !== ed) return;
          return models().then(function (rows) {
            if (E !== ed) return;
            ed.modelRows = rows;
            var pick = function () {
              if (had) { paintModels(); return; }
              /* Soft hair edges only where there is hair: people; a product or scene gets a crisp edge (not saved as a preference). */
              if (ed.det && ed.det.kind && ['portrait', 'group', 'mixed', 'animal'].indexOf(ed.det.kind) < 0) { ed.matte = false; ed.root.querySelector('[data-k="matte"]').checked = false; }
              var bg = LE.bgRemove, free = good(), cached = free.filter(function (r) { return r.cached; }).map(function (r) { return r.m.id; });
              var has = function (x) { return x && free.some(function (r) { return r.m.id === x; }); };
              var want = has(ed.suggested) ? ed.suggested : null, rec = null;
              try { rec = bg.recommend({ people: !!(ed.det && ed.det.people && ed.det.people.length), cached: cached }); } catch (e) { rec = null; }
              var id = want && cached.indexOf(want) >= 0 ? want : (cached.indexOf(rec) >= 0 ? rec : cached[0] || (has(rec) ? rec : free[0] ? free[0].m.id : 'u2netp'));
              if (want && want !== id) status('Suggested for this photo: ' + modelName(bg.model(want)) + '. Starting with one already on this device; pick it below to download it.');
              paintModels();
              if (ed.wave) { ed.wave.stop(); ed.wave = null; }
              busy(null);
              if (id && !pastOf(id).failed) runModel(id, cached.indexOf(id) >= 0 || ((bg.model(id) || {}).bytes || 0) < 12e6);
              else if (id) status('Pick an option below to start.');
            };
            /* ask the detector first, quickly, so the suggestion can steer the first run */
            if (had) return pick();
            busy('Looking at your photo…', 0, true);
            ed.root.querySelector('[data-act="stop"]').style.display = 'none';   /* nothing to stop yet */
            return Promise.race([detector().then(function (D) { return D.analyze(ed.photo, { quiet: true }); }).then(function (det) { ed.det = det; ed.suggested = det && det.suggestModel; }).catch(function (e) { ed.detErr = e || {}; }),
              new Promise(function (r) { setTimeout(r, 6000); })]).then(function () { if (E === ed) pick(); });
          });
        }).catch(function (e) { if (E === ed) status('The background remover could not load: ' + String((e && e.message) || e).slice(0, 100), true); });
        var obs = new MutationObserver(function () { var b = ed.root.querySelector('[data-act="apply"]'); if (b) b.disabled = !ed.alpha; });
        obs.observe(ed.root.querySelector('.cxe-status'), { childList: true, characterData: true, subtree: true });
      });
    });
  }

  window.LEStudioCutoutEditor = {
    open: open,
    state: function () {
      if (!E) return { open: false };
      return { open: true, busy: !!E.ac, stage: E.stage || null, layerId: E.layerId, asset: E.asset, model: E.model, suggested: E.suggested, kind: E.det ? E.det.kind : null, ready: !!E.alpha,
        failed: E.failed || null, done: !E.ac && (!!E.alpha || !!E.failed), tip: E.tip || null, dirty: !!E.dirty, confirming: !!E.confirming, missing: (E.missing || []).length, detector: E.detErr ? (E.detErr.code || 'error') : E.det ? 'ok' : null,
        subjects: E.subjects.map(function (s) { return { id: s.id, label: s.label, keep: !!s.keep, box: s.box }; }), bg: E.bg, zoom: E.zoom, compare: E.compare, shift: E.shift, smooth: E.smooth, matte: E.matte, clean: E.cleanOn, size: [E.w, E.h] };
    },
    set: function (p) {
      if (!E) return;
      if (p.bg) { E.bg = p.bg; if (p.bg === 'photo' && !E.bgPhoto) loadBgPhoto(); paintBg(); }
      if (p.custom) E.custom = p.custom;
      if (p.zoom != null) setZoom(p.zoom);
      if (p.compare != null) setCompare(p.compare);
      if (p.split != null) E.split = p.split;
      if (p.shift != null) E.shift = p.shift;
      if (p.smooth != null) E.smooth = p.smooth;
      if (p.clean != null) E.cleanOn = !!p.clean;
      if (p.model) runModel(p.model, true);
      recompute(true);
    },
    toggle: function (id) { if (E) toggle(id); },
    keepAll: function () { if (E) keepAll(); },
    apply: function () { return apply(); }, cancel: function (force) { cancel(force); }, close: function () { close(null); },
    /* the screen point of a subject's middle (tests click there) */
    pointOf: function (id) {
      if (!E) return null;
      var s = E.subjects.filter(function (x) { return x.id === id; })[0]; if (!s) return null;
      var r = E.stageEl.getBoundingClientRect(), v = view();
      return { x: r.left + v.x + (s.box.x + s.box.w / 2) * E.w * v.s, y: r.top + v.y + (s.box.y + s.box.h * 0.45) * E.h * v.s };
    }
  };
})();
