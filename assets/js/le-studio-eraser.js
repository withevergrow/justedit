/* JustEdit studio: Remove objects. Module "eraser" in le-studio-lazy.js.
 *
 * Paint over something in a photo (brush, lasso, box, or tap something the object finder spotted) and it is taken out and
 * the background filled in, on this device (LE.inpaint). Several removals in a row, each with its own undo; nothing
 * reaches the design until "Use photo", which is one undo step there. Works on a copy of the photo at its full size.
 *
 * The workspace (stage, zoom, before and after) is le-studio-bench.js.
 *
 * window.LEStudioEraser: open(layerId) -> Promise<{ applied } | null>, and for tests: state(), set({ tool, size, tier }),
 *   stroke([[x, y], ...]) / box(x, y, w, h) in photo pixels, find(), tap(objectId), remove(), undo(), redo(), use()
 */
(function () {
  'use strict';
  var P = window.LEStudioPanels, LE = window.LE;
  if (!P || !LE) return;
  var me = (document.currentScript && document.currentScript.src) || location.href;
  var ROOT = new URL('../../', me).href;
  var MASK_MAX = 1600, RED = '#FF2D55', KEEP_STEPS = 24, KEEP_BYTES = 360e6;
  var E = null;   /* the open editor */

  function studio() { return window.LEStudio; }
  function esc(s) { return String(s).replace(/[&<>"']/g, function (m) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]; }); }
  function mb(n) { return n >= 1e7 ? Math.round(n / 1e6) + ' MB' : n >= 1e6 ? (n / 1e6).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1e3)) + ' KB'; }
  function canvas(w, h) { var c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
  function svg(d) { return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>'; }
  function touch() { try { return matchMedia('(pointer: coarse)').matches; } catch (e) { return false; } }
  function say(t, warn) { if (E) E.W.status(t, warn); }
  function cap(s) { s = String(s); return s.charAt(0).toUpperCase() + s.slice(1); }

  var TOOLS = [
    ['brush', 'Brush', 'B', svg('<path d="M20 4c-4.500 1-8.500 5-10.500 9l2.500 2.500c4-2 7.500-6.500 8-11.500z"/><path d="M9 13.500c-2.500 0-4 1.500-4 4 0 1-.8 1.800-2 2 1.500 1 3 1.500 4.500 1.500 2.500 0 4.300-1.900 4.300-4.500"/>')],
    ['lasso', 'Draw around', 'L', svg('<path d="M4 10.5C4 7 7.6 4.5 12 4.5s8 2.500 8 6-3.600 6-8 6c-1.200 0-2.300-.2-3.300-.5"/><circle cx="6.5" cy="15.5" r="2"/><path d="M6.5 17.5c0 1.500-.5 2.500-1.500 3"/>')],
    ['box', 'Box', 'M', svg('<rect x="4" y="5" width="16" height="14" rx="1.5" stroke-dasharray="3.2 2.6"/>')],
    ['tap', 'Tap a thing', 'T', svg('<path d="M9 11.5v-6a1.500 1.500 0 0 1 3 0v5l5.200 1a2 2 0 0 1 1.600 2.200l-.5 3.800a3.500 3.500 0 0 1-3.500 3H12a4 4 0 0 1-3.200-1.600l-3-4a1.400 1.400 0 0 1 2.100-1.800z"/>')],
    ['rub', 'Rub out', 'R', svg('<path d="M7 20.5h11M4.800 14.600l9.500-10.100a1.800 1.800 0 0 1 2.600 0l3 3a1.800 1.800 0 0 1 0 2.600L11.200 20.5H8.200z"/>')]
  ];
  var HINTS = {
    brush: 'Paint over what you want gone, then press Remove. Include its shadow.',
    lasso: 'Draw a line around what you want gone, then press Remove.',
    box: 'Drag a box around what you want gone, then press Remove.',
    tap: 'Tap something with an outline to pick it, then press Remove.',
    rub: 'Rub over the red to keep that part of the photo.'
  };

  /* ================================================================ the painted area */
  function composite() {   /* everything red: the paint and the things that are picked */
    var c = canvas(E.mw, E.mh), x = c.getContext('2d', { willReadFrequently: true });
    x.drawImage(E.paint, 0, 0);
    E.objs.forEach(function (o) { if (o.on && o.mask) x.drawImage(o.mask, 0, 0); });
    return c;
  }
  function red() { if (!E.redCv) E.redCv = composite(); return E.redCv; }
  function touched() { E.redCv = null; E.W.draw(); }
  function maskData() {
    var c = red(), d = c.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, E.mw, E.mh).data, out = new Uint8Array(E.mw * E.mh), n = 0;
    for (var i = 0; i < out.length; i++) { out[i] = d[i * 4 + 3]; if (out[i] > 127) n++; }
    return { data: out, width: E.mw, height: E.mh, painted: n };
  }
  function anyPaint() { return maskData().painted > 0; }
  function clone(cv) { var c = canvas(cv.width, cv.height); c.getContext('2d').drawImage(cv, 0, 0); return c; }
  function snap() { return { paint: clone(E.paint), on: E.objs.filter(function (o) { return o.on; }).map(function (o) { return o.id; }) }; }
  function restore(s) {
    E.paint = clone(s.paint);
    E.objs.forEach(function (o) { o.on = s.on.indexOf(o.id) >= 0; });
    chips(); touched(); buttons();
  }
  /* One undo list: a change to the red area, or a removal. Old removals are dropped once they hold too much memory. */
  function push(entry) {
    E.undo.push(entry); E.redo = [];
    while (E.undo.length > KEEP_STEPS) E.undo.shift();
    var bytes = 0;
    for (var i = E.undo.length - 1; i >= 0; i--) {
      (E.undo[i].undo || []).forEach(function (u) { bytes += u.before.data.length; });
      if (bytes > KEEP_BYTES && i < E.undo.length - 1) { E.undo.splice(0, i + 1); break; }
    }
    buttons();
  }
  function paintStep(fn) { var b = snap(); fn(); E.redCv = null; push({ kind: 'paint', before: b, after: snap() }); touched(); buttons(); }

  /* ================================================================ painting */
  function pctx(rub) {
    var x = E.paint.getContext('2d');
    x.globalCompositeOperation = rub ? 'destination-out' : 'source-over';
    x.fillStyle = x.strokeStyle = RED; x.lineCap = x.lineJoin = 'round';
    return x;
  }
  function dab(a, b, width, rub) {
    var x = pctx(rub);
    x.lineWidth = Math.max(1.5, width * E.mk);
    x.beginPath(); x.moveTo(a.x * E.mk, a.y * E.mk); x.lineTo(b.x * E.mk + 0.01, b.y * E.mk); x.stroke();
    x.globalCompositeOperation = 'source-over';
    touched();
  }
  function poly(pts) {
    if (pts.length < 3) return;
    var x = pctx(false);
    x.beginPath(); pts.forEach(function (p, i) { x[i ? 'lineTo' : 'moveTo'](p.x * E.mk, p.y * E.mk); }); x.closePath(); x.fill();
    x.lineWidth = 2; x.stroke();
  }
  function rect(a, b) { pctx(false).fillRect(Math.min(a.x, b.x) * E.mk, Math.min(a.y, b.y) * E.mk, Math.abs(a.x - b.x) * E.mk, Math.abs(a.y - b.y) * E.mk); }
  /* Rubbing works on one layer of red, so what was picked by tapping is painted in first. */
  function bake() {
    E.paint = composite();
    E.objs.forEach(function (o) { o.on = false; });
    chips();
  }
  function brushPx() { return E.size / E.W.view().s; }   /* the brush is a size on screen: zoom in for small work */

  var drag = null;
  var pointer = {
    down: function (p) {
      if (E.ac) return false;
      if (E.tool === 'tap') {
        var o = objAt(p);
        if (!o) return false;   /* empty space pans */
        toggle(o); return true;
      }
      drag = { tool: E.tool, before: snap(), pts: [p], last: p };
      if (E.tool === 'rub') bake();
      if (E.tool === 'brush' || E.tool === 'rub') dab(p, p, brushPx(), E.tool === 'rub');
      return true;
    },
    move: function (p) {
      if (!drag) return;
      E.hover = p;
      if (drag.tool === 'brush' || drag.tool === 'rub') dab(drag.last, p, brushPx(), drag.tool === 'rub');
      else if (drag.tool === 'lasso') drag.pts.push(p);
      drag.last = p;
      E.W.draw();
    },
    up: function (p, e, cancelled) {
      var d = drag; drag = null;
      if (!d) return;
      if (cancelled) { restore(d.before); return; }   /* a second finger came down: that was a pinch */
      if (d.tool === 'lasso') poly(d.pts);
      else if (d.tool === 'box') rect(d.pts[0], d.last);
      E.redCv = null;
      push({ kind: 'paint', before: d.before, after: snap() });
      touched(); buttons();
      say(anyPaint() ? 'Press Remove when everything you want gone is red.' : HINTS[E.tool]);
    },
    hover: function (p) {
      E.hover = p;
      E.hot = p && E.tool === 'tap' ? objAt(p) : null;
      E.W.stage.style.cursor = E.hot ? 'pointer' : '';
      E.W.draw();
    }
  };

  /* ================================================================ drawing on the stage */
  /* Until the first stroke, the photo itself says what to do with it. */
  function tip(x, v) {
    if (drag || E.removed || E.undo.length || E.redo.length || E.ac || !(E.tool === 'brush' || E.tool === 'lasso' || E.tool === 'box')) return;
    var t = E.tool === 'brush' ? 'Paint over what you want gone' : E.tool === 'box' ? 'Drag a box around what you want gone' : 'Draw a line around what you want gone';
    x.save(); x.font = '600 15px system-ui,sans-serif';
    var w = Math.min(v.W - 16, x.measureText(t).width + 36), h = 40, X = (v.W - w) / 2, Y = Math.max(12, Math.min(v.H - h - 12, v.py(E.h) - h - 16));
    x.fillStyle = 'rgba(0,0,0,.72)'; x.beginPath(); if (x.roundRect) x.roundRect(X, Y, w, h, h / 2); else x.rect(X, Y, w, h); x.fill();
    x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(t, v.W / 2, Y + h / 2 + 1, w - 20);
    x.restore();
  }
  function over(x, v) {
    tip(x, v);
    E.objs.forEach(function (o) {
      if (E.tool !== 'tap' && E.hotChip !== o.id) return;
      var hot = E.hot === o || E.hotChip === o.id;
      x.beginPath();
      corners(o).forEach(function (q, i) { x[i ? 'lineTo' : 'moveTo'](v.px(q.x), v.py(q.y)); });
      x.closePath();
      x.setLineDash(o.on ? [] : [7, 5]);
      x.lineWidth = hot ? 5 : 4; x.strokeStyle = 'rgba(0,0,0,.55)'; x.stroke();
      x.lineWidth = hot ? 3 : 2; x.strokeStyle = o.on ? RED : '#fff'; x.stroke();
      x.setLineDash([]);
    });
    if (drag && (drag.tool === 'lasso' || drag.tool === 'box')) {
      x.beginPath();
      if (drag.tool === 'box') x.rect(v.px(drag.pts[0].x), v.py(drag.pts[0].y), (drag.last.x - drag.pts[0].x) * v.s, (drag.last.y - drag.pts[0].y) * v.s);
      else drag.pts.forEach(function (p, i) { x[i ? 'lineTo' : 'moveTo'](v.px(p.x), v.py(p.y)); });
      x.fillStyle = 'rgba(255,45,85,.25)'; x.fill(); x.lineWidth = 2; x.strokeStyle = RED; x.stroke();
    }
    if (E.hover && (E.tool === 'brush' || E.tool === 'rub') && !touch()) {
      x.beginPath(); x.arc(v.px(E.hover.x), v.py(E.hover.y), E.size / 2, 0, Math.PI * 2);
      x.lineWidth = 3; x.strokeStyle = 'rgba(0,0,0,.5)'; x.stroke(); x.lineWidth = 1.5; x.strokeStyle = '#fff'; x.stroke();
    }
  }
  function paint(x) {
    x.drawImage(E.work, 0, 0);
    x.globalAlpha = 0.55; x.drawImage(red(), 0, 0, E.w, E.h); x.globalAlpha = 1;
  }

  /* ================================================================ things spotted in the photo */
  function corners(o) {
    if (o.quad) return o.quad;
    var b = o.box; return [{ x: b.x, y: b.y }, { x: b.x + b.w, y: b.y }, { x: b.x + b.w, y: b.y + b.h }, { x: b.x, y: b.y + b.h }];
  }
  function objAt(p) {
    var hit = null;
    E.objs.forEach(function (o) { var b = o.box; if (p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h && (!hit || b.w * b.h < hit.box.w * hit.box.h)) hit = o; });
    return hit;
  }
  function detector() { return LE.detect ? Promise.resolve(LE.detect) : LE.lazy(ROOT + 'assets/js/le-detect.js').then(function () { return LE.detect; }); }
  function find(confirmed) {
    var ed = E;
    ed.finding = 'busy'; chips();
    return detector().then(function (D) {
      /* by itself it runs only when the finder is already on this device; otherwise there is a button that says its size */
      if (confirmed) return D;
      return D.cached().then(function (have) { if (!have) { var e = new Error('needs a download'); e.code = 'needs-download'; throw e; } return D; });
    }).then(function (D) { return D.analyze(ed.work, { quiet: !confirmed, confirmed: !!confirmed, faces: false, minScore: 0.4 }); }).then(function (det) {
      if (E !== ed) return;
      var list = det.people.map(function (p) { return { label: 'person', box: p.box }; }).concat(det.objects.map(function (o) { return { label: o.cls || o.label, box: o.box }; }));
      ed.objs = ed.objs.filter(function (o) { return o.kind === 'text'; });
      list.filter(function (o) { return o.box.w * o.box.h < 0.85; }).slice(0, 14).forEach(function (o) {
        ed.objs.push({ id: 'o' + (++ed.seq), kind: 'thing', label: o.label, box: { x: o.box.x * ed.w, y: o.box.y * ed.h, w: o.box.w * ed.w, h: o.box.h * ed.h }, on: false, mask: null });
      });
      number(ed.objs);
      ed.finding = 'done'; chips(); ed.W.draw();
      if (confirmed && !ed.objs.length) say('Nothing was spotted in this photo. Paint over what you want gone.');
    }, function (e) {
      if (E !== ed) return;
      ed.finding = e && /^(needs-download|declined|offline|cancelled)$/.test(e.code || '') ? 'ask' : 'failed';
      if (confirmed) say((e && e.message) || 'The object finder could not run. Paint over it instead.', true);
      chips();
    });
  }
  function number(list) {
    var by = {}, seen = {};
    list.forEach(function (o) { if (o.kind === 'thing') by[o.label] = (by[o.label] || 0) + 1; });
    list.forEach(function (o) { if (o.kind === 'thing') { seen[o.label] = (seen[o.label] || 0) + 1; o.name = cap(o.label) + (by[o.label] > 1 ? ' ' + seen[o.label] : ''); } });
  }
  /* Text in the photo (the text reader's line finder): each line becomes something to pick, all picked at once. */
  function findText(confirmed) {
    var ed = E, ac = new AbortController(), mine = false;
    if (!ed || ed.ac) return Promise.resolve();
    var need = LE.ocrPaddle ? Promise.resolve() : LE.lazy(ROOT + 'assets/js/le-ocr-paddle.js');
    return need.then(function () { return LE.ocrPaddle.plan({ langs: ['eng'], tier: 'small' }); }).then(function (plan) {
      if (E !== ed || ed.ac) return;
      if (plan.notCached && !confirmed) {
        ed.W.ask('<b>Finding text needs a one-time download of ' + esc(mb(plan.notCached)) + '.</b> After that it works offline. Your photo stays on this device.', [{ label: 'Download', id: 'text-yes', gold: true, fn: function () { findText(true); } }, { label: 'Not now' }]);
        return;
      }
      ed.ac = ac; mine = true; buttons();
      var stop = function () { ac.abort(); };
      ed.W.busy('Finding text…', null, stop);
      return LE.ocrPaddle.recognize(ed.work, { langs: ['eng'], tier: 'small', confirmed: true, signal: ac.signal, minConfidence: 0, onProgress: function (p) {
        if (E === ed) ed.W.busy(p.stage === 'download' ? 'Downloading the text finder, once only… ' + mb(p.loaded || 0) + ' of ' + mb(p.total || 0) : 'Finding text…', p.stage === 'download' ? p.fraction : null, stop);
      } }).then(function (r) {
        if (E !== ed) return;
        ed.ac = null; mine = false;
        var lines = (r.lines || []).filter(function (l) { return String(l.text || '').trim().length > 1 && l.confidence >= 35; });
        ed.objs = ed.objs.filter(function (o) { return o.kind !== 'text'; });
        if (!lines.length) { chips(); say('No text was found. Paint over it instead.', true); return; }
        paintStep(function () {
          lines.forEach(function (l) {
            var q = quadOf(l);
            ed.objs.push({ id: 'o' + (++ed.seq), kind: 'text', label: 'text', name: String(l.text).trim().slice(0, 24), quad: q, box: bound(q), on: true, mask: quadMask(q) });
          });
        });
        tool('tap', true);
        chips(); buttons();
        say(lines.length === 1 ? 'Found 1 line of text. Press Remove, or tap it to keep it.' : 'Found ' + lines.length + ' lines of text. Press Remove, or tap a line to keep it.');
      });
    }).catch(function (e) {
      if (E !== ed) return;
      if (e && (e.name === 'AbortError' || e.code === 'cancelled')) say('Stopped. Nothing changed.'); else say((e && e.message) || 'The text finder could not run. Paint over the text instead.', true);
    }).then(function () { if (E === ed) { if (mine) ed.ac = null; if (!ed.ac) ed.W.busy(null); buttons(); } });
  }
  function quadOf(l) {   /* a line's four corners, a little bigger so no letter edge is left */
    var q = l.quad && l.quad.length >= 4 ? l.quad.slice(0, 4).map(function (p) { return Array.isArray(p) ? { x: p[0], y: p[1] } : { x: p.x, y: p.y }; }) : null;
    if (!q) { var b = l.bbox; q = [{ x: b.x0, y: b.y0 }, { x: b.x1, y: b.y0 }, { x: b.x1, y: b.y1 }, { x: b.x0, y: b.y1 }]; }
    /* outwards along the line's own directions, so a tilted line grows straight */
    var w = Math.hypot(q[1].x - q[0].x, q[1].y - q[0].y) || 1, h = Math.hypot(q[3].x - q[0].x, q[3].y - q[0].y) || 1, pad = Math.max(2, h * 0.14);
    var ux = (q[1].x - q[0].x) / w * pad, uy = (q[1].y - q[0].y) / w * pad, vx = (q[3].x - q[0].x) / h * pad, vy = (q[3].y - q[0].y) / h * pad;
    return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(function (s, i) { return { x: q[i].x + s[0] * ux + s[1] * vx, y: q[i].y + s[0] * uy + s[1] * vy }; });
  }
  function bound(q) {
    var xs = q.map(function (p) { return p.x; }), ys = q.map(function (p) { return p.y; }), x = Math.min.apply(0, xs), y = Math.min.apply(0, ys);
    return { x: x, y: y, w: Math.max.apply(0, xs) - x, h: Math.max.apply(0, ys) - y };
  }
  function quadMask(q) {
    var c = canvas(E.mw, E.mh), x = c.getContext('2d');
    x.fillStyle = RED; x.beginPath(); q.forEach(function (p, i) { x[i ? 'lineTo' : 'moveTo'](p.x * E.mk, p.y * E.mk); }); x.closePath(); x.fill();
    return c;
  }
  /* The shape of a spotted thing: the background remover on just that part of the photo, kept inside the box it was found
     in. When that finds nothing sensible, the box itself. */
  function shapeOf(o) {
    var ed = E, b = o.box, pad = 0.14, x0 = Math.max(0, b.x - b.w * pad), y0 = Math.max(0, b.y - b.h * pad), x1 = Math.min(ed.w, b.x + b.w * (1 + pad)), y1 = Math.min(ed.h, b.y + b.h * (1 + pad));
    var cw = x1 - x0, ch = y1 - y0, k = Math.min(1, 900 / Math.max(cw, ch)), crop = canvas(Math.max(8, Math.round(cw * k)), Math.max(8, Math.round(ch * k)));
    crop.getContext('2d').drawImage(ed.work, x0, y0, cw, ch, 0, 0, crop.width, crop.height);
    var need = LE.bgRemove ? Promise.resolve() : LE.lazy(ROOT + 'assets/js/le-bgremove.js');
    return need.then(function () {
      return LE.bgRemove.cachedModels ? Promise.resolve(LE.bgRemove.cachedModels()).catch(function () { return []; }) : [];
    }).then(function (have) {
      /* the best cut-out model this device already has; the small one (5 MB) otherwise */
      var ids = (have || []).map(function (m) { return m && m.id ? m.id : m; });
      var pick = (o.label === 'person' ? ['u2net_human_seg-int8', 'u2net-int8'] : ['u2net-int8']).filter(function (id) { return ids.indexOf(id) >= 0; })[0] || 'u2netp';
      return LE.bgRemove.cutout(crop, { model: pick });
    }).then(function (r) {
      var m = canvas(ed.mw, ed.mh), x = m.getContext('2d', { willReadFrequently: true }), e = 0.05;
      x.save(); x.beginPath(); x.rect((b.x - b.w * e) * ed.mk, (b.y - b.h * e) * ed.mk, b.w * (1 + 2 * e) * ed.mk, b.h * (1 + 2 * e) * ed.mk); x.clip();
      x.drawImage(r.mask, x0 * ed.mk, y0 * ed.mk, cw * ed.mk, ch * ed.mk); x.restore();
      var d = x.getImageData(0, 0, ed.mw, ed.mh), a = new Uint8Array(ed.mw * ed.mh), n = 0, i;
      for (i = 0; i < a.length; i++) if (d.data[i * 4 + 3] > 60) { a[i] = 255; n++; }
      if (n / (b.w * b.h * ed.mk * ed.mk) < 0.12) return null;
      a = window.LEInpaintCore.grow(a, ed.mw, ed.mh, Math.max(2, Math.round(Math.max(b.w, b.h) * ed.mk * 0.018)));
      for (i = 0; i < a.length; i++) { d.data[i * 4] = 255; d.data[i * 4 + 1] = 45; d.data[i * 4 + 2] = 85; d.data[i * 4 + 3] = a[i]; }
      x.putImageData(d, 0, 0);
      return m;
    }).catch(function () { return null; }).then(function (m) {
      if (m) return m;
      var c = canvas(ed.mw, ed.mh), x = c.getContext('2d'), g = 0.03, l = (b.x - b.w * g) * ed.mk, t = (b.y - b.h * g) * ed.mk, w = b.w * (1 + 2 * g) * ed.mk, h = b.h * (1 + 2 * g) * ed.mk;
      x.fillStyle = RED; x.beginPath(); if (x.roundRect) x.roundRect(l, t, w, h, Math.min(w, h) * 0.12); else x.rect(l, t, w, h); x.fill();
      return c;
    });
  }
  function toggle(o) {
    var ed = E;
    if (ed.ac || ed.shaping) return Promise.resolve();
    if (o.on) { paintStep(function () { o.on = false; }); chips(); buttons(); return Promise.resolve(); }
    var ready = Promise.resolve(o.mask);
    if (!o.mask) { ed.shaping = true; ed.W.busy('Finding its edges…', null); ready = shapeOf(o); }
    return ready.then(function (m) {
      if (E !== ed) return;
      ed.shaping = false; ed.W.busy(null);
      o.mask = m;
      paintStep(function () { o.on = true; });
      chips(); buttons();
      say(o.kind === 'text' ? 'That text is picked. Press Remove.' : o.name + ' is picked. Press Remove, or pick more. Paint over its shadow if it has one.');
    });
  }

  /* ================================================================ remove, undo, redo */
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
    var list = [{ label: 'Try again', gold: true, id: 'again', fn: function () { if (E === ed) { ed.tier = tier; tiers(); remove({ again: true }); } } }];
    if (tier === 'best') list.push({ label: 'Use Quick', id: 'quick', fn: function () { if (E === ed) { ed.tier = 'quick'; ed.instead = true; tiers(); remove(); } } });
    list.push({ label: 'Cancel', id: 'dismiss' });
    ed.W.ask(esc(why), list);
  }
  function remove(o) {
    var ed = E;
    if (!ed || ed.ac || ed.shaping) return Promise.resolve(null);
    o = o && o.again ? o : {};
    var m = maskData();
    if (!m.painted) { say(ed.tool === 'tap' ? 'Tap something first, or paint over it with the Brush.' : 'Paint over something first.', true); return Promise.resolve(null); }
    if (!o.again && ed.tier === 'best' && ed.status && ed.status.best.crashed) { bad(ed, 'best', { code: 'crash' }); return Promise.resolve(null); }
    if (o.again) free();
    var ac = ed.ac = new AbortController(), tier = ed.tier, stop = function () { ac.abort(); };
    ed.W.compare(false); ed.W.hideAsk(); buttons();
    ed.W.busy('Getting ready…', null, stop);
    return LE.inpaint.status().then(function (s) {
      ed.status = s;
      var t = LE.inpaint.TIERS[LE.inpaint.pick(s, tier).tier], st = s[t.id];
      if (st.state !== 'download' || !LE.downloads || typeof LE.downloads.request !== 'function') return;
      /* the button already said the size, so only free space can stop this (docs/DOWNLOADS.md) */
      return LE.downloads.request({ id: t.model.id, name: t.model.label, bytes: st.downloadBytes, kind: 'model', reason: 'Remove things from a photo on this device', confirmed: true }).then(function (r) {
        if (r && !r.ok) { var e = new Error(r.why === 'space' ? 'There is not enough free space on this device for the download.' : 'The download was not started.'); e.code = 'declined'; throw e; }
      });
    }).then(function () {
      return LE.inpaint.fill({ canvas: ed.work, mask: m, tier: tier, signal: ac.signal, onProgress: function (p) {
        if (E !== ed) return;
        if (p.stage === 'download') ed.W.busy('Downloading, once only… ' + mb(p.loaded || 0) + ' of ' + mb(p.total || 0), p.fraction, stop);
        else if (p.stage === 'start') ed.W.busy('Starting the AI…', null, stop);
        else ed.W.busy(p.parts > 1 ? 'Filling part ' + Math.min(p.part, p.parts) + ' of ' + p.parts + '…' : 'Filling in the background…', null, stop);
      } });
    }).then(function (r) {
      if (E !== ed) return null;
      /* the paint that led here is used up: undo now steps through removals */
      ed.undo = ed.undo.filter(function (u) { return u.kind === 'fill'; });
      ed.paint = canvas(ed.mw, ed.mh);
      ed.objs = ed.objs.filter(function (o) { return !o.on; });
      ed.removed++; ed.last = r; ed.redCv = null;
      push({ kind: 'fill', undo: r.undo });
      chips(); touched();
      if (!r.note && ed.instead && tier === 'quick') r.note = 'Quick was used instead of Best. Choose Best to try it again.';
      ed.instead = false;
      say((r.note ? r.note + ' ' : '') + 'Done. If something is left, paint over it and press Remove again.');
      return r;
    }).catch(function (e) {
      if (E !== ed) return null;
      ed.W.draw();
      if (e && (e.name === 'AbortError' || e.code === 'cancelled')) say('Stopped. Nothing changed.');
      else if (e && !/^(declined|all|empty)$/.test(e.code || '')) bad(ed, tier, e);
      else say((e && e.message) || 'That could not be removed. Try a smaller area.', true);
      return null;
    }).then(function (r) {
      if (E === ed) { ed.ac = null; ed.W.busy(null); buttons(); refresh(); }
      return r;
    });
  }
  function swap(list) {   /* put `before` back, keeping what was there so it can be swapped again */
    var x = E.work.getContext('2d'), out = [];
    list.slice().reverse().forEach(function (u) {
      out.push({ x: u.x, y: u.y, before: x.getImageData(u.x, u.y, u.before.width, u.before.height) });
      x.putImageData(u.before, u.x, u.y);
    });
    return out;
  }
  function undo() {
    if (!E || E.ac || !E.undo.length) return;
    var u = E.undo.pop();
    if (u.kind === 'fill') { E.redo.push({ kind: 'fill', undo: swap(u.undo) }); E.removed--; E.W.draw(); say('The last removal was undone.'); }
    else { E.redo.push(u); restore(u.before); }
    buttons();
  }
  function redo() {
    if (!E || E.ac || !E.redo.length) return;
    var u = E.redo.pop();
    if (u.kind === 'fill') { E.undo.push({ kind: 'fill', undo: swap(u.undo) }); E.removed++; touched(); }
    else { E.undo.push(u); restore(u.after); }
    buttons();
  }
  function clearPaint() { if (anyPaint()) { paintStep(function () { E.paint = canvas(E.mw, E.mh); E.objs.forEach(function (o) { o.on = false; }); }); chips(); buttons(); say(HINTS[E.tool]); } }

  /* ================================================================ the panel */
  function tool(id, quiet) {
    E.tool = id;
    E.W.side.querySelectorAll('[data-tool]').forEach(function (b) { b.setAttribute('aria-checked', String(b.getAttribute('data-tool') === id)); });
    E.W.side.querySelector('[data-k="size-row"]').hidden = !(id === 'brush' || id === 'rub');
    E.W.stage.classList.toggle('is-tool', id !== 'tap');
    E.W.stage.style.cursor = '';
    if (!quiet) say(id === 'tap' && !E.objs.length ? (E.finding === 'ask' ? 'Press “Find people and things” first, or use another tool.' : E.finding === 'busy' ? 'Looking for people and things…' : 'Nothing was spotted in this photo. Use the Brush instead.') : HINTS[id]);
    E.W.draw();
  }
  function side(el) {
    el.innerHTML =
      '<section class="bench-sec"><h3>Pick what to remove</h3><div class="bench-grid"><div class="bench-radios" role="radiogroup" aria-label="How to pick">' +
        TOOLS.map(function (t) { return '<button type="button" class="bench-tool" role="radio" data-tool="' + t[0] + '" aria-checked="false">' + t[3] + '<span>' + t[1] + '</span></button>'; }).join('') + '</div>' +
        '<button type="button" class="bench-tool" data-act="text">' + svg('<path d="M5 7V5h14v2M12 5v14M9 19h6"/>') + '<span>Find text</span></button></div>' +
        '<div class="bench-rng" data-k="size-row"><label for="bench-size">Brush size</label><output for="bench-size"></output><input type="range" id="bench-size" min="8" max="200" step="2"></div></section>' +
      '<section class="bench-sec" data-k="spotted" hidden><h3>Spotted in your photo</h3><div class="bench-chips" role="group" aria-label="Spotted in your photo"></div><p class="bench-note"></p></section>' +
      '<section class="bench-sec bench-stick"><button type="button" class="btn btn-gold bench-go" data-act="remove"></button></section>' +
      '<section class="bench-sec"><h3>Quality</h3><div class="bench-opts" role="radiogroup" aria-label="Quality" data-k="tiers"></div><p class="bench-note">Only what you paint changes. The rest of your photo stays exactly as it was.</p></section>';
    el.querySelectorAll('[data-tool]').forEach(function (b) { b.onclick = function () { tool(b.getAttribute('data-tool')); }; });
    el.querySelector('[data-act="text"]').onclick = function () { findText(false); };
    el.querySelector('[data-act="remove"]').onclick = remove;
    var r = el.querySelector('#bench-size');
    r.oninput = function () { E.size = +r.value; size(); };
  }
  /* Under the photo, left: step back and forward, and start the painting again. */
  function bar(el) {
    [['undo', 'Undo', 'undo', undo], ['redo', 'Redo', 'redo', redo], ['clear', 'Clear paint', 'x', clearPaint]].forEach(function (d) {
      var b = window.LEBench.btn(d[1], 'btn-ghost btn-sm', d[2]);
      b.setAttribute('data-act', d[0]); b.onclick = d[3]; el.appendChild(b);
    });
  }
  function size() { var r = E.W.side.querySelector('#bench-size'); r.value = E.size; r.parentNode.querySelector('output').textContent = E.size + ' px'; E.W.draw(); }
  function buttons() {
    if (!E) return;
    var s = E.W.side, st = E.status, t = st && LE.inpaint.pick(st, E.tier).tier, dl = st && st[t].state === 'download' ? st[t].downloadBytes : 0;
    var go = s.querySelector('[data-act="remove"]');
    go.innerHTML = studio().ic('eraser') + '<span>Remove' + (dl ? ' (downloads ' + mb(dl) + ' once)' : '') + '</span>';
    go.disabled = !!E.ac || !!(st && st[t].state === 'unsupported');
    [['undo', E.undo.length], ['redo', E.redo.length], ['clear', anyPaint()]].forEach(function (d) { var b = E.W.bar.querySelector('[data-act="' + d[0] + '"]'); if (b) b.disabled = !!E.ac || !d[1]; });
    ['use', 'download'].forEach(function (id) { var b = E.W.action(id); if (b) b.disabled = !!E.ac || E.removed < 1; });
  }
  function tiers() {
    var host = E.W.side.querySelector('[data-k="tiers"]'), s = E.status;
    if (!host) return;
    host.innerHTML = '';
    [['quick', 'Quick', 'Good for small things and plain backgrounds.'], ['best', 'Best', 'Cleaner on big things, people and busy backgrounds.']].forEach(function (d) {
      var st = s && s[d[0]], off = !!(st && st.state === 'unsupported'), b = document.createElement('button');
      b.type = 'button'; b.className = 'bench-opt'; b.setAttribute('role', 'radio'); b.setAttribute('data-tier', d[0]);
      b.setAttribute('aria-checked', String(E.tier === d[0])); if (off) b.setAttribute('aria-disabled', 'true');
      b.innerHTML = '<i aria-hidden="true"></i><span><b>' + d[1] + '</b><small>' + d[2] + '</small><small class="' + (off ? 'is-off' : '') + '">' + esc(!st ? 'Checking this device…' : off ? st.why : (st.failed ? (st.crashed ? 'It stopped last time. You can try again. ' : 'Didn\u2019t finish last time. You can try again. ') : '') + (st.experimental ? 'Experimental. It may be slower on this device. ' : '') + (st.state === 'ready' ? 'Ready. Works offline.' : 'Downloads ' + mb(st.downloadBytes) + ' once, then works offline.')) + '</small></span>';
      b.onclick = function () { if (off) { say(st.why, true); return; } E.tier = d[0]; E.tierSet = true; tiers(); buttons(); };
      host.appendChild(b);
    });
  }
  function chips() {
    if (!E || !E.W) return;
    var sec = E.W.side.querySelector('[data-k="spotted"]'), host = sec.querySelector('.bench-chips'), note = sec.querySelector('.bench-note'), had = document.activeElement && document.activeElement.getAttribute && host.contains(document.activeElement) ? document.activeElement.getAttribute('data-object') : null;
    host.innerHTML = '';
    E.objs.forEach(function (o) {
      var b = document.createElement('button'), t = canvas(68, 68);
      var sx = Math.max(0, o.box.x), sy = Math.max(0, o.box.y), sw = Math.max(1, Math.min(E.w - sx, o.box.w)), sh = Math.max(1, Math.min(E.h - sy, o.box.h)), f = 68 / (o.kind === 'text' ? Math.max(sw, sh) : Math.min(sw, sh));
      t.getContext('2d').drawImage(E.work, sx, sy, sw, sh, (68 - sw * f) / 2, (68 - sh * f) / 2, sw * f, sh * f);
      b.type = 'button'; b.className = 'bench-chip'; b.setAttribute('data-object', o.id); b.setAttribute('aria-pressed', String(!!o.on));
      b.appendChild(t); b.insertAdjacentHTML('beforeend', '<span>' + esc(o.kind === 'text' ? '“' + o.name + '”' : o.name) + '</span>');
      b.onclick = function () { toggle(o); };
      b.onmouseenter = b.onfocus = function () { if (E) { E.hotChip = o.id; E.W.draw(); } };
      b.onmouseleave = b.onblur = function () { if (E) { E.hotChip = null; E.W.draw(); } };
      host.appendChild(b);
      if (had === o.id) b.focus();
    });
    note.textContent = '';
    if (E.finding === 'ask') {
      var f2 = window.LEBench.btn('Find people and things', 'btn-ghost', 'search');
      note.textContent = 'Outlines them so you can click one to remove it. Downloads ' + ((LE.detect && LE.detect.downloadMB) || 10) + ' MB once, then works offline.';
      f2.setAttribute('data-act', 'find'); f2.style.width = '100%'; f2.onclick = function () { find(true); };
      host.appendChild(f2);
    } else if (E.finding === 'busy') note.textContent = 'Looking for people and things…';
    else if (E.objs.length) note.textContent = (touch() ? 'Tap' : 'Click') + ' one to pick it.';
    sec.hidden = !(host.children.length || note.textContent);
  }
  function refresh() {
    var ed = E;
    return LE.inpaint.status().then(function (s) {
      if (E !== ed) return;
      ed.status = s;
      if (!ed.tierSet) { ed.tierSet = true; ed.tier = s.best.state === 'ready' && !s.best.failed ? 'best' : 'quick'; }   /* Best when it is already here: nothing big downloads unasked */
      tiers(); buttons();
    });
  }

  /* ================================================================ using the result */
  function alpha(cv) {
    var t = canvas(64, 64), x = t.getContext('2d', { willReadFrequently: true });
    x.drawImage(cv, 0, 0, 64, 64);
    var d = x.getImageData(0, 0, 64, 64).data;
    for (var i = 3; i < d.length; i += 4) if (d[i] < 250) return true;
    return false;
  }
  function baseName(c, src) { return String((c.mem[src] && c.mem[src].meta && c.mem[src].meta.name) || 'photo').replace(/\.[^.]+$/, '').replace(/[^\w.-]+/g, '-').slice(0, 60) || 'photo'; }
  function use() {
    var ed = E, c = studio(), l = ed && c.L(ed.layerId);
    if (!ed || ed.ac) return Promise.resolve(null);
    if (!l || l.src !== ed.src) { say('That photo changed in the design in the meantime. Download your result, or close and start again.', true); return Promise.resolve(null); }
    var W = ed.W, meta0 = c.mem[ed.src] && c.mem[ed.src].meta, name = baseName(c, ed.src) + '-edited';
    W.busy('Saving…', null);
    /* PNG keeps every untouched pixel exactly as it was. A very large photo is saved as a top-quality JPEG instead. */
    return LE.toBlob(ed.work, 'image/png').then(function (png) {
      if (png.size <= 60e6 || alpha(ed.work)) return png;
      return LE.toBlob(ed.work, 'image/jpeg', 0.97);
    }).then(function (blob) {
      var file = new File([blob], name + (blob.type === 'image/jpeg' ? '.jpg' : '.png'), { type: blob.type });
      file._leResized = true;   /* keep it as it is */
      if (meta0 && meta0.source) file.source = meta0.source;   /* a free photo keeps its credit and licence */
      return c.ingest(file);
    }).then(function (meta) {
      if (!c.L(ed.layerId)) throw new Error('That photo is no longer in the design.');
      c.patch(ed.layerId, { src: meta.id });
      W.close({ applied: true, layerId: ed.layerId });
      c.toast('Your photo was updated.', { action: { label: 'Undo', fn: function () { c.cmd('undo'); } } });
      c.renderPanel(true);
      return meta;
    }).catch(function (e) { if (E === ed) { W.busy(null); say((e && e.message) || 'The photo could not be saved.', true); } return null; });
  }
  function download() {
    var c = studio(), name = baseName(c, E.src), m = c.mem[E.src] && c.mem[E.src].meta, png = alpha(E.work) || /png/i.test((m && m.type) || '');
    LE.toBlob(E.work, png ? 'image/png' : 'image/jpeg', png ? undefined : 0.95).then(function (b) { c.download(b, name + '-edited.' + (png ? 'png' : 'jpg')); });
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
    var S = window.LEStudioStock, full = S && typeof S.upgrade === 'function' ? Promise.resolve(S.upgrade(c, l.id, { quiet: true })).catch(function () { return false; }) : Promise.resolve(false);
    return full.then(function () {
      l = c.L(l.id);
      var m = l && c.mem[l.src];
      if (!m || !m.canvas) { c.toast('This photo is still loading. Try again in a moment.'); return null; }
      var w = m.canvas.width, h = m.canvas.height, k = Math.min(1, MASK_MAX / Math.max(w, h));
      var ed = {
        layerId: l.id, src: l.src, before: m.canvas, work: clone(m.canvas), w: w, h: h, mk: k, mw: Math.max(1, Math.round(w * k)), mh: Math.max(1, Math.round(h * k)),
        paint: null, redCv: null, objs: [], seq: 0, undo: [], redo: [], tool: 'brush', size: touch() ? 44 : 60, tier: 'quick', status: null, removed: 0, hover: null, hot: null, hotChip: null, finding: '', ac: null, shaping: false, W: null
      };
      ed.paint = canvas(ed.mw, ed.mh);
      E = ed; drag = null;
      window.LEBench.open({
        title: 'Remove objects', sub: 'Works offline after the first download. Your photo never leaves your device.', label: 'Remove objects',
        stageLabel: 'Your photo. Paint over what you want gone. Keys: B brush, L draw around, M box, T tap, R rub out, square brackets change the brush size, Enter removes, plus and minus zoom, hold space to move.',
        width: w, height: h, paint: paint, before: function (x) { x.drawImage(ed.before, 0, 0); }, over: over, pointer: pointer,
        side: function (el, W) { ed.W = W; side(el); }, bar: bar,
        actions: [{ id: 'download', label: 'Download', icon: 'download', fn: download }, { id: 'use', label: 'Use photo', icon: 'check', gold: true, fn: use }],
        key: function (e) {
          var k2 = e.key.toLowerCase(), z = e.ctrlKey || e.metaKey;
          if (z && k2 === 'z') { if (e.shiftKey) redo(); else undo(); return true; }
          if (z && k2 === 'y') { redo(); return true; }
          if (z || e.altKey) return false;
          if (k2 === 'enter' && (e.target === ed.W.stage || e.target === document.body)) { remove(); return true; }
          if (k2 === '[' || k2 === ']') { ed.size = Math.max(8, Math.min(200, ed.size + (k2 === ']' ? 10 : -10))); size(); return true; }
          var t = TOOLS.filter(function (q) { return q[2].toLowerCase() === k2; })[0];
          if (t) { tool(t[0]); return true; }
          return false;
        },
        dirty: function () { return ed.removed > 0 || ed.undo.length > 0; },
        closed: function () {
          if (ed.ac) ed.ac.abort();
          if (E === ed) E = null;
          LE.inpaint.unload();
          if (LE.detect && LE.detect.unload) { try { LE.detect.unload(); } catch (e2) { /* already gone */ } }
          ed.work.width = ed.work.height = 1;
        }
      });
      tool('brush'); size(); tiers(); buttons();
      refresh();
      find(false);   /* only when the object finder is already on this device */
      return ed;
    });
  }

  /* ---------- the Apps page (and ?tool=object-remover) ---------- */
  function render(c, body) {
    var U = P._u || {}, img = c.targetImage(), opts = c.S.panelOpts || {};
    c.S._appTarget = img ? img.id + '|' + img.src : '';
    if (!img || !img.src || !c.mem[img.src] || !c.mem[img.src].canvas) {
      opts.armed = !!opts.start;   /* the next photo opens the editor straight away */
      return U.noImage ? U.noImage(c, body, 'remove something from it') : null;
    }
    var n = c.h('<div class="sxu"><div class="sxu-photo"><span class="sxu-thumb"><img alt=""></span><span class="sxu-photo-t"><b></b><small>Remove people, text, wires or marks</small></span></div>' +
      '<button type="button" class="btn btn-gold sx-block" data-act="open-eraser">' + c.ic('eraser') + '<span>Choose what to remove</span></button>' +
      '<p class="sx-note">Paint over it and it is gone, with the background filled in. Works offline after the first download. Your photo never leaves your device.</p></div>');
    n.querySelector('b').textContent = String((c.mem[img.src].meta || {}).name || img.name || 'Photo').replace(/\.[^.]+$/, '');
    c.thumbUrl(img.src).then(function (u) { if (u) n.querySelector('img').src = u; });
    n.querySelector('[data-act="open-eraser"]').onclick = function () { open(img.id); };
    body.appendChild(n);
    var go = opts.armed;
    opts.start = opts.armed = false;
    if (go) { setTimeout(function () { if (!E) open(img.id); }, 0); }
  }
  P._appRender = P._appRender || {};
  P._appRender.erase = render;
  (P._cmds = P._cmds || {}).eraseObjects = function (c) {
    if (c.closePop) c.closePop();
    var img = c.targetImage();
    if (img && c.mem[img.src] && c.mem[img.src].canvas) open(img.id); else c.openPanel('apps', { app: 'erase', start: true });
  };
  P._hooks = P._hooks || {};
  (P._hooks.select = P._hooks.select || []).push(function (c) {
    if (!c || !c.S || c.S.panel !== 'apps' || (c.S.panelOpts || {}).app !== 'erase' || c.S.preview || E) return;
    var img = c.targetImage();
    if ((img ? img.id + '|' + img.src : '') !== c.S._appTarget) c.renderPanel(true);
  });

  window.LEStudioEraser = {
    open: open,
    state: function () {
      if (!E) return { open: false };
      return { open: true, busy: !!E.ac || E.shaping, tool: E.tool, tier: E.tier, size: [E.w, E.h], painted: maskData().painted, removed: E.removed, undo: E.undo.length, redo: E.redo.length, finding: E.finding, note: E.last && E.last.note,
        ran: E.last && E.last.tier, status: E.status, objects: E.objs.map(function (o) { return { id: o.id, kind: o.kind, name: o.name, on: o.on, box: o.box }; }) };
    },
    set: function (p) { if (!E) return; if (p.tool) tool(p.tool); if (p.size) { E.size = p.size; size(); } if (p.tier) { E.tier = p.tier; E.tierSet = true; tiers(); buttons(); } },
    stroke: function (pts) { if (E) paintStep(function () { pts.forEach(function (p, i) { var a = pts[Math.max(0, i - 1)]; dab({ x: a[0], y: a[1] }, { x: p[0], y: p[1] }, brushPx(), false); }); }); },
    box: function (x, y, w, h) { if (E) paintStep(function () { rect({ x: x, y: y }, { x: x + w, y: y + h }); }); },
    find: function () { return find(true); }, findText: function () { return findText(true); },
    tap: function (id) { var o = E && E.objs.filter(function (q) { return q.id === id; })[0]; return o ? toggle(o) : Promise.resolve(); },
    remove: remove, undo: undo, redo: redo, use: use,
    pixels: function () { return E ? E.work : null; }
  };
})();
