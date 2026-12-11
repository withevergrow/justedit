/* JustEdit studio: Animate. Entrance animations stored as plain data (layer.anim { in, delay, dur, ease } and page.anim
   { length, style }, docs/FORMAT-DESIGN.md "Animation"), a live preview on the canvas, and Download › Video & GIF.

   - The Animate panel (LE.pk): Whole page (six one-tap styles, length, None) and Selected (entrance tiles with a looping
     preview each, Delay, Speed, Feel, Apply to all text). Every change is one undo step.
   - Play draws frames into a canvas over the page: the scene itself is never changed. Any edit, a tap on the canvas or Esc
     stops it. Under "reduce motion" the preview is off (the tiles stand still); downloads still work.
   - The renderer ("sprites"): before playing, the background and every run of layers that do not move are drawn once into
     one picture each, and every animated layer (a group as one) alone into its own, cropped to what it covers. A layer
     with a blend mode is its own picture drawn with that blend; an adjustment layer that is not clipped is drawn into
     every picture under it. A frame is then only drawImage with alpha, a move, a scale, a clip (wipe, and typewriter: the
     finished text revealed run of letters by run, so it never moves or shows a half-typed {{field}}), or a blur filter.
     All pictures are released after (canvas width 1).
   - Export: MP4 (WebM where MP4 cannot be recorded) through MediaRecorder in real time, and GIF through le-gif.js (own
     encoder, loaded on first use), one page at a time, the page or every page in a row. Sizes keep the device's video cap.

   Loaded by le-studio-lazy.js (id 'animate'): the panel, the commands animate and animPreview, the Video & GIF tab
   (P._motionTab), and any design that already has animation. */
(function () {
  'use strict';
  var LE = window.LE;
  var P = window.LEStudioPanels = window.LEStudioPanels || {};
  var H = P._hooks = P._hooks || {};
  var CMDS = P._cmds = P._cmds || {};
  if (!LE || !LE.Scene) return;
  function hook(n, f) { (H[n] = H[n] || []).push(f); }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function clamp01(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
  function r2(v) { return Math.round(v * 100) / 100; }
  function KIT() { return P._exportKit || null; }
  function animOf(a) { return LE.Scene.animOf ? LE.Scene.animOf(a) : null; }
  function reduced() { try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } }

  var ICONS = {
    animate: '<path d="M5 18.5c3.2-.4 5.4-2.2 6.6-5.4"/><path d="M3.5 13.5c2-.3 3.5-1.3 4.4-3"/><path d="M13 4.5v11l8-5.5z"/>',
    play: '<path d="M8 5.5v13l10.5-6.5z"/>',
    stop: '<rect x="7" y="7" width="10" height="10" rx="1.5"/>',
    film: '<rect x="3.5" y="5" width="17" height="14" rx="2.5"/><path d="M7.5 5v14M16.5 5v14M3.5 9.5h4M3.5 14.5h4M16.5 9.5h4M16.5 14.5h4"/>'
  };
  function icons(c) { if (c && c.I) Object.keys(ICONS).forEach(function (k) { if (!c.I[k]) c.I[k] = ICONS[k]; }); }

  /* ---------- What can move ---------- */
  var INS = [
    { id: 'fade', name: 'Fade', ease: 'out', dur: 0.6 },
    { id: 'rise', name: 'Rise', ease: 'out', dur: 0.7 },
    { id: 'drop', name: 'Drop', ease: 'out', dur: 0.7 },
    { id: 'slide-left', name: 'Slide left', ease: 'out', dur: 0.7 },
    { id: 'slide-right', name: 'Slide right', ease: 'out', dur: 0.7 },
    { id: 'pop', name: 'Pop', ease: 'spring', dur: 0.8 },
    { id: 'zoom', name: 'Zoom', ease: 'out', dur: 0.8 },
    { id: 'wipe', name: 'Wipe', ease: 'inout', dur: 0.8 },
    { id: 'typewriter', name: 'Typewriter', ease: 'out', dur: 1.2 },
    { id: 'blur', name: 'Blur in', ease: 'out', dur: 0.8 },
    { id: 'pan', name: 'Slow zoom', ease: 'inout', dur: 2 }
  ];
  var IN_BY = {};
  INS.forEach(function (x) { IN_BY[x.id] = x; });
  var STYLES = [
    { id: 'rise', name: 'Rise in turn' },
    { id: 'fade', name: 'Fade in turn' },
    { id: 'pop', name: 'Pop' },
    { id: 'typewriter', name: 'Typewriter titles' },
    { id: 'slide', name: 'Slide' },
    { id: 'zoom', name: 'Gentle zoom on photos' }
  ];
  var FEELS = [{ id: 'out', label: 'Smooth' }, { id: 'inout', label: 'Gentle' }, { id: 'spring', label: 'Bouncy' }];

  /* ---------- Units: a top-level layer, or a group with everything in it, back to front ---------- */
  function unitsOf(doc) {
    var byId = {};
    (doc.layers || []).forEach(function (l) { byId[l.id] = l; });
    var map = {}, list = [];
    (doc.layers || []).forEach(function (l, i) {
      var r = l, n = 0;
      while (r.groupId && byId[r.groupId] && n++ < 24) r = byId[r.groupId];
      var u = map[r.id];
      if (!u) { u = map[r.id] = { root: r, ids: [], first: i }; list.push(u); }
      u.ids.push(l.id);
    });
    /* A clipped layer (clip, knockout) and a clipped adjustment layer stay with what is under them. An adjustment layer
       that is not clipped changes everything under it: it is its own unit (u.adjust) and never moves. */
    var out = [];
    list.forEach(function (u) {
      var r = u.root;
      if (r.type === 'adjust' && !r.clip) { u.adjust = true; out.push(u); return; }
      if (out.length && (r.clip === true || r.clip === 'knockout' || r.type === 'adjust')) { var p = out[out.length - 1]; p.ids = p.ids.concat(u.ids); return; }
      out.push(u);
    });
    out.forEach(function (u) {
      u.anim = u.root.visible === false || u.adjust ? null : animOf(u.root.anim);
      u.shown = u.ids.some(function (id) { var x = byId[id]; return x && x.visible !== false && x.type !== 'group'; });
    });
    return out;
  }
  /* Something on the page moves: an entrance on a unit that is shown (page.anim alone does not count, nor an entrance on a
     group member or a clipped layer, which move with their group or the layer under them). */
  function hasAnim(doc) { return !!doc && unitsOf(doc).some(function (u) { return !!(u.anim && u.shown); }); }
  function endOf(a, len) { return a.in === 'pan' ? len : a.delay + a.dur; }
  /* When the last entrance (not a slow zoom, which lasts the page) is over. */
  function lastEnd(doc) {
    var end = 0;
    unitsOf(doc).forEach(function (u) { if (u.anim && u.shown && u.anim.in !== 'pan') end = Math.max(end, u.anim.delay + u.anim.dur); });
    return end;
  }
  /* The page plays for page.anim.length, or long enough for every entrance plus a short hold. */
  function autoLength(doc) { return clamp(Math.round((lastEnd(doc) + 1.5) * 2) / 2, 2, 30); }
  /* The shortest length that still shows every entrance finished (for a moment at least). */
  function needLength(doc) { var e = lastEnd(doc); return e ? clamp(Math.ceil((e + 0.3) * 10) / 10, 2, 30) : 2; }
  /* A length set by hand is kept unless an entrance would start or end after it: then the page plays until it is in. */
  function lengthOf(doc) { return doc && doc.anim && doc.anim.length ? clamp(Math.max(doc.anim.length, needLength(doc)), 2, 30) : autoLength(doc || {}); }
  /* Says so when the length set by hand is too short for the entrances (the page then plays longer). */
  function longerNote(doc) {
    if (!doc || !doc.anim || !doc.anim.length) return '';
    var need = needLength(doc);
    return need > doc.anim.length + 1e-6 ? 'The last element is in at ' + r2(lastEnd(doc)) + ' s, so the page plays for ' + r2(need) + ' s.' : '';
  }

  /* ---------- Writing animation into the design (one undo step each) ---------- */
  function topIds(c, ids) {
    var out = [];
    (ids || []).forEach(function (id) {
      var l = c.L(id), n = 0;
      while (l && l.groupId && c.L(l.groupId) && n++ < 24) l = c.L(l.groupId);
      if (l && out.indexOf(l.id) < 0) out.push(l.id);
    });
    return out;
  }
  function pageAnim(c) { var d = c.scene._doc; return d && d.anim ? { length: d.anim.length, style: d.anim.style } : null; }
  function setPage(c, a, key) { if (c.scene.setPageAnim) c.scene.setPageAnim(a, key ? { coalesce: key } : null); }
  function write(c, list, page, key) {
    key = key || c.gesture();
    c.batch(function () {
      list.forEach(function (x) { c.patch(x.id, { anim: x.anim || null }, key); });
      if (page !== undefined) setPage(c, page, key);
    });
    return key;
  }
  function isBackdrop(doc, l) { return l.w * l.h >= doc.width * doc.height * 0.8 && l.x <= doc.width * 0.05 && l.y <= doc.height * 0.05; }
  /* A photo that is a plain rectangle (no mask, rounded corners, border, shadow, turn or cut-out): a slow zoom can stay
     inside its box. Any other photo zooms as a whole, frame and shadow included, so nothing is cut flat. */
  function plainPhoto(l) {
    return !!l && l.type === 'image' && (!l.mask || l.mask === 'none') && !l.maskPath && !l.radius && !(l.border && Number(l.border.width) > 0) && !l.shadow &&
      !l.rotation && !l.removeBg && !l.cutout && !l.model3d && !l.geomap && !l.layerMask;
  }
  /* A one-tap page style: every element (groups as one) gets an entrance, in turn from the back. Backdrops fade in first. */
  function styleAnims(doc, style) {
    var units = unitsOf(doc).filter(function (u) { return u.shown && u.root.type !== 'adjust'; });
    var len = doc.anim && doc.anim.length ? doc.anim.length : 5;
    var movers = units.filter(function (u) { return !isBackdrop(doc, u.root); });
    var step = movers.length > 1 ? clamp((len * 0.45) / movers.length, 0.08, 0.3) : 0;
    var out = [], k = 0;
    units.forEach(function (u) {
      var l = u.root, a;
      var photo = l.type === 'image';
      if (isBackdrop(doc, l)) a = style === 'zoom' && photo ? { in: 'pan', delay: 0, dur: 2, ease: 'inout' } : { in: 'fade', delay: 0, dur: 0.5, ease: 'out' };
      else if (style === 'zoom' && photo && !plainPhoto(l)) a = { in: 'zoom', delay: r2(0.15 + step * k++), dur: 0.9, ease: 'out' };   /* a framed, round or shadowed photo */
      else {
        var d0 = r2(0.15 + step * k++);
        if (style === 'rise') a = { in: 'rise', delay: d0, dur: 0.7, ease: 'out' };
        else if (style === 'fade') a = { in: 'fade', delay: d0, dur: 0.6, ease: 'out' };
        else if (style === 'pop') a = { in: 'pop', delay: d0, dur: 0.8, ease: 'spring' };
        else if (style === 'typewriter') a = l.type === 'text' && !l.tfx && !l.curve ? { in: 'typewriter', delay: d0, dur: clamp(r2(String(l.text || '').length * 0.05), 0.6, 2.4), ease: 'out' } : { in: 'fade', delay: d0, dur: 0.6, ease: 'out' };
        else if (style === 'slide') a = { in: k % 2 ? 'slide-left' : 'slide-right', delay: d0, dur: 0.7, ease: 'out' };
        else a = photo ? { in: 'pan', delay: 0, dur: 2, ease: 'inout' } : { in: 'rise', delay: d0, dur: 0.7, ease: 'out' };
      }
      out.push({ id: l.id, anim: a });
    });
    /* Members of a group move with it. */
    var tops = {};
    out.forEach(function (x) { tops[x.id] = 1; });
    (doc.layers || []).forEach(function (l) { if (!tops[l.id] && l.anim) out.push({ id: l.id, anim: null }); });
    return out;
  }
  function applyStyle(c, style) {
    if (!c.S.project) return;
    var doc = c.doc();
    if (style === 'none') {
      write(c, (doc.layers || []).filter(function (l) { return l.anim; }).map(function (l) { return { id: l.id, anim: null }; }), null);
      return;
    }
    var pa = pageAnim(c) || {};
    write(c, styleAnims(doc, style), { length: pa.length || clamp(Math.max(5, autoLengthFor(doc, style)), 2, 30), style: style });
  }
  function autoLengthFor(doc, style) { var d = JSON.parse(JSON.stringify(doc)); var m = {}; styleAnims(doc, style).forEach(function (x) { m[x.id] = x.anim; }); d.layers.forEach(function (l) { l.anim = m[l.id] || null; }); delete d.anim; return autoLength(d); }
  /* After an element's own change: the page style is now "custom", and a length set by hand grows (in the same undo step)
     when an entrance would end after it, so nothing starts after the page ends. */
  function markCustom(c, key) {
    var pa = pageAnim(c);
    if (!pa || !pa.length) return;
    var d = c.scene._doc, style = pa.style && pa.style !== 'custom' ? 'custom' : pa.style;
    /* grown to the last entrance plus a short hold, in half seconds */
    var grow = needLength(d) > pa.length ? clamp(Math.ceil((lastEnd(d) + 0.8) * 2) / 2, 2, 30) : pa.length;
    if (style !== pa.style || grow !== pa.length) setPage(c, { length: grow, style: style }, key);
  }
  function applyIn(c, ids, inId, key) {
    ids = topIds(c, ids);
    if (!ids.length) return;
    key = key || c.gesture();
    var pre = IN_BY[inId];
    c.batch(function () {
      ids.forEach(function (id, i) {
        var l = c.L(id), cur = animOf(l && l.anim);
        if (!pre) { c.patch(id, { anim: null }, key); return; }
        var a = { in: inId, delay: cur ? cur.delay : r2(0.15 + i * 0.15), dur: cur && cur.in === inId ? cur.dur : pre.dur, ease: cur && cur.in === inId ? cur.ease : pre.ease };
        c.patch(id, { anim: a }, key);
      });
      markCustom(c, key);
    });
    return key;
  }
  /* A slider drag passes its gesture key: every step of the drag joins one undo step (c.batch would end the gesture). */
  function tune(c, ids, part, key) {
    ids = topIds(c, ids);
    function run() {
      ids.forEach(function (id) {
        var cur = animOf((c.L(id) || {}).anim);
        if (!cur) return;
        c.patch(id, { anim: Object.assign(cur, part) }, key);
      });
      markCustom(c, key);
    }
    if (key) run(); else { key = c.gesture(); c.batch(run); }
  }
  /* The selected element's entrance on every text, top to bottom, one after another. */
  function allText(c, from) {
    var base = animOf(from && from.anim) || { in: 'rise', delay: 0.15, dur: 0.7, ease: 'out' };
    var d = c.doc();
    var texts = unitsOf(d).filter(function (u) { return u.root.type === 'text' && u.shown; }).map(function (u) { return u.root; });
    if (!texts.length) { c.toast('There is no text on this page.'); return 0; }
    texts.sort(function (a, b) { return a.y - b.y || a.x - b.x; });
    var key = c.gesture();
    c.batch(function () {
      texts.forEach(function (l, i) {
        var inId = base.in === 'typewriter' && (l.tfx || l.curve) ? 'wipe' : base.in === 'pan' ? 'fade' : base.in;
        c.patch(l.id, { anim: { in: inId, delay: r2(Math.min(10, base.delay + i * 0.25)), dur: base.dur, ease: base.ease } }, key);
      });
      markCustom(c, key);
    });
    return texts.length;
  }

  /* ---------- Easing and motion ---------- */
  var EASE = {
    out: function (t) { return 1 - Math.pow(1 - t, 3); },
    inout: function (t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; },
    spring: function (t) { return t >= 1 ? 1 : 1 - Math.exp(-6.2 * t) * Math.cos(9.5 * t); }
  };
  var FILTER = (function () { try { var x = document.createElement('canvas').getContext('2d'); return !!x && typeof x.filter === 'string' && (x.filter = 'blur(2px)', x.filter === 'blur(2px)'); } catch (e) { return false; } })();

  /* ---------- Sprites ---------- */
  function release(cv) { if (cv && cv.getContext) { cv.width = 1; cv.height = 1; } }
  /* Crops a transparent picture to what it covers ({ cv, x, y, w, h } in page pixels at this scale), or null when empty. */
  function trim(cv) {
    var w = cv.width, h = cv.height;
    var x = cv.getContext('2d');
    var data;
    try { data = x.getImageData(0, 0, w, h).data; } catch (e) { return { cv: cv, x: 0, y: 0, w: w, h: h }; }
    var u = new Uint32Array(data.buffer, data.byteOffset, w * h);
    var top = -1, bottom = -1, left = w, right = -1, i, j, row;
    for (j = 0; j < h && top < 0; j++) { row = j * w; for (i = 0; i < w; i++) if (u[row + i]) { top = j; break; } }
    if (top < 0) { release(cv); return null; }
    for (j = h - 1; j >= top && bottom < 0; j--) { row = j * w; for (i = 0; i < w; i++) if (u[row + i]) { bottom = j; break; } }
    for (j = top; j <= bottom; j++) {
      row = j * w;
      for (i = 0; i < left; i++) if (u[row + i]) { left = i; break; }
      for (i = w - 1; i > right; i--) if (u[row + i]) { right = i; break; }
    }
    var bw = right - left + 1, bh = bottom - top + 1;
    if (bw * bh > w * h * 0.85) return { cv: cv, x: 0, y: 0, w: w, h: h };
    var out = document.createElement('canvas');
    out.width = bw; out.height = bh;
    out.getContext('2d').drawImage(cv, -left, -top);
    release(cv);
    return { cv: out, x: left, y: top, w: bw, h: bh };
  }
  function cancelled() { var e = new Error('Cancelled'); e.cancelled = true; return e; }
  var RTL = /[֐-ࣿיִ-﷿ﹰ-﻿]/;
  function blendOfUnit(r) { return r && r.type !== 'group' && r.blend && r.blend !== 'source-over' && r.blend !== 'normal' ? r.blend : null; }

  /* Typewriter: where the finished text has ink. Lines are bands of rows with ink (a dot or an accent joins the nearest
     line); in each line, the runs of columns with ink are the letters (letters that touch are one run). The text is drawn
     once, finished, and revealed run after run with a clip, so it never moves, re-wraps or shows a half-typed field.
     → { lines: [{ top, bot, cuts }], total, rtl } in the picture's pixels, or null when there is no ink. */
  function inkSteps(cv, rtl) {
    var w = cv.width, h = cv.height, data;
    try { data = cv.getContext('2d').getImageData(0, 0, w, h).data; } catch (e) { return null; }
    var x, y, o;
    var bands = [], b = null;
    for (y = 0; y < h; y++) {
      var ink = false;
      for (x = 0, o = y * w * 4 + 3; x < w; x++, o += 4) if (data[o] > 40) { ink = true; break; }
      if (ink) { if (!b) { b = { y0: y, y1: y }; bands.push(b); } else b.y1 = y; } else b = null;
    }
    if (!bands.length) return null;
    var tall = 0;
    bands.forEach(function (q) { tall = Math.max(tall, q.y1 - q.y0 + 1); });
    var lines = bands.filter(function (q) { return q.y1 - q.y0 + 1 >= tall * 0.4; });
    bands.forEach(function (q) {
      if (lines.indexOf(q) >= 0) return;
      var best = null, bd = Infinity;
      lines.forEach(function (L) { var d = q.y1 < L.y0 ? L.y0 - q.y1 : q.y0 > L.y1 ? q.y0 - L.y1 : 0; if (d < bd) { bd = d; best = L; } });
      if (best) { best.y0 = Math.min(best.y0, q.y0); best.y1 = Math.max(best.y1, q.y1); }
    });
    lines.sort(function (p, q) { return p.y0 - q.y0; });
    var total = 0;
    var out = lines.map(function (L, i) {
      var cols = new Uint8Array(w);
      for (y = L.y0; y <= L.y1; y++) for (x = 0, o = y * w * 4 + 3; x < w; x++, o += 4) if (data[o] > 40) cols[x] = 1;
      var runs = [], s = -1;
      for (x = 0; x <= w; x++) { var on = x < w && cols[x]; if (on && s < 0) s = x; else if (!on && s >= 0) { runs.push([s, x]); s = -1; } }
      var cuts = [];
      if (rtl) for (var k = runs.length - 1; k >= 0; k--) cuts.push(k > 0 ? (runs[k][0] + runs[k - 1][1]) / 2 : -1e5);
      else for (var j = 0; j < runs.length; j++) cuts.push(j < runs.length - 1 ? (runs[j][1] + runs[j + 1][0]) / 2 : 1e5);
      total += cuts.length;
      return { top: i ? (lines[i - 1].y1 + 1 + L.y0) / 2 : -1e5, bot: i < lines.length - 1 ? (L.y1 + 1 + lines[i + 1].y0) / 2 : 1e5, cuts: cuts };
    });
    return total ? { lines: out, total: total, rtl: !!rtl } : null;
  }
  /* The clip that shows the first n letters (in the picture's pixels). */
  function revealPath(ctx, tw, n) {
    ctx.beginPath();
    for (var i = 0; i < tw.lines.length && n > 0; i++) {
      var L = tw.lines[i], k = L.cuts.length;
      if (n >= k) { ctx.rect(-1e5, L.top, 2e5, L.bot - L.top); n -= k; continue; }
      var cut = L.cuts[n - 1];
      if (tw.rtl) ctx.rect(cut, L.top, 1e5 - cut, L.bot - L.top); else ctx.rect(-1e5, L.top, cut + 1e5, L.bot - L.top);
      n = 0;
    }
  }

  /* Builds the player for one page: { W, H, length, end, draw(ctx, t), busy(t), release() }. o: { small, signal, onProgress(f) }
     - The background and every run of layers that do not move are one picture each; every moving unit (a group as one) is
       its own picture, cropped to what it covers. Back to front, so the stacking order is kept.
     - A layer with a blend mode (multiply, screen…) is its own picture and is drawn with that blend, onto what is under it.
     - An adjustment layer that is not clipped changes everything under it: it is drawn into every picture below it. */
  function build(c, doc, scale, o) {
    o = o || {};
    var K = KIT();
    if (!K) return Promise.reject(new Error('The download tools are not ready yet. Try again in a moment.'));
    var W = Math.max(2, Math.round(doc.width * scale)), Hh = Math.max(2, Math.round(doc.height * scale));
    var len = lengthOf(doc);
    var units = unitsOf(doc);
    var byId = {}, at = {};
    doc.layers.forEach(function (l, i) { byId[l.id] = l; at[l.id] = i; });
    var jobs = [], run = [], base = true, adjusts = [];
    function flush() { if (run.length || base) jobs.push({ kind: 'static', ids: run, bg: base }); run = []; base = false; }
    units.forEach(function (u) {
      if (u.adjust) {
        if (base) { run = run.concat(u.ids); return; }
        flush();
        adjusts.push({ ids: u.ids, at: at[u.root.id] });
        return;
      }
      var ub = blendOfUnit(u.root);
      if (!u.anim || !u.shown) {
        if (ub && !base) { flush(); jobs.push({ kind: 'static', ids: u.ids, blend: ub, root: u.root.id }); return; }
        run = run.concat(u.ids);
        return;
      }
      flush();
      var a = u.anim;
      var only = u.ids.length === 1 ? byId[u.ids[0]] : null;
      var typeOk = only && only.type === 'text' && !only.tfx && !only.curve;
      if (a.in === 'typewriter' && !typeOk) a = Object.assign({}, a, { in: 'wipe' });
      jobs.push({ kind: 'anim', ids: u.ids, anim: a, blend: ub, root: u.root.id, text: a.in === 'typewriter' ? only : null,
        plain: a.in === 'pan' && (isBackdrop(doc, u.root) || plainPhoto(u.root)) });
    });
    flush();
    /* An adjustment layer above a picture is drawn into it. */
    jobs.forEach(function (j) {
      var top = -1;
      j.ids.forEach(function (id) { top = Math.max(top, at[id]); });
      adjusts.forEach(function (q) { if (q.at > top) j.ids = j.ids.concat(q.ids); });
    });
    var count = jobs.length + jobs.filter(function (j) { return j.text; }).length, doneN = 0;
    var fs = K.frameScene(c, doc, !!o.small);
    var all = [];
    function sub(ids, patch) {
      var set = {};
      ids.forEach(function (id) { set[id] = 1; });
      return Object.assign({}, doc, { layers: doc.layers.filter(function (l) { return set[l.id]; }).map(function (l) { var x = Object.assign({}, l); delete x.anim; if (patch && patch[l.id]) Object.assign(x, patch[l.id]); return x; }) });
    }
    function tick() { doneN++; if (o.onProgress) o.onProgress(doneN / count); }
    function check() { if (o.signal && o.signal.cancelled) throw cancelled(); }
    function draw1(d, bg) {
      check();
      return fs.render(d, scale, { includeBackground: !!bg }).then(function (cv) {
        tick();
        if (bg) return { cv: cv, x: 0, y: 0, w: cv.width, h: cv.height };
        return trim(cv);
      }).then(function (sp) { if (sp) all.push(sp.cv); return sp; });
    }
    var chain = Promise.resolve();
    jobs.forEach(function (j) {
      chain = chain.then(function () {
        if (j.kind === 'static' && !j.ids.length && !j.bg) return;
        var p = null;
        /* The blend is drawn when the picture goes onto the page, so the picture itself is plain. */
        if (j.blend) { p = {}; p[j.root] = { blend: 'source-over' }; }
        return draw1(sub(j.ids, p), j.bg).then(function (sp) { j.sp = sp; });
      });
      if (j.text) {
        /* Where the letters are, from the text alone: unturned, without its shadow or box. */
        chain = chain.then(function () {
          check();
          var p = {};
          p[j.text.id] = { rotation: 0, shadow: null, background: null, blend: 'source-over' };
          return fs.render(sub([j.text.id], p), scale, { includeBackground: false }).then(function (cv) {
            tick();
            j.tw = inkSteps(cv, j.text.dir === 'rtl' || RTL.test(String(j.text.text || '')));
            release(cv);
            if (!j.tw || j.tw.total < 2) { j.tw = null; j.anim = Object.assign({}, j.anim, { in: 'wipe' }); }
            else if (j.text.rotation) { var l = j.text; j.tw.rot = l.rotation * Math.PI / 180; j.tw.cx = (l.x + l.w / 2) * scale; j.tw.cy = (l.y + l.h / 2) * scale; }
          });
        });
      }
    });
    function fail(err) { fs.destroy(); all.forEach(release); throw err; }
    return chain.then(function () {
      fs.destroy();
      var end = 0;
      jobs.forEach(function (j) { if (j.kind === 'anim') end = Math.max(end, endOf(j.anim, len)); });
      var k = W / 1080, dist = Math.max(12, Hh * 0.06), side = Math.max(16, W * 0.14);
      function blit(ctx, sp) { ctx.drawImage(sp.cv, sp.x, sp.y); }
      function drawAnim(ctx, j, t) {
        var sp = j.sp, a = j.anim;
        if (!sp) return;
        if (a.in === 'pan') {
          var q = clamp01((t - a.delay) / Math.max(0.5, len - a.delay));
          var s0 = 1.1 - 0.1 * EASE.inout(q);
          ctx.save();
          if (j.blend) ctx.globalCompositeOperation = j.blend;
          /* A plain photo zooms inside its box; a framed, round or shadowed one zooms as a whole. */
          if (j.plain) { ctx.beginPath(); ctx.rect(sp.x, sp.y, sp.w, sp.h); ctx.clip(); }
          var cx0 = sp.x + sp.w / 2, cy0 = sp.y + sp.h / 2;
          ctx.translate(cx0, cy0); ctx.scale(s0, s0); ctx.translate(-cx0, -cy0);
          blit(ctx, sp);
          ctx.restore();
          return;
        }
        var p = (t - a.delay) / a.dur;
        if (p <= 0) return;
        if (p >= 1) { if (j.blend) { ctx.save(); ctx.globalCompositeOperation = j.blend; blit(ctx, sp); ctx.restore(); } else blit(ctx, sp); return; }
        var e = (EASE[a.ease] || EASE.out)(p), cx = sp.x + sp.w / 2, cy = sp.y + sp.h / 2, sc;
        ctx.save();
        if (j.blend) ctx.globalCompositeOperation = j.blend;
        switch (a.in) {
          case 'fade': ctx.globalAlpha = e; break;
          case 'rise': ctx.globalAlpha = EASE.out(clamp01(p * 1.8)); ctx.translate(0, (1 - e) * dist); break;
          case 'drop': ctx.globalAlpha = EASE.out(clamp01(p * 1.8)); ctx.translate(0, -(1 - e) * dist); break;
          case 'slide-left': ctx.globalAlpha = EASE.out(clamp01(p * 1.8)); ctx.translate((1 - e) * side, 0); break;
          case 'slide-right': ctx.globalAlpha = EASE.out(clamp01(p * 1.8)); ctx.translate(-(1 - e) * side, 0); break;
          case 'pop': ctx.globalAlpha = clamp01(p * 4); sc = 0.5 + 0.5 * e; ctx.translate(cx, cy); ctx.scale(sc, sc); ctx.translate(-cx, -cy); break;
          case 'zoom': ctx.globalAlpha = e; sc = 1 + 0.35 * (1 - e); ctx.translate(cx, cy); ctx.scale(sc, sc); ctx.translate(-cx, -cy); break;
          case 'wipe': ctx.beginPath(); ctx.rect(sp.x - 1, sp.y - 1, (sp.w + 2) * e, sp.h + 2); ctx.clip(); break;
          case 'blur': ctx.globalAlpha = EASE.out(clamp01(p * 1.5)); if (FILTER) ctx.filter = 'blur(' + r2((1 - e) * 16 * k) + 'px)'; break;
          case 'typewriter': {
            /* Letter by letter at an even pace (the feel does not apply), the finished text revealed by a clip. */
            var tw = j.tw, n = Math.floor(clamp01(p) * (tw.total + 1));
            if (n <= 0) { ctx.restore(); return; }
            if (n < tw.total) {
              if (tw.rot) { ctx.translate(tw.cx, tw.cy); ctx.rotate(tw.rot); ctx.translate(-tw.cx, -tw.cy); }
              revealPath(ctx, tw, n);
              ctx.clip();
              if (tw.rot) { ctx.translate(tw.cx, tw.cy); ctx.rotate(-tw.rot); ctx.translate(-tw.cx, -tw.cy); }
            }
            break;
          }
          default: ctx.globalAlpha = e;
        }
        blit(ctx, sp);
        ctx.restore();
      }
      var movers = jobs.filter(function (j) { return j.kind === 'anim'; });
      return {
        W: W, H: Hh, length: len, end: end,
        /* Draws the page at time t (seconds) in the canvas's current transform. */
        draw: function (ctx, t) {
          ctx.save();
          ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
          if (FILTER) ctx.filter = 'none';
          ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, W, Hh);
          jobs.forEach(function (j) {
            if (j.kind !== 'static') { drawAnim(ctx, j, t); return; }
            if (!j.sp) return;
            if (j.blend) { ctx.save(); ctx.globalCompositeOperation = j.blend; blit(ctx, j.sp); ctx.restore(); } else blit(ctx, j.sp);
          });
          ctx.restore();
        },
        /* The time after which nothing moves (a frame is then the finished design). */
        still: function (t) { return t >= end; },
        /* What moves at t: 2 an entrance, 1 only a slow zoom, 0 nothing. */
        busy: function (t) {
          var b = 0;
          movers.forEach(function (j) {
            var a = j.anim;
            if (a.in === 'pan') { if (t < len && b < 1) b = 1; }
            else if (t > a.delay - 0.08 && t < a.delay + a.dur + 0.05) b = 2;
          });
          return b;
        },
        /* Pixels held by the pictures (memory: about 4 bytes each). */
        pixels: function () { return all.reduce(function (n, cv) { return n + cv.width * cv.height; }, 0); },
        release: function () { all.forEach(release); all = []; jobs.forEach(function (j) { j.sp = null; j.tw = null; }); }
      };
    }, fail);
  }

  /* ---------- Play on the canvas ---------- */
  var PL = { token: 0, raf: 0, player: null, cv: null, playing: false, preparing: false };
  function pageRect(c) {
    var v = c.E.sceneEl && c.E.sceneEl.querySelector('canvas.le-view');
    if (!v) return null;
    var sr = c.E.stage.getBoundingClientRect(), vr = v.getBoundingClientRect();
    var z = c.scene.zoom ? c.scene.zoom() : 1;
    var view = c.S.view || {};
    var px = typeof c.scene._panX === 'number' ? c.scene._panX : (view.panX || 0), py = typeof c.scene._panY === 'number' ? c.scene._panY : (view.panY || 0);
    var d = c.scene._doc || c.doc();
    return { x: vr.left - sr.left + px, y: vr.top - sr.top + py, w: d.width * z, h: d.height * z };
  }
  function stop(c, quiet) {
    PL.token++;
    if (PL.raf) cancelAnimationFrame(PL.raf);
    PL.raf = 0;
    if (PL.player) { PL.player.release(); PL.player = null; }
    if (PL.cv) { var cv = PL.cv; PL.cv = null; cv.classList.add('is-out'); setTimeout(function () { release(cv); cv.remove(); }, quiet ? 0 : 180); }
    var was = PL.playing || PL.preparing;
    PL.playing = false; PL.preparing = false;
    c = c || window.LEStudio;
    if (c && c.E && c.E.stage) c.E.stage.classList.remove('sxa-playing');
    if (was) paintState(c);
  }
  function play(c, o) {
    o = o || {};
    icons(c);
    if (!c.S.project) return Promise.resolve(false);
    if (PL.playing || PL.preparing) { stop(c); return Promise.resolve(false); }
    var d = c.doc();
    if (!hasAnim(d)) { c.toast('Nothing moves on this page yet. Pick a style in Animate.', { action: { label: 'Animate', fn: function () { openPanel(c, 'page'); } } }); return Promise.resolve(false); }
    /* Under reduce motion nothing plays by itself (autoPlay), but a Play the person asks for does. */
    var rect = pageRect(c);
    if (!rect || rect.w < 4) return Promise.resolve(false);
    if (c.scene._commitEdit) c.scene._commitEdit(true);
    var my = ++PL.token;
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    var scale = Math.min(1, 1280 / Math.max(d.width, d.height), (rect.w * dpr) / d.width);
    PL.preparing = true;
    paintState(c);
    return build(c, d, scale, { small: true }).then(function (pl) {
      if (my !== PL.token) { pl.release(); return false; }
      PL.preparing = false;
      PL.player = pl;
      var r = pageRect(c) || rect;
      var cv = document.createElement('canvas');
      cv.className = 'sxa-overlay';
      cv.setAttribute('aria-hidden', 'true');
      cv.width = pl.W; cv.height = pl.H;
      cv.style.left = Math.round(r.x) + 'px'; cv.style.top = Math.round(r.y) + 'px';
      cv.style.width = r.w + 'px'; cv.style.height = r.h + 'px';
      c.E.stage.appendChild(cv);
      PL.cv = cv;
      var ctx = cv.getContext('2d');
      pl.draw(ctx, 0);
      c.E.stage.classList.add('sxa-playing');
      PL.playing = true;
      paintState(c);
      var until = Math.min(pl.length, Math.max(pl.end + 0.8, 1.2));
      var t0 = performance.now(), lastLabel = -1;
      return new Promise(function (resolve) {
        (function tick() {
          if (my !== PL.token) { resolve(false); return; }
          var t = (performance.now() - t0) / 1000;
          pl.draw(ctx, Math.min(t, until));
          var tenth = Math.floor(t * 10);
          if (tenth !== lastLabel) { lastLabel = tenth; progressLabel(c, t, until); }
          if (t >= until) { setTimeout(function () { if (my === PL.token) stop(c); resolve(true); }, 260); return; }
          PL.raf = requestAnimationFrame(tick);
        })();
      });
    }, function (err) {
      if (my === PL.token) { PL.preparing = false; paintState(c); c.toast((err && err.message) || 'The preview did not start.'); }
      return false;
    });
  }

  /* ---------- The "Animated" chip under the page, and the Play buttons' state ---------- */
  var CHIP = null;
  function chipEl(c) {
    if (CHIP && CHIP.isConnected) return CHIP;
    CHIP = c.h('<button type="button" class="sxa-chip" data-cmd="animPreview" data-le-help="animate.play" data-le-help-at="none" hidden></button>');
    c.E.stage.appendChild(CHIP);
    return CHIP;
  }
  function chipHtml(c) {
    var d = c.scene._doc;
    if (PL.preparing) return c.ic('play') + '<span>Getting ready…</span>';
    if (PL.playing) return c.ic('stop') + '<span>Stop</span><small class="sxa-chip-t"></small>';
    return c.ic('play') + '<span>Animated</span><small>' + r2(lengthOf(d)) + ' s</small>';
  }
  var chipRaf = 0;
  function paintChip(c) {
    if (chipRaf) return;
    chipRaf = requestAnimationFrame(function () {
      chipRaf = 0;
      c = c || window.LEStudio;
      if (!c || !c.E || !c.E.stage) return;
      var d = c.scene._doc;
      var on = !!(c.S.project && hasAnim(d) && !c.S.preview);
      var b = chipEl(c);
      if (!on && !PL.playing) { b.hidden = true; return; }
      icons(c);
      var html = chipHtml(c);
      if (b._html !== html) { b.innerHTML = html; b._html = html; }
      b.setAttribute('aria-label', PL.playing ? 'Stop the preview' : 'Play the animation');
      b.setAttribute('aria-pressed', String(!!PL.playing));
      b.hidden = false;
      var phone = c.isPhone && c.isPhone();
      var r = pageRect(c);
      var sr = c.E.stage.getBoundingClientRect();
      b.style.bottom = ''; b.style.transform = 'none';
      if (!r) { b.style.left = '8px'; b.style.top = Math.max(8, sr.height - (b.offsetHeight || 44) - 8) + 'px'; return; }
      var m = 8, bw, bh;
      function at(x, y) { return { x: clamp(x, m, sr.width - bw - m), y: clamp(y, m, sr.height - bh - m) }; }
      function over(p) { var w = Math.max(0, Math.min(p.x + bw, r.x + r.w) - Math.max(p.x, r.x)), hh = Math.max(0, Math.min(p.y + bh, r.y + r.h) - Math.max(p.y, r.y)); return w * hh; }
      /* Under the page when there is room; on a phone (a sheet open, little stage) wherever it covers the least of the
         page, and as a round play button beside the page when the full chip would cover it. */
      function place() {
        bw = b.offsetWidth || 120; bh = b.offsetHeight || 32;
        var cands = [at(r.x + r.w / 2 - bw / 2, r.y + r.h + (phone ? 8 : 12))];
        if (phone) cands.push(at(r.x + r.w / 2 - bw / 2, r.y - bh - 8), at(r.x - bw - m, r.y + r.h - bh), at(r.x + r.w + m, r.y + r.h - bh), at(m, sr.height - bh - m), at(sr.width - bw - m, sr.height - bh - m));
        var best = cands[0], bo = over(best);
        cands.forEach(function (p) { var v = over(p); if (v < bo - 1) { bo = v; best = p; } });
        return { p: best, over: bo };
      }
      b.classList.remove('is-compact');
      var spot = place();
      if (phone && spot.over > 0) { b.classList.add('is-compact'); m = 4; var small = place(); if (small.over < spot.over) spot = small; else b.classList.remove('is-compact'); }
      b.style.left = Math.round(spot.p.x) + 'px'; b.style.top = Math.round(spot.p.y) + 'px';
    });
  }
  function progressLabel(c, t, until) {
    var s = CHIP && CHIP.querySelector('.sxa-chip-t');
    if (s) s.textContent = Math.min(until, t).toFixed(1) + ' s';
  }
  function paintState(c) {
    c = c || window.LEStudio;
    if (!c) return;
    paintChip(c);
    var b = c.E && c.E.panelBody && c.E.panelBody.querySelector('.sxa-play');
    if (b) {
      b.setAttribute('aria-pressed', String(!!PL.playing));
      b.innerHTML = c.ic(PL.playing ? 'stop' : 'play') + '<span>' + (PL.preparing ? 'Getting ready…' : PL.playing ? 'Stop' : 'Play') + '</span>';
    }
  }

  /* ---------- The Animate panel ---------- */
  /* The view follows the selection (something selected: Selected; nothing: Whole page) until a tab is chosen by hand. */
  var ST = { view: null, selKey: null };
  function selKey(c) { return (c.sel() || []).join(','); }
  function openPanel(c, view) { ST.view = view || null; ST.selKey = view ? selKey(c) : null; if (c.S.panel === 'animate') c.renderPanel(true); else c.openPanel('animate'); }
  /* A still mark of each motion in the tile's corner, so the tiles differ even when nothing moves (reduce motion). */
  var CUES = {
    fade: '<circle cx="3.5" cy="8" r="1.7" fill="currentColor" stroke="none" fill-opacity=".3"/><circle cx="8" cy="8" r="1.7" fill="currentColor" stroke="none" fill-opacity=".62"/><circle cx="12.5" cy="8" r="1.7" fill="currentColor" stroke="none"/>',
    rise: '<path d="M8 13.5V3M4 7l4-4 4 4"/>',
    drop: '<path d="M8 2.5V13M4 9l4 4 4-4"/>',
    'slide-left': '<path d="M13.5 8H3M7 4L3 8l4 4"/>',
    'slide-right': '<path d="M2.5 8H13M9 4l4 4-4 4"/>',
    slide: '<path d="M2.5 8h11M5.5 5L2.5 8l3 3M10.5 5l3 3-3 3"/>',
    pop: '<path d="M8 2v2.5M8 11.5V14M2 8h2.5M11.5 8H14M3.8 3.8l1.7 1.7M10.5 10.5l1.7 1.7M12.2 3.8l-1.7 1.7M5.5 10.5l-1.7 1.7"/>',
    zoom: '<path d="M2.5 6V2.5H6M13.5 6V2.5H10M2.5 10v3.5H6M13.5 10v3.5H10"/>',
    wipe: '<path d="M3 2.5v11"/><path d="M6.5 8H13M10.5 5.5L13 8l-2.5 2.5"/>',
    typewriter: '<path d="M8 3v10M5.5 2.5h5M5.5 13.5h5"/>',
    blur: '<circle cx="8" cy="8" r="2.6"/><circle cx="8" cy="8" r="5.6" stroke-dasharray="1.6 2.1"/>',
    pan: '<circle cx="7" cy="7" r="4.2"/><path d="M10.2 10.2l3.6 3.6"/>'
  };
  CUES.pageZoom = CUES.pan;
  function cue(id) { return CUES[id] ? '<span class="sxa-cue"><svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">' + CUES[id] + '</svg></span>' : ''; }
  function artIn(id) {
    if (id === 'none') return '<span class="sxa-art" aria-hidden="true"><i class="sxa-m sxa-none"></i></span>';
    if (id === 'typewriter') return '<span class="sxa-art" aria-hidden="true"><i class="sxa-m sxa-type"><b>T</b><b>y</b><b>p</b><b>e</b></i>' + cue(id) + '</span>';
    if (id === 'pan') return '<span class="sxa-art sxa-art-photo" aria-hidden="true"><i class="sxa-m sxa-m-pan"></i>' + cue(id) + '</span>';
    return '<span class="sxa-art" aria-hidden="true"><i class="sxa-m sxa-m-' + id + '">Aa</i>' + cue(id) + '</span>';
  }
  function artStyle(id) {
    if (id === 'none') return artIn('none');   /* the same "nothing" mark as Selected › None */
    return '<span class="sxa-art sxa-art-page sxa-ps-' + id + '" aria-hidden="true"><i class="sxa-p1"></i><i class="sxa-p2"></i><i class="sxa-p3"></i>' + cue(id === 'zoom' ? 'pageZoom' : id) + '</span>';
  }
  function tile(c, kind, id, name, pressed, fn) {
    var b = c.h('<button type="button" class="sxa-tile" data-' + kind + '="' + id + '" aria-pressed="' + !!pressed + '" data-le-help="animate.' + (kind === 'style' ? 'style.' : 'in.') + id + '" data-le-help-at="none">' +
      (kind === 'style' ? artStyle(id) : artIn(id)) + '<span class="sxa-name"></span></button>');
    b.querySelector('.sxa-name').textContent = name;
    b.onclick = function () { fn(id, b); if (VIEW) VIEW.sync(); };
    return b;
  }
  function selUnits(c) { return topIds(c, c.sel()); }
  function common(c, ids, k) {
    var v;
    for (var i = 0; i < ids.length; i++) {
      var a = animOf((c.L(ids[i]) || {}).anim);
      var x = a ? a[k] : null;
      if (i === 0) v = x; else if (v !== x) return undefined;
    }
    return v;
  }
  /* A tap on a style or an entrance shows it at once (not under reduce motion). */
  function autoPlay(c) { if (!reduced()) setTimeout(function () { if (!PL.playing && !PL.preparing) play(c); }, 60); }

  P.animate = {
    title: 'Animate', eyebrow: 'Video and GIF', select: true,
    render: function (c, body) {
      icons(c);
      if (P._u && P._u.needProject && P._u.needProject(c, body)) return;
      var ids = selUnits(c);
      if (ST.selKey !== selKey(c)) { ST.view = null; ST.selKey = selKey(c); }
      var view = ST.view || (ids.length ? 'sel' : 'page');
      ST.view = view;
      var pk = LE.pk;
      body.classList.add('sxa-body');
      var top = c.h('<div class="sxa-top"></div>');
      body.appendChild(top);
      var segHost = c.h('<div class="sxa-seg" data-le-help="animate.views" data-le-help-at="none"></div>');
      top.appendChild(segHost);
      var pagePane = c.h('<div class="sxa-pane" data-view="page"></div>'), selPane = c.h('<div class="sxa-pane" data-view="sel"></div>');
      pk.seg(segHost, [{ id: 'page', label: 'Whole page', panel: pagePane }, { id: 'sel', label: 'Selected', panel: selPane }], { value: view, label: 'What to animate', onChange: function (v) { ST.view = v; } });
      var playRow = c.h('<div class="sxa-playrow"></div>');
      var playBtn = c.h('<button type="button" class="btn btn-secondary sxa-play" data-le-help="animate.play" data-le-help-at="none" aria-pressed="false"></button>');
      playBtn.onclick = function () { if (PL.playing || PL.preparing) stop(c); else play(c); };
      playRow.appendChild(playBtn);
      var info = c.h('<span class="sxa-info" aria-live="polite"></span>');
      playRow.appendChild(info);
      top.appendChild(playRow);
      body.appendChild(pagePane);
      body.appendChild(selPane);
      if (reduced()) playRow.appendChild(c.h('<p class="sx-note sxa-rm">This device asks for less motion, so nothing plays by itself. Tap Play to see it once.</p>'));
      var d = c.doc();
      if (d.carousel && d.carousel.slides > 1) body.insertBefore(c.h('<p class="sx-note sxa-note">This page is a carousel: it moves as one wide picture. To give each slide its own motion, make each slide a page.</p>'), pagePane);
      renderPage(c, pagePane, pk);
      renderSel(c, selPane, pk, ids);
      pk.footer(body, { label: 'Download video or GIF', icon: ICONS.film, help: 'animate.download', onClick: function () { stop(c, true); c.openPanel('export', { tab: 'motion' }); } });
      function sync() {
        var dd = c.scene._doc;
        info.textContent = hasAnim(dd) ? r2(lengthOf(dd)) + ' s' + (dd.anim && dd.anim.style && dd.anim.style !== 'custom' ? ' · ' + (STYLES.filter(function (s) { return s.id === dd.anim.style; })[0] || {}).name : '') : 'Nothing moves yet';
        playBtn.disabled = !hasAnim(dd);
        var style = hasAnim(dd) ? (dd.anim && dd.anim.style) || 'custom' : 'none';
        [].forEach.call(pagePane.querySelectorAll('[data-style]'), function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-style') === style)); });
        var cur = ids.length ? common(c, ids, 'in') : undefined;
        [].forEach.call(selPane.querySelectorAll('[data-in]'), function (b) { var v = b.getAttribute('data-in'); b.setAttribute('aria-pressed', String(cur === undefined ? false : v === 'none' ? cur === null : v === cur)); });
        if (selPane._sync) selPane._sync();
        if (pagePane._sync) pagePane._sync();
        paintState(c);
      }
      VIEW = { sync: sync };
      sync();
    },
    doc: function (c) { if (VIEW) VIEW.sync(); },
    close: function (c) { VIEW = null; c.E.panelBody.classList.remove('sxa-body'); }
  };
  var VIEW = null;
  function renderPage(c, host, pk) {
    var grid = c.h('<div class="sxa-tiles sxa-tiles-page" role="group" aria-label="Page styles"></div>');
    STYLES.forEach(function (s) {
      grid.appendChild(tile(c, 'style', s.id, s.name, false, function (id) { applyStyle(c, id); autoPlay(c); }));
    });
    grid.appendChild(tile(c, 'style', 'none', 'None', false, function () { stop(c, true); applyStyle(c, 'none'); c.toast('Animation removed from this page.'); }));
    host.appendChild(grid);
    var lenHost = c.h('<div class="sxa-len"></div>');
    host.appendChild(lenHost);
    var key = null;
    var sl = pk.slider(lenHost, { label: 'Length', min: 2, max: 30, step: 0.5, value: lengthOf(c.doc()), unit: ' s', help: 'animate.length',
      onInput: function (v) { if (!key) key = c.gesture(); var pa = pageAnim(c) || {}; setPage(c, { length: v, style: pa.style || (hasAnim(c.scene._doc) ? 'custom' : undefined) }, key); },
      onChange: function () { key = null; } });
    sl.el.setAttribute('data-sxa', 'length');
    var longer = c.h('<p class="sx-note sxa-longer" aria-live="polite" hidden></p>');
    lenHost.appendChild(longer);
    host.appendChild(c.h('<p class="sx-note">Each element comes in after the one behind it. Change one on its own in Selected.</p>'));
    host._sync = function () {
      var dd = c.scene._doc;
      if (document.activeElement !== sl.input) sl.set(lengthOf(dd));
      var txt = longerNote(dd);
      longer.hidden = !txt;
      if (txt && longer.textContent !== txt) longer.textContent = txt;
    };
  }
  function renderSel(c, host, pk, ids) {
    if (!ids.length) {
      pk.empty(host, { title: 'Select something on the page', text: 'Tap a photo, text or shape to give it its own entrance.', icon: 'plus', action: { label: 'Animate the whole page', onClick: function () { ST.view = 'page'; c.renderPanel(true); } } });
      return;
    }
    var hasPhoto = ids.some(function (id) { var l = c.L(id); return l && l.type === 'image'; });
    var hasText = ids.some(function (id) { var l = c.L(id); return l && l.type === 'text'; });
    var grid = c.h('<div class="sxa-tiles" role="group" aria-label="Entrances"></div>');
    grid.appendChild(tile(c, 'in', 'none', 'None', false, function () { applyIn(c, ids, 'none'); stop(c, true); }));
    INS.forEach(function (x) {
      if (x.id === 'pan' && !hasPhoto) return;
      if (x.id === 'typewriter' && !hasText) return;
      grid.appendChild(tile(c, 'in', x.id, x.name, false, function (id) { applyIn(c, ids, id); autoPlay(c); }));
    });
    host.appendChild(grid);
    var tuneHost = c.h('<div class="sxa-tune"></div>');
    host.appendChild(tuneHost);
    var key = null;
    function k() { if (!key) key = c.gesture(); return key; }
    function end() { key = null; }
    var delay = pk.slider(tuneHost, { label: 'Delay', min: 0, max: 10, step: 0.1, value: common(c, ids, 'delay') || 0, unit: ' s', help: 'animate.delay', onInput: function (v) { tune(c, ids, { delay: v }, k()); }, onChange: end });
    delay.el.setAttribute('data-sxa', 'delay');
    var speed = pk.slider(tuneHost, { label: 'Speed', min: 0.2, max: 4, step: 0.1, value: common(c, ids, 'dur') || 0.7, unit: ' s', help: 'animate.speed', onInput: function (v) { tune(c, ids, { dur: v }, k()); }, onChange: end });
    speed.el.setAttribute('data-sxa', 'speed');
    var feelHost = c.h('<div class="sxa-feel" data-le-help="animate.feel" data-le-help-at="none"><span class="sxa-lab">Feel</span></div>');
    tuneHost.appendChild(feelHost);
    var feel = pk.seg(feelHost, FEELS, { value: common(c, ids, 'ease') || 'out', label: 'Feel', onChange: function (v) { tune(c, ids, { ease: v }); autoPlay(c); } });
    var acts = c.h('<div class="sxa-acts"></div>');
    var all = c.h('<button type="button" class="btn btn-secondary sxa-alltext" data-le-help="animate.alltext"><span>Apply to all text</span></button>');
    all.onclick = function () { var n = allText(c, c.L(ids[0])); if (n) { c.toast('The same entrance on ' + n + ' text' + (n > 1 ? 's, one after another.' : '.')); autoPlay(c); } };
    acts.appendChild(all);
    tuneHost.appendChild(acts);
    host._sync = function () {
      var on = common(c, ids, 'in');
      tuneHost.classList.toggle('is-off', !on);
      [delay, speed].forEach(function (s) { s.input.disabled = !on; });
      if (document.activeElement !== delay.input) delay.set(common(c, ids, 'delay') || 0);
      if (document.activeElement !== speed.input) speed.set(common(c, ids, 'dur') || 0.7);
      var e = common(c, ids, 'ease');
      if (e) feel.set(e, true);
    };
  }

  /* ---------- Download › Video & GIF ---------- */
  var MO = null;
  function mOpts(c) {
    if (!MO) MO = Object.assign({ format: '', size: 'm', loop: 0, pages: 'current' }, c.lsGet('le-studio-motion', {}));
    return MO;
  }
  var SIZES = { video: [['s', 'Small', 540], ['m', 'Medium', 720], ['l', 'Full', 1080]], gif: [['s', 'Small', 320], ['m', 'Medium', 480], ['l', 'Large', 640]] };
  function edgeFor(o, d) {
    var K = KIT(), cap = K ? K.videoCap() : 720;
    var list = SIZES[o.format === 'gif' ? 'gif' : 'video'];
    var row = list.filter(function (x) { return x[0] === o.size; })[0] || list[1];
    return Math.min(row[2], cap, Math.max(d.width, d.height));
  }
  function dims(o, d) {
    var K = KIT(), e = edgeFor(o, d), k = Math.min(1, e / Math.max(d.width, d.height));
    var ev = K ? K.even : function (n) { return Math.round(n); };
    return { W: ev(d.width * k), H: ev(d.height * k), scale: ev(d.width * k) / d.width };
  }
  function videoType(o) {
    var K = KIT(), types = K ? K.videoTypes() : [];
    if (!types.length || !window.HTMLCanvasElement || !HTMLCanvasElement.prototype.captureStream) return null;
    return types.filter(function (t) { return t.ext === o.container; })[0] || types.filter(function (t) { return t.ext === 'mp4'; })[0] || types[0];
  }
  function formats() {
    var K = KIT(), types = K ? K.videoTypes() : [];
    var can = types.length && window.HTMLCanvasElement && HTMLCanvasElement.prototype.captureStream;
    var mp4 = can && types.some(function (t) { return t.ext === 'mp4'; });
    var out = [];
    if (can) out.push({ id: 'video', label: mp4 ? 'MP4' : 'Video (WebM)' });
    out.push({ id: 'gif', label: 'GIF' });
    return out;
  }
  function docsFor(c, o) {
    c.syncProject();
    var p = c.S.project, K = KIT();
    var idx = o.pages === 'all' && K ? K.pages(c) : [p.activePage];
    return idx.map(function (i) { return i === p.activePage ? c.doc() : JSON.parse(JSON.stringify(p.pages[i])); });
  }
  /* How much of the page is photo (photos change every pixel and pack badly, flat colour packs well). */
  function photoShare(d) {
    if (d.background && d.background.type === 'image') return 1;
    var a = 0, P0 = d.width * d.height || 1;
    (d.layers || []).forEach(function (l) { if (l.type === 'image' && l.visible !== false) a += Math.max(0, Math.min(l.x + l.w, d.width) - Math.max(l.x, 0)) * Math.max(0, Math.min(l.y + l.h, d.height) - Math.max(l.y, 0)); });
    return clamp01(a / P0);
  }
  /* The file size, from what moves where and when (measured against real files: within about a factor of two). GIF: the
     first frame whole, then per frame the box around everything that moves, at a cost per pixel that depends on how much
     of it is photo; a slow zoom alone runs at half the frame rate, as exportGif does. Video: the bit rate times the length,
     times what the recorder actually reaches. */
  function estimate(o, docs) {
    var bytes = 0, secs = 0;
    docs.forEach(function (d) {
      var z = dims(o, d), L = lengthOf(d), px = z.W * z.H, pf = photoShare(d);
      secs += L;
      if (o.format !== 'gif') { bytes += Math.min(8e6, Math.max(1.5e6, px * 4.5)) * L / 8 * (0.2 + 0.3 * pf); return; }
      var bpp = clamp(0.06 * Math.sqrt(102400 / px), 0.015, 0.12) * (1 - pf) + 0.73 * pf, P0 = d.width * d.height || 1;
      var byId = {};
      (d.layers || []).forEach(function (l) { byId[l.id] = l; });
      var movers = unitsOf(d).filter(function (u) { return u.anim && u.shown; }).map(function (u) {
        var x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
        u.ids.forEach(function (id) { var l = byId[id]; if (l && l.type !== 'group') { x0 = Math.min(x0, l.x); y0 = Math.min(y0, l.y); x1 = Math.max(x1, l.x + l.w); y1 = Math.max(y1, l.y + l.h); } });
        var a = u.anim, gx = a.in === 'slide-left' || a.in === 'slide-right' ? d.width * 0.14 : a.in === 'zoom' ? (x1 - x0) * 0.18 : 0;
        var gy = a.in === 'rise' || a.in === 'drop' ? d.height * 0.06 : a.in === 'zoom' ? (y1 - y0) * 0.18 : 0;
        return { a: a, x0: x0 - gx, y0: y0 - gy, x1: x1 + gx, y1: y1 + gy };
      }).filter(function (m) { return isFinite(m.x0); });
      bytes += px * bpp + 800;
      for (var t = 0; t < L;) {
        var bx0 = Infinity, by0 = Infinity, bx1 = -Infinity, by1 = -Infinity, entr = false;
        movers.forEach(function (m) {
          var a = m.a, on = a.in === 'pan' ? t >= a.delay : t > a.delay && t < a.delay + a.dur;
          if (!on) return;
          if (a.in !== 'pan') entr = true;
          bx0 = Math.min(bx0, m.x0); by0 = Math.min(by0, m.y0); bx1 = Math.max(bx1, m.x1); by1 = Math.max(by1, m.y1);
        });
        if (isFinite(bx0)) bytes += (Math.max(0, Math.min(bx1, d.width) - Math.max(bx0, 0)) * Math.max(0, Math.min(by1, d.height) - Math.max(by0, 0)) / P0) * px * bpp + 800;
        t += isFinite(bx0) && !entr ? 2 / 14 : 1 / 14;
      }
    });
    return { bytes: bytes, secs: secs };
  }
  /* Two significant figures: "about 53 KB", "about 11 MB" (an estimate should not look exact). */
  function roughSize(b) {
    if (b < 1024) return Math.max(1, Math.round(b)) + ' B';
    var mb = b >= 1048576, v = b / (mb ? 1048576 : 1024);
    return (v >= 100 ? Math.round(v / 10) * 10 : v >= 10 ? Math.round(v) : Math.round(v * 10) / 10) + (mb ? ' MB' : ' KB');
  }
  function needGif() { var M = LE.modules; return LE.gif ? Promise.resolve(LE.gif) : M && M.need ? M.need('gif').then(function () { return LE.gif; }) : Promise.reject(new Error('The GIF maker is not in this build.')); }
  function nameFor(c, o) { var K = KIT(); return (K ? K.base(c) : 'design') + (o.pages === 'all' ? '-all-pages' : ''); }

  /* GIF: frames drawn off the clock, about 14 a second; frames that do not change only lengthen the one before. */
  function exportGif(c, o) {
    o = o || {};
    var docs = o.docs || docsFor(c, o);
    var signal = o.signal || {};
    var delay = 7, fps = 100 / delay;
    return needGif().then(function (G) {
      var z0 = dims(o, docs[0]);
      var enc = G.encoder(z0.W, z0.H, { loop: o.loop == null ? 0 : o.loop });
      var out = document.createElement('canvas');
      out.width = z0.W; out.height = z0.H;
      var ctx = out.getContext('2d', { willReadFrequently: true }) || out.getContext('2d');
      var total = docs.reduce(function (n, d) { return n + Math.max(1, Math.round(lengthOf(d) * fps)); }, 0), doneF = 0, pi = 0;
      function page() {
        if (pi >= docs.length) return Promise.resolve();
        var d = docs[pi++];
        var sc = Math.min(z0.W / d.width, z0.H / d.height);
        return build(c, d, sc, { small: z0.W <= 720, signal: signal, onProgress: function (f) { if (o.onProgress) o.onProgress((doneF + f * 2) / (total + docs.length * 2), 'Getting page ' + pi + ' ready'); } }).then(function (pl) {
          var n = Math.max(1, Math.round(pl.length * fps)), f = 0;
          var ox = Math.round((z0.W - pl.W) / 2), oy = Math.round((z0.H - pl.H) / 2);
          function frame(t) {
            if (ox || oy) { ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, z0.W, z0.H); ctx.save(); ctx.translate(ox, oy); pl.draw(ctx, t); ctx.restore(); }
            else pl.draw(ctx, t);
            return ctx.getImageData(0, 0, z0.W, z0.H).data;
          }
          /* One palette per page, from the start, the middle and the end, so colours that a photo covers later (the page
             under a fading photo) are in it too: steady colours and no seams around what moves. */
          var picks = [Math.min(pl.end, pl.length) * 0.3, pl.length * 0.5, pl.length], fl = z0.W * z0.H * 4;
          var sample = new Uint8ClampedArray(fl * picks.length);
          picks.forEach(function (t, i) { sample.set(frame(t), i * fl); });
          enc.palette(sample);
          sample = null;
          return new Promise(function (resolve, reject) {
            (function step() {
              if (signal.cancelled) { pl.release(); reject(cancelled()); return; }
              var t0 = performance.now();
              /* Work in slices of about 30 ms so the page stays responsive. While only a slow zoom moves (every pixel
                 changes, the biggest part of a GIF), half as many frames: the zoom is slow, it still looks smooth. */
              while (f < n && performance.now() - t0 < 30) {
                var slow = pl.busy(f / fps) === 1 && f + 1 < n ? 2 : 1;
                enc.add(frame(f / fps), delay * slow);
                f += slow; doneF += slow;
              }
              if (o.onProgress) o.onProgress((doneF + docs.length * 2) / (total + docs.length * 2), 'Making the GIF · ' + Math.round(doneF / total * 100) + '%');
              if (f < n) { setTimeout(step, 0); return; }
              pl.release();
              resolve();
            })();
          });
        }).then(page);
      }
      return page().then(function () {
        var blob = enc.finish();
        release(out);
        return { blob: blob, mime: 'image/gif', ext: 'gif', frames: enc.frames(), width: z0.W, height: z0.H, duration: docs.reduce(function (s, d) { return s + lengthOf(d); }, 0), name: nameFor(c, o) + '.gif' };
      }, function (err) { release(out); throw err; });
    });
  }
  /* Video: recorded in real time from a canvas (MediaRecorder), paused while the next page gets ready. */
  function exportVideo(c, o) {
    o = o || {};
    var type = videoType(o);
    if (!type) return Promise.reject(new Error('This browser cannot record video. Choose GIF instead.'));
    var docs = o.docs || docsFor(c, o);
    var signal = o.signal || {};
    var z0 = dims(o, docs[0]);
    var out = document.createElement('canvas');
    out.width = z0.W; out.height = z0.H;
    var ctx = out.getContext('2d');
    ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, z0.W, z0.H);
    var stream = out.captureStream(30);
    var track = stream.getVideoTracks && stream.getVideoTracks()[0];
    var rec = new MediaRecorder(stream, { mimeType: type.mime, videoBitsPerSecond: Math.round(Math.min(8e6, Math.max(1.5e6, z0.W * z0.H * 4.5))) });
    var chunks = [];
    rec.ondataavailable = function (e) { if (e.data && e.data.size) chunks.push(e.data); };
    var stopped = new Promise(function (res) { rec.onstop = res; });
    rec.start(250);
    rec.pause();
    var total = docs.reduce(function (s, d) { return s + lengthOf(d); }, 0), doneS = 0, pi = 0;
    function page() {
      if (pi >= docs.length) return Promise.resolve();
      var d = docs[pi++];
      var sc = Math.min(z0.W / d.width, z0.H / d.height);
      return build(c, d, sc, { small: z0.W <= 720, signal: signal, onProgress: function (f) { if (o.onProgress) o.onProgress(doneS / total, 'Getting page ' + pi + ' ready'); } }).then(function (pl) {
        var ox = Math.round((z0.W - pl.W) / 2), oy = Math.round((z0.H - pl.H) / 2);
        function frame(t) { if (ox || oy) { ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, z0.W, z0.H); ctx.save(); ctx.translate(ox, oy); pl.draw(ctx, t); ctx.restore(); } else pl.draw(ctx, t); if (track && track.requestFrame) track.requestFrame(); }
        frame(0);
        if (rec.state === 'paused') rec.resume();
        return new Promise(function (resolve, reject) {
          var t0 = performance.now();
          (function loop() {
            if (signal.cancelled) { pl.release(); reject(cancelled()); return; }
            var t = (performance.now() - t0) / 1000;
            frame(Math.min(t, pl.length));
            if (o.onProgress) o.onProgress((doneS + Math.min(t, pl.length)) / total, 'Recording · ' + Math.min(Math.ceil(doneS + t), Math.ceil(total)) + ' of ' + Math.ceil(total) + ' s');
            if (t >= pl.length) { if (rec.state === 'recording') rec.pause(); doneS += pl.length; pl.release(); resolve(); return; }
            if (document.hidden) setTimeout(loop, 16); else requestAnimationFrame(loop);
          })();
        });
      }).then(page);
    }
    function done() { stream.getTracks().forEach(function (t) { t.stop(); }); release(out); }
    return page().then(function () {
      if (rec.state === 'paused') rec.resume();
      rec.stop();
      return stopped;
    }, function (err) { try { rec.stop(); } catch (e) {} done(); throw err; }).then(function () {
      done();
      var blob = new Blob(chunks, { type: type.mime.split(';')[0] });
      return { blob: blob, mime: blob.type, ext: type.ext, width: z0.W, height: z0.H, duration: total, name: nameFor(c, o) + '.' + type.ext };
    });
  }

  var LAST = null, resultUrl = null;
  function hash(str) { var x = 5381; for (var i = 0; i < str.length; i++) x = ((x << 5) + x + str.charCodeAt(i)) | 0; return x; }
  function renderMotionTab(c, body, K) {
    icons(c);
    K = K || KIT();
    var o = mOpts(c);
    var fm = formats();
    if (!fm.some(function (f) { return f.id === o.format; })) o.format = fm[0].id;
    function save() { c.lsSet('le-studio-motion', o); }
    var d = c.doc();
    var multi = c.S.project.pages.length > 1;
    var wrap = c.h('<div class="sxa-mt"></div>');
    body.appendChild(wrap);
    if (!hasAnim(d)) {
      var card = c.h('<div class="sxa-empty"><span class="sxa-empty-art" aria-hidden="true">' + artStyle('rise').replace('sxa-art ', 'sxa-art sxa-art-lg ') + '</span><div><strong>Nothing moves on this page yet</strong><small>One tap makes every element come in, one after another. You can change it in Animate.</small></div></div>');
      var quickBtn = c.h('<button type="button" class="btn btn-secondary sxa-quick" data-le-help="animate.style.rise">' + c.ic('animate') + '<span>Animate: Rise in turn</span></button>');
      quickBtn.onclick = function () { applyStyle(c, 'rise'); c.renderPanel(true); };
      var more = c.h('<button type="button" class="pk-link sxa-more">More styles in Animate</button>');
      more.onclick = function () { openPanel(c, 'page'); };
      card.querySelector('div').appendChild(quickBtn);
      card.querySelector('div').appendChild(more);
      wrap.appendChild(card);
    }
    var pk = LE.pk;
    function sec(title, help) { return pk.section(wrap, { title: title, help: help }); }
    var s1 = sec('File type', 'export.motion.format');
    pk.seg(s1, fm.map(function (f) { return { id: f.id, label: f.label }; }), { value: o.format, label: 'File type', onChange: function (v) { o.format = v; save(); c.renderPanel(true); } });
    s1.appendChild(K.note(c, o.format === 'gif' ? 'Plays everywhere, even in email, with no sound. Best short and small.' : (fm[0].label === 'MP4' ? 'For Instagram, WhatsApp status, TikTok and YouTube Shorts.' : 'This browser records WebM. Most apps take it; some ask for MP4.')));
    if (!fm.some(function (f) { return f.id === 'video'; })) s1.appendChild(K.note(c, 'This browser cannot record video, so GIF it is. Chrome, Edge and Safari make MP4.', 'sxe-support'));
    var s2 = sec('Size', 'export.motion.size');
    var cap = K.videoCap();
    var allowed = SIZES[o.format === 'gif' ? 'gif' : 'video'].filter(function (x) { return x[2] <= cap || x[0] === 's'; });
    if (!allowed.some(function (x) { return x[0] === o.size; })) o.size = allowed[allowed.length - 1][0];
    pk.seg(s2, SIZES[o.format === 'gif' ? 'gif' : 'video'].map(function (x) { return { id: x[0], label: x[1], disabled: x[2] > cap && x[0] !== 's' }; }), { value: o.size, label: 'Size', onChange: function (v) { o.size = v; save(); paintInfo(); } });
    var s3 = c.h('<div class="sxa-len"></div>');
    wrap.appendChild(s3);
    var key = null;
    pk.slider(s3, { label: 'Length', min: 2, max: 30, step: 0.5, value: lengthOf(d), unit: ' s', help: 'export.motion.length',
      onInput: function (v) { if (!key) key = c.gesture(); var pa = pageAnim(c) || {}; setPage(c, { length: v, style: pa.style || 'custom' }, key); LAST = null; paintInfo(); },
      onChange: function () { key = null; } });
    var longer = c.h('<p class="sx-note sxa-longer" aria-live="polite" hidden></p>');
    s3.appendChild(longer);
    if (o.format === 'gif') {
      var s4 = sec('Plays', 'export.motion.loop');
      pk.seg(s4, [{ id: '0', label: 'Over and over' }, { id: '1', label: 'Once' }, { id: '3', label: '3 times' }], { value: String(o.loop || 0), label: 'Plays', onChange: function (v) { o.loop = Number(v); save(); } });
    }
    if (multi) {
      var s5 = sec('Pages', 'export.motion.pages');
      var n = K.pages(c).length;
      pk.seg(s5, [{ id: 'current', label: 'This page' }, { id: 'all', label: 'All ' + n + ' in a row' }], { value: o.pages, label: 'Pages', onChange: function (v) { o.pages = v; save(); paintInfo(); } });
    }
    if (d.carousel && d.carousel.slides > 1) wrap.appendChild(K.note(c, 'Carousel slides move as one wide picture. To give each slide its own motion, make each slide a page.'));
    var info = c.h('<div class="sx-export-info sxa-est"><span class="sx-eyebrow">Estimated</span><strong></strong><small>Made on this device</small></div>');
    wrap.appendChild(info);
    function paintInfo() {
      var docs = [c.doc()];
      if (o.pages === 'all' && multi) { c.syncProject(); docs = K.pages(c).map(function (i) { return i === c.S.project.activePage ? c.doc() : c.S.project.pages[i]; }); }
      var z = dims(o, docs[0]), e = estimate(o, docs);
      info.querySelector('strong').textContent = z.W + ' × ' + z.H + ' · ' + r2(e.secs) + ' s · about ' + roughSize(e.bytes);
      /* A big GIF is said before it is made, not only after. */
      var heavy = o.format === 'gif' && e.bytes > 8 * 1048576;
      info.querySelector('small').textContent = heavy ? 'A big GIF. Small, or a shorter length, makes it lighter. MP4 is much smaller.' : 'Made on this device';
      info.classList.toggle('is-heavy', heavy);
      var txt = longerNote(c.doc());
      longer.hidden = !txt;
      longer.textContent = txt;
    }
    paintInfo();
    var host = c.h('<div class="sxe-replay-out sxa-out"></div>');
    wrap.appendChild(host);
    function keyOf() { return JSON.stringify([o.format, o.size, o.loop, o.pages, o.container || '', hash(c.scene._snapshot ? c.scene._snapshot() : JSON.stringify(c.doc())), o.pages === 'all' ? (c.syncProject(), hash(JSON.stringify(c.S.project.pages))) : 0, c.S.project.activePage, c.S.project.pages.length]); }
    function make() {
      if (!hasAnim(c.doc())) { applyStyle(c, 'rise'); c.toast('Added Rise in turn so the page moves. Change it in Animate.'); }
      if (LAST && LAST.key === keyOf()) return Promise.resolve(LAST.r);
      var signal = { cancelled: false };
      var pr = K.progress(c, host, 'Getting ready…', signal);
      stop(c, true);
      var run = o.format === 'gif' ? exportGif : exportVideo;
      return run(c, Object.assign({}, o, { signal: signal, onProgress: function (f, text) { pr.set(f, text); } })).then(function (r) {
        pr.done();
        LAST = { key: keyOf(), r: r };
        show(r, true);
        return r;
      }, function (err) { pr.done(); if (err && err.cancelled) { c.toast('Cancelled'); return null; } throw err; });
    }
    function show(r, fresh) {
      host.innerHTML = '';
      if (resultUrl) URL.revokeObjectURL(resultUrl);
      resultUrl = URL.createObjectURL(r.blob);
      var what = (r.ext === 'gif' ? 'GIF' : 'video') + ', ' + r.width + ' × ' + r.height + ', ' + r2(r.duration) + ' seconds';
      var m = r.ext === 'gif' ? c.h('<img class="sxe-video sxa-gif">') : c.h('<video class="sxe-video" controls muted playsinline loop autoplay></video>');
      if (r.ext === 'gif') m.alt = 'Preview of the ' + what; else m.setAttribute('aria-label', 'Preview of the ' + what);
      m.style.aspectRatio = r.width + '/' + r.height;
      m.src = resultUrl;
      host.appendChild(m);
      host.appendChild(c.h('<p class="sx-note">' + r.ext.toUpperCase() + ' · ' + r.width + ' × ' + r.height + ' · ' + r2(r.duration) + ' s · ' + c.fmtBytes(r.blob.size) + (r.frames ? ' · ' + r.frames + ' frames' : '') + '</p>'));
      if (r.ext === 'gif' && r.blob.size > 15 * 1024 * 1024) {
        var big = c.h('<div class="sxa-big" role="status"><p>This GIF is ' + c.fmtBytes(r.blob.size) + '. WhatsApp and many apps take up to 15 MB.</p></div>');
        var smaller = c.h('<button type="button" class="btn btn-secondary btn-sm">Make it smaller</button>');
        smaller.onclick = function () { o.size = 's'; save(); LAST = null; c.renderPanel(true); };
        big.appendChild(smaller);
        host.appendChild(big);
      }
      /* The result shows above the sticky Download and Share bar. */
      if (fresh) requestAnimationFrame(function () { if (host.isConnected && host.scrollIntoView) host.scrollIntoView({ block: 'nearest' }); });
    }
    if (LAST && LAST.key === keyOf()) show(LAST.r);
    function go(fn) { return K.gate(c, 'export.motion', 'Video & GIF', fn); }
    K.actions(c, body, {
      download: function () { return go(function () { return make().then(function (r) { if (r) { c.download(r.blob, r.name); c.toast('Downloaded ' + c.fmtBytes(r.blob.size)); } }); }); },
      share: function () { return make().then(function (r) { if (r) return K.share(c, [{ name: r.name, blob: r.blob }]); }); }
    });
    body.appendChild(c.h('<p class="sxe-privacy">' + c.ic('lock') + '<span>Made on this device. Nothing is uploaded.</span></p>'));
  }
  P._motionTab = renderMotionTab;
  (window.LE_SUPPORT_DEFS = window.LE_SUPPORT_DEFS || []).push({ id: 'export.motion', name: 'Video and GIF of a design', group: 'Design Studio', needs: ['canvas-2d'], wants: ['device-memory-4gb'], memoryMB: 160 });   /* video needs a recorder: without one the tab offers GIF only */

  /* ---------- Commands and hooks ---------- */
  CMDS.animate = function (c, arg) {
    icons(c);
    var view = arg === 'page' ? 'page' : arg === 'sel' ? 'sel' : (c.sel().length ? 'sel' : 'page');
    if (c.closePop) c.closePop();
    openPanel(c, view);
  };
  CMDS.animPreview = function (c) { if (PL.playing || PL.preparing) stop(c); else play(c); };
  /* Apps › Animate (le-studio-lazy.js lists it) opens the Animate panel. */
  (P._appRender = P._appRender || {}).animate = function (c) { setTimeout(function () { c.openPanel('animate', { view: c.sel().length ? 'sel' : 'page' }); }, 0); };
  /* Download opens on Video & GIF when the page moves (le-studio-export.js asks). */
  P._motionMoves = function (doc) { return hasAnim(doc); };
  hook('change', function (c) { if (PL.playing || PL.preparing) stop(c); paintChip(c); });
  hook('page', function (c) { stop(c, true); LAST = null; paintChip(c); });
  hook('zoom', function (c) { if (PL.playing || PL.preparing) stop(c, true); paintChip(c); });
  hook('resize', function (c) { if (PL.playing || PL.preparing) stop(c, true); paintChip(c); });
  hook('escape', function (c) { if (PL.playing || PL.preparing) { stop(c); return true; } });
  hook('panel-close', function (c, id) { if (id === 'export') LAST = null; });
  /* A tap or a click anywhere on the canvas stops the preview (the scene stays as it was). */
  (function () {
    var c = window.LEStudio;
    if (c && c.E && c.E.stage) c.E.stage.addEventListener('pointerdown', function (e) { if ((PL.playing || PL.preparing) && !(e.target && e.target.closest && e.target.closest('.sxa-chip'))) stop(c); }, true);
    /* The stage changes size without a resize event when a phone sheet opens or snaps: the chip follows. */
    if (c && c.E && c.E.stage && window.ResizeObserver) new ResizeObserver(function () { if (CHIP && !CHIP.hidden) paintChip(c); }).observe(c.E.stage);
    if (c) { icons(c); paintChip(c); }
  })();

  window.LEStudioAnimate = {
    styles: STYLES.map(function (s) { return s.id; }), entrances: INS.map(function (x) { return x.id; }),
    applyStyle: function (style, c) { applyStyle(c || window.LEStudio, style); },
    set: function (ids, anim, c) { c = c || window.LEStudio; return write(c, [].concat(ids).map(function (id) { return { id: id, anim: anim }; })); },
    entrance: function (ids, inId, c) { return applyIn(c || window.LEStudio, [].concat(ids), inId); },
    allText: function (c) { c = c || window.LEStudio; return allText(c, c.one && c.one()); },
    length: function (doc) { return lengthOf(doc || window.LEStudio.doc()); },
    units: function (doc) { return unitsOf(doc || window.LEStudio.doc()).map(function (u) { return { id: u.root.id, ids: u.ids.slice(), anim: u.anim }; }); },
    play: function (c, o) { return play(c || window.LEStudio, o); },
    stop: function (c) { stop(c || window.LEStudio); },
    playing: function () { return PL.playing; },
    pageRect: function (c) { return pageRect(c || window.LEStudio); },   /* the page on the stage, in stage pixels */
    build: function (doc, scale, c, o) { return build(c || window.LEStudio, doc, scale, o); },
    gif: function (c, o) { return exportGif(c || window.LEStudio, o || {}); },
    video: function (c, o) { return exportVideo(c || window.LEStudio, o || {}); },
    formats: formats,
    estimate: function (o, doc) { return estimate(Object.assign({ format: 'gif', size: 'm' }, o || {}), [doc || window.LEStudio.doc()]).bytes; }   /* bytes */
  };
})();
