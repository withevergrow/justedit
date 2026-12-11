/* Runs inside the headless studio page (evaluated by tools/le-cli/lib/engine.js). Defines window.__lecli: one adapter
   in front of the real engine, so the command line, the MCP server and the local API all go through the same calls.

   - "agent" mode: window.LEAgent (agent mode, docs/ROADMAP.md G1) exists with the documented contract
     (begin/end, state, apply, find, catalog, check, export, load, save). Operations go straight to it.
   - "fallback" mode: until LEAgent lands, the same operation vocabulary is applied by LE.link.applyOps on the
     open-format document, then normalised, validated and linted by LE.design.parse, and drawn with LE.Scene.

   Every function returns plain JSON. Image bytes cross the boundary as base64. */
(function () {
  'use strict';
  if (window.__lecli) return;
  var LE = window.LE;
  var LINT = ['overflow', 'clipped', 'off-page', 'missing-image', 'unknown-font', 'low-contrast', 'unknown-icon', 'unknown-shape', 'shrink-needs-height', 'remote-image', 'text-overlap', 'covered-text', 'text-outside-shape', 'partly-off-page', 'unknown-key', 'text-over-edge', 'text-touches-image'];
  var HEX = /^[0-9a-f]{64}$/;

  function clone(v) { return v == null ? v : JSON.parse(JSON.stringify(v)); }
  function isObj(v) { return !!v && typeof v === 'object' && !Array.isArray(v); }
  function b64ToBlob(b64, type) {
    var bin = atob(b64); var u = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
    return new Blob([u], { type: type || '' });
  }
  function blobToB64(blob) {
    return blob.arrayBuffer().then(function (buf) {
      var u = new Uint8Array(buf), s = '';
      for (var i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000));
      return btoa(s);
    });
  }
  function typeOf(path) {
    var m = /\.([a-z0-9]+)$/i.exec(path || '');
    return { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif', avif: 'image/avif', bmp: 'image/bmp' }[(m ? m[1] : '').toLowerCase()] || '';
  }

  /* ---------------------------------------------------------------- agent mode detection */
  function agent() {
    if (window.LE_CLI_ADAPTER === 'fallback') return null;
    var A = window.LEAgent;
    if (!A || typeof A.apply !== 'function' || typeof A.load !== 'function' || typeof A.save !== 'function') return null;
    return A;
  }
  var session = null;
  function agentSession(A) {
    if (session || typeof A.begin !== 'function') return Promise.resolve(session);
    return Promise.resolve(A.begin({ name: 'justedit CLI', headless: true })).then(function (s) { session = s || true; return session; });
  }
  function agentError(e) {
    var errs = (e && e.errors && e.errors.length) ? e.errors.map(function (x) { return { path: x.path || '', message: x.message || String(x), code: x.code, index: x.op }; }) : [{ path: (e && e.path) || '', message: String((e && e.message) || e) }];
    return { ok: false, code: (e && e.code) || 'invalid', errors: errs, agent: true };
  }

  /* ---------------------------------------------------------------- state */
  var cur = null; /* { project, doc, notes, blobs, srcOf, warnings, remote, canvases } */

  /* Walks the raw document and returns every image reference: layer src, background src, fx src. */
  function srcRefs(raw) {
    var out = [];
    (raw.pages || []).forEach(function (p, pi) {
      if (!isObj(p)) return;
      if (isObj(p.background) && typeof p.background.src === 'string') out.push({ path: '/pages/' + pi + '/background/src', src: p.background.src });
      (p.layers || []).forEach(function (l, li) {
        if (!isObj(l)) return;
        if (typeof l.src === 'string') out.push({ path: '/pages/' + pi + '/layers/' + li + '/src', src: l.src, layer: l.id });
        if (isObj(l.fx) && typeof l.fx.src === 'string') out.push({ path: '/pages/' + pi + '/layers/' + li + '/fx/src', src: l.fx.src, layer: l.id });
        /* The cut-out mask: without this its asset id was written to the file instead of the mask, and the cut-out was lost. */
        if (isObj(l.cutout) && typeof l.cutout.src === 'string') out.push({ path: '/pages/' + pi + '/layers/' + li + '/cutout/src', src: l.cutout.src, layer: l.id });
      });
    });
    return out;
  }
  function dataUriBlob(u) {
    var m = /^data:([\w.+\/-]+)?(;base64)?,(.*)$/i.exec(u);
    if (!m) return null;
    try { return m[2] ? b64ToBlob(m[3], m[1]) : new Blob([decodeURIComponent(m[3])], { type: m[1] || '' }); } catch (e) { return null; }
  }
  /* Learns which asset id each original reference becomes (SHA-256 of the bytes, as LE.project.hash does). */
  function learnSources(raw, files, srcOf) {
    var refs = srcRefs(raw);
    return Promise.all(refs.map(function (r) {
      var blob = null;
      if (/^data:/i.test(r.src)) blob = dataUriBlob(r.src);
      else if (files && files[r.src]) blob = b64ToBlob(files[r.src], typeOf(r.src));
      else if (HEX.test(r.src)) { return null; }
      if (!blob) return null;
      return LE.project.hash(blob).then(function (id) { if (!srcOf[id]) srcOf[id] = r.src; });
    }));
  }
  /* The normalised long form with each image written the way the source file wrote it (relative path, data URI). */
  function fakeId(s) {
    var out = '';
    for (var seed = 0; seed < 8; seed++) {
      var h = (0x811c9dc5 ^ (seed * 0x9e3779b1)) >>> 0;
      for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
      out += ('0000000' + h.toString(16)).slice(-8);
    }
    return out;
  }
  /* Remote images that were not downloaded stay in the file as their URL (the reader leaves an empty frame). */
  function withRemote(project, srcOf, remote) {
    var pending = (remote || []).filter(function (r) { return !r.done; });
    if (!pending.length) return project;
    var p = clone(project);
    pending.forEach(function (r) {
      var id = fakeId(r.url);
      srcOf[id] = r.url;
      (r.refs || []).forEach(function (ref) {
        var page = p.pages[ref.page];
        if (!page) return;
        if (ref.background) { page.background = Object.assign({}, page.background, { type: 'image', src: id }); return; }
        page.layers.forEach(function (l) { if (l.id === ref.layer && l.type === 'image' && !l.src) l.src = id; });
      });
    });
    return p;
  }
  function textOf(project, srcOf, notes, remote) {
    var text = LE.design.stringify(withRemote(project, srcOf, remote), { images: 'ids' }).text;
    text = text.replace(/"([0-9a-f]{64})"/g, function (all, id) { return srcOf[id] ? JSON.stringify(srcOf[id]) : all; });
    if (notes && notes.length) {
      var body = '[\n' + notes.map(function (n) { return '    ' + JSON.stringify(n); }).join(',\n') + '\n  ]';
      text = text.replace(/\n\}\s*$/, ',\n  "notes": ' + body + '\n}\n');
    }
    return text;
  }
  /* References the reader could not turn into pictures (remote images not downloaded, relative paths not found) stay in the text. */
  function keepRefs(c) { return (c.remote || []).concat(c.missing || []); }
  function problemsOf(warnings, remote) {
    var list = (warnings || []).filter(function (w) { return LINT.indexOf(w.kind) >= 0; }).map(function (w) { var o = { path: w.path, layer: w.layer || null, kind: w.kind, message: w.message }; if (w.severity) o.severity = w.severity; else if (w.kind === 'unknown-key') o.severity = 'warning'; if (w.fix) o.fix = w.fix; if (w.other) o.other = w.other; return o; });
    (remote || []).forEach(function (r) {
      (r.refs || [{}]).forEach(function (ref) { list.push({ path: ref.path || '', layer: ref.layer || null, kind: 'remote-image', message: 'The image at ' + r.url + ' is on another site (' + r.host + ') and was not downloaded. Save it next to the design and use a relative path, or allow the host.' }); });
    });
    return list;
  }
  function key(p) { return p.kind + '|' + (p.layer || p.path); }

  /* ---------------------------------------------------------------- layout lint
     What the text measuring sees and a person sees at once, but a plain box check misses: text over text, a shape or
     picture in front of text, text running out of the shape it sits in, an icon cut by the page edge. Each warning names
     the layers and carries a "fix" operation. Boxes are the drawn text (measured lines), not the text frame. */
  var lctx = null;
  function inkBox(l) {
    if (!LE.design || typeof LE.design.measureText !== 'function' || l.curve || l.rotation) return null;
    var m = null;
    try { m = LE.design.measureText(l); } catch (e) { m = null; }
    if (!m || !m.lines) return null;
    lctx = lctx || document.createElement('canvas').getContext('2d');
    var size = l.size || 48;
    var fam = '';
    try { fam = LE.fonts && LE.fonts.css ? LE.fonts.css(l.font) : ''; } catch (e) { fam = ''; }
    lctx.font = (l.italic ? 'italic ' : 'normal ') + (l.weight || 700) + ' ' + size + 'px ' + (fam || '"' + String(l.font || 'sans-serif').replace(/"/g, '') + '", sans-serif');
    var sp = l.letterSpacing || 0;
    var x0 = Infinity, x1 = -Infinity, n = 0;
    m.lines.forEach(function (line) {
      var t = l.uppercase ? String(line).toUpperCase() : String(line);
      if (!t.trim()) return;
      var w = lctx.measureText(t).width + (sp ? sp * t.length : 0);
      var a = l.align === 'center' ? l.x + (l.w - w) / 2 : l.align === 'right' ? l.x + l.w - w : l.x;
      if (l.align === 'justify' && w < l.w) { a = l.x; w = Math.max(w, 0); }
      x0 = Math.min(x0, a); x1 = Math.max(x1, a + w); n++;
    });
    if (!n) return null;
    var lh = (l.lineHeight || 1.2) * size;
    /* A line's glyphs sit inside its line box; the top and bottom half-leading are not ink. */
    var lead = Math.max(0, (lh - size) / 2);
    return { x: x0, y: l.y + lead * 0.5, w: x1 - x0, h: m.lines.length * lh - lead };
  }
  function boxOf(l) { return { x: l.x, y: l.y, w: l.w, h: l.h }; }
  function inter(a, b) { var w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x), h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y); return w > 0 && h > 0 ? { w: w, h: h, area: w * h } : null; }
  function alphaOf(c) {
    var s = String(c || '').trim();
    var m = /^#([0-9a-f]{8})$/i.exec(s);
    if (m) return parseInt(m[1].slice(6), 16) / 255;
    m = /^rgba\([^)]*,\s*([\d.]+)\s*\)$/i.exec(s);
    return m ? Number(m[1]) : 1;
  }
  /* How much a layer hides what is behind it, 0–1 (opacity times its fill's alpha). */
  function opaqueness(l) {
    var o = l.opacity == null ? 1 : l.opacity;
    if (l.type === 'image') return l.src ? o : 0;
    if (l.type === 'shape') {
      var f = l.fill;
      if (!f || f.type === 'none') return 0;
      if (f.type === 'solid') return o * alphaOf(f.color);
      return o;
    }
    if (l.type === 'svg' || l.type === 'icon') return o * 0.6;   /* an icon covers part of its box */
    return 0;
  }
  /* A gradient that fades to see-through is a scrim behind text (a photo fading into the page), not a box it sits in. */
  function scrim(l) {
    var f = l.fill;
    if (!f || (f.type !== 'linear' && f.type !== 'radial' && f.type !== 'gradient')) return false;
    var cols = (f.colors || f.stops || []).map(function (c) { return typeof c === 'string' ? c : c && c.color; });
    return cols.some(function (c) { return alphaOf(c) < 0.35; });
  }
  function r0(v) { return Math.round(v); }
  function lintLayout(project) {
    var out = [];
    (project && project.pages || []).forEach(function (page, pi) {
      var W = page.width, H = page.height;
      var layers = page.layers || [];
      var label = function (l) { return '“' + (l.name && l.name !== l.id ? String(l.name).slice(0, 40) : l.id) + '”'; };
      var shown = function (l) { return l && l.visible !== false && l.type !== 'group'; };
      var ink = {};
      layers.forEach(function (l) { if (shown(l) && l.type === 'text' && String(l.text || '').trim()) ink[l.id] = inkBox(l); });
      var warn = function (li, kind, message, layer, extra) { var w = { path: '/pages/' + pi + '/layers/' + li, kind: kind, message: message, layer: layer, severity: 'warning' }; if (extra) Object.keys(extra).forEach(function (k) { w[k] = extra[k]; }); out.push(w); };
      layers.forEach(function (t, ti) {
        var a = ink[t.id];
        if (!a || (t.opacity != null && t.opacity < 0.5)) return;
        /* text over text: the later (front) one is reported once per pair */
        for (var oi = 0; oi < ti; oi++) {
          var o = layers[oi], b = ink[o.id];
          if (!b || !shown(o) || (o.opacity != null && o.opacity < 0.5)) continue;
          var x = inter(a, b);
          if (!x || x.w < 3 || x.h < 3 || x.area < 0.04 * Math.min(a.w * a.h, b.w * b.h)) continue;
          var low = a.y >= b.y ? t : o, high = low === t ? o : t, hb = low === t ? b : a;
          warn(ti, 'text-overlap', 'Text ' + label(t) + ' overlaps text ' + label(o) + ' (' + r0(x.w) + '×' + r0(x.h) + ' px). Move ' + label(low) + ' down to y ' + r0(hb.y + hb.h + 16) + ', or make ' + label(high) + ' shorter.', t.id,
            { other: o.id, fix: { op: 'update', id: low.id, set: { y: r0(hb.y + hb.h + 16 - (low === t ? a.y - t.y : b.y - o.y)) } } });
        }
        /* a shape, picture or icon in front of the text */
        for (var si = ti + 1; si < layers.length; si++) {
          var s = layers[si];
          if (!shown(s) || s.rotation) continue;
          var op = opaqueness(s);
          if (op < 0.35) continue;
          var c = inter(a, boxOf(s));
          var share = c ? c.area / (a.w * a.h) : 0;
          if (!c || share < (s.type === 'svg' || s.type === 'icon' ? 0.3 : 0.12)) continue;
          warn(ti, 'covered-text', 'The ' + (s.type === 'image' ? 'picture' : s.type === 'shape' ? 'shape' : 'icon') + ' ' + label(s) + ' is in front of text ' + label(t) + ' and hides ' + Math.round(share * 100) + '% of it. Move one of them, or put ' + label(s) + ' behind the text (fix).', t.id,
            { other: s.id, fix: { op: 'reorder', id: s.id, to: { below: t.id } } });
        }
        /* text sitting in a shape but running out of it. "Sits in": the smallest shape behind it that holds the middle of
           the drawn text and at least half of it. */
        var cx = a.x + a.w / 2, cy = a.y + a.h / 2, holder = null;
        for (var hi = 0; hi < ti; hi++) {
          var h = layers[hi];
          if (!shown(h) || h.type !== 'shape' || h.rotation || opaqueness(h) < 0.35 || scrim(h)) continue;
          if (h.w * h.h > 0.5 * W * H) continue;
          if (cx < h.x || cx > h.x + h.w || cy < h.y || cy > h.y + h.h) continue;
          var hin = inter(a, boxOf(h));
          if (!hin || hin.area < 0.5 * a.w * a.h) continue;
          if (!holder || h.w * h.h < holder.w * holder.h) holder = h;
        }
        if (holder) {
          /* Round ends hold less than the box: a pill loses part of each end, an ellipse a little more. */
          var hs = String(holder.shape || ''), rad = Math.max(holder.radius || 0, (holder.params && holder.params.radius) || 0);
          var round = /pill|capsule|stadium/.test(hs) || /ellipse|circle|oval/.test(hs) || rad >= holder.h / 2 - 1;
          var inset = /ellipse|circle|oval/.test(hs) ? Math.min(holder.h, holder.w) * 0.15 : round ? holder.h * 0.3 : Math.min(rad, holder.h / 2) * 0.3;
          var L = holder.x + inset, R = holder.x + holder.w - inset, T = holder.y, B = holder.y + holder.h;
          var out1 = Math.max(0, L - a.x) + Math.max(0, a.x + a.w - R), out2 = Math.max(0, T - a.y) + Math.max(0, a.y + a.h - B);
          if (out1 > 2 || out2 > 2) {
            var pad = Math.max(12, round ? holder.h * 0.45 : Math.max(0, Math.min(a.x - holder.x, holder.x + holder.w - a.x - a.w)));
            var set = {};
            if (out1 > 2) { set.x = r0(Math.min(holder.x, a.x - pad)); set.w = r0(Math.max(holder.x + holder.w, a.x + a.w + pad) - set.x); }
            if (out2 > 2) { set.y = r0(Math.min(holder.y, a.y - 8)); set.h = r0(Math.max(holder.y + holder.h, a.y + a.h + 8) - set.y); }
            warn(ti, 'text-outside-shape', 'Text ' + label(t) + ' is ' + r0(a.w) + '×' + r0(a.h) + ' px and runs out of the shape ' + label(holder) + ' it sits in (' + r0(holder.w) + '×' + r0(holder.h) + '). Make the shape bigger (fix), the text smaller or shorter.', t.id,
              { other: holder.id, fix: { op: 'update', id: holder.id, set: set } });
          }
        }
      });
      /* Text and pictures. A picture is a photo or a photo frame (slot), upright, at least 40 px. Text fully on a picture is
         a choice (its contrast is the low-contrast check's job); text half on, half off a picture is checked on the drawn
         pixels later (lintEdges), and text that touches a picture without a gap is reported here. */
      var gapMin = Math.max(8, r0(0.012 * Math.min(W, H)));
      layers.forEach(function (t, ti) {
        var a = ink[t.id];
        if (!a || (t.opacity != null && t.opacity < 0.5) || t.rotation || (t.background && t.background.color)) return;   /* text on its own highlight is a label: it may sit on a picture's edge */
        layers.forEach(function (im, ii) {
          if (!shown(im) || im.type !== 'image' || !(im.src || im.slot) || im.rotation || im.w < 40 || im.h < 40) return;
          if (im.opacity != null && im.opacity < 0.35) return;
          var b = { x: Math.max(0, im.x), y: Math.max(0, im.y), w: Math.min(W, im.x + im.w) - Math.max(0, im.x), h: Math.min(H, im.y + im.h) - Math.max(0, im.y) };
          if (b.w <= 0 || b.h <= 0) return;
          var c = inter(a, b), share = c ? c.area / (a.w * a.h) : 0;
          if (share >= 0.94) return;   /* on the picture */
          if (c && share > 0.06) {
            if (ii < ti) (out.edges = out.edges || []).push({ page: pi, ti: ti, ii: ii, t: t, im: im, a: a, b: b });   /* behind: judged on pixels */
            return;   /* in front: covered-text */
          }
          /* touching: overlapping a sliver, or apart by less than the gap, side by side or one above the other */
          var ox = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x), oy = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
          var gap, set = {}, dir;
          if (ox > 0 && (!c || c.h <= c.w)) {
            gap = Math.max(b.y - (a.y + a.h), a.y - (b.y + b.h));
            if (gap >= gapMin) return;
            if (a.y + a.h / 2 >= b.y + b.h / 2) { dir = 'below'; set.y = r0(t.y + (b.y + b.h + gapMin * 2 - a.y)); }
            else { dir = 'above'; set.y = r0(t.y - (a.y + a.h - (b.y - gapMin * 2))); }
          } else if (oy > 0) {
            gap = Math.max(b.x - (a.x + a.w), a.x - (b.x + b.w));
            if (gap >= gapMin) return;
            if (a.x + a.w / 2 >= b.x + b.w / 2) { dir = 'right of'; set.x = r0(t.x + (b.x + b.w + gapMin * 2 - a.x)); }
            else { dir = 'left of'; set.x = r0(t.x - (a.x + a.w - (b.x - gapMin * 2))); }
          } else return;
          warn(ti, 'text-touches-image', 'Text ' + label(t) + ' ' + (gap < 0 ? 'runs ' + r0(-gap) + ' px into' : gap < 1 ? 'touches' : 'is only ' + r0(gap) + ' px from') + ' the picture ' + label(im) + ' (' + dir + ' it). Leave at least ' + gapMin + ' px between them: move the text (fix), or make the picture smaller.', t.id,
            { other: im.id, fix: { op: 'update', id: t.id, set: set } });
        });
      });
      /* icons and codes cut by the page edge (photos and shapes often bleed on purpose) */
      layers.forEach(function (l, li) {
        if (!shown(l) || (l.type !== 'svg' && l.type !== 'icon')) return;
        var b = boxOf(l);
        if (b.x >= W || b.y >= H || b.x + b.w <= 0 || b.y + b.h <= 0) return;   /* completely outside: "off-page" */
        var cut = Math.max(0, -b.x) + Math.max(0, b.x + b.w - W) + Math.max(0, -b.y) + Math.max(0, b.y + b.h - H);
        if (cut <= 2) return;
        warn(li, 'partly-off-page', 'The icon ' + label(l) + ' is cut by the page edge (' + r0(cut) + ' px outside). Move it inside the page (fix).', l.id,
          { fix: { op: 'update', id: l.id, set: { x: r0(Math.min(Math.max(0, b.x), W - b.w)), y: r0(Math.min(Math.max(0, b.y), H - b.h)) } } });
      });
    });
    return out;
  }

  /* Text crossing the edge of a picture behind it, judged on the drawn page (text hidden, small): what is behind the part
     on the picture and the part beside it. Reported when either part is hard to read, or when the two differ so much that
     the text looks cut in two. A fade or scrim that carries the picture into the page colour passes. */
  var bareCache = typeof WeakMap === 'function' ? new WeakMap() : null;
  function canvasOfBlob(blob) {
    if (!blob) return Promise.resolve(null);
    if (bareCache && bareCache.has(blob)) return Promise.resolve(bareCache.get(blob));
    return createImageBitmap(blob).then(function (bmp) {
      var c = document.createElement('canvas'); c.width = bmp.width; c.height = bmp.height;
      c.getContext('2d').drawImage(bmp, 0, 0);
      if (bmp.close) bmp.close();
      if (bareCache) bareCache.set(blob, c);
      return c;
    }, function () { return null; });
  }
  function renderBare(project, pi, blobMap, scale) {
    var pg = clone(project.pages[pi]);
    pg.layers = (pg.layers || []).filter(function (l) { return l.type !== 'text'; });
    var ids = LE.project.assetIds({ pages: [pg], assets: project.assets, meta: project.meta });
    if (pg.background && pg.background.src && ids.indexOf(pg.background.src) < 0) ids.push(pg.background.src);
    return Promise.all(ids.map(function (id) { return canvasOfBlob(blobMap[id]).then(function (c) { return [id, c]; }); })).then(function (pairs) {
      var host = document.createElement('div');
      host.style.cssText = 'position:fixed;left:-10000px;top:0;width:64px;height:64px;pointer-events:none;';
      document.body.appendChild(host);
      var sc = new LE.Scene({ el: host, width: pg.width, height: pg.height });
      pairs.forEach(function (p) { if (p[1]) sc.addAsset(p[0], p[1]); });
      sc.load(pg);
      var done = function () { try { sc.destroy(); } catch (e) {} host.remove(); };
      return sc.render(scale, { includeBackground: true }).then(function (c) { done(); return c; }, function (e) { done(); throw e; });
    });
  }
  function lumOf(c) {
    var f = function (v) { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
    return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]);
  }
  function ratioOf(l1, l2) { return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05); }
  function hexRgb(h) {
    var m = /^#([0-9a-f]{3}|[0-9a-f]{6})([0-9a-f]{2})?$/i.exec(String(h || '').trim());
    if (!m) return null;
    var x = m[1].length === 3 ? m[1].replace(/./g, '$&$&') : m[1];
    return [parseInt(x.slice(0, 2), 16), parseInt(x.slice(2, 4), 16), parseInt(x.slice(4, 6), 16)];
  }
  function lintEdges(project, edges, blobMap) {
    var shots = {}, out = [];
    var label = function (l) { return '“' + (l.name && l.name !== l.id ? String(l.name).slice(0, 40) : l.id) + '”'; };
    var pages = edges.map(function (e) { return e.page; }).filter(function (p, i, a) { return a.indexOf(p) === i; });
    return pages.reduce(function (chain, pi) {
      return chain.then(function () {
        var pg = project.pages[pi], sc = Math.min(1, 400 / Math.max(pg.width, pg.height));
        return renderBare(project, pi, blobMap, sc).then(function (cv) {
          shots[pi] = { sc: sc, w: cv.width, h: cv.height, d: cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data };
        }, function () {});
      });
    }, Promise.resolve()).then(function () {
      edges.forEach(function (e) {
        var s = shots[e.page], t = e.t, a = e.a, b = e.b;
        var fg = hexRgb(t.fill && t.fill.type === 'solid' ? t.fill.color : (t.fill && t.fill.type && t.fill.type !== 'none' ? null : t.color));
        if (!s || !fg || (t.background && t.background.color)) return;
        var fl = lumOf(fg), need = (t.size || 48) >= 24 ? 3 : 4.5;
        var on = [], off = [];
        var x0 = Math.max(0, Math.floor(a.x * s.sc)), y0 = Math.max(0, Math.floor(a.y * s.sc)), x1 = Math.min(s.w, Math.ceil((a.x + a.w) * s.sc)), y1 = Math.min(s.h, Math.ceil((a.y + a.h) * s.sc));
        var step = Math.max(1, Math.floor(Math.sqrt((x1 - x0) * (y1 - y0) / 900)));
        for (var y = y0; y < y1; y += step) for (var x = x0; x < x1; x += step) {
          var i = (y * s.w + x) * 4, px = (x + 0.5) / s.sc, py = (y + 0.5) / s.sc;
          var inside = px >= b.x && px <= b.x + b.w && py >= b.y && py <= b.y + b.h;
          (inside ? on : off).push(lumOf([s.d[i], s.d[i + 1], s.d[i + 2]]));
        }
        if (on.length < 4 || off.length < 4) return;
        var p20 = function (list) { var r = list.map(function (l) { return ratioOf(fl, l); }).sort(function (u, v) { return u - v; }); return r[Math.floor(r.length * 0.2)]; };
        var mean = function (list) { return list.reduce(function (u, v) { return u + v; }, 0) / list.length; };
        var cOn = p20(on), cOff = p20(off), split = ratioOf(mean(on), mean(off));
        if (Math.min(cOn, cOff) >= need && split < 3) return;
        /* the fix: the text off the picture on the side where most of it already is */
        var cy = a.y + a.h / 2, cx = a.x + a.w / 2, gap = 24, set = {};
        var vert = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) >= Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
        if (vert) set.y = r0(cy >= b.y + b.h / 2 ? t.y + (b.y + b.h + gap - a.y) : t.y - (a.y + a.h - (b.y - gap)));
        else set.x = r0(cx >= b.x + b.w / 2 ? t.x + (b.x + b.w + gap - a.x) : t.x - (a.x + a.w - (b.x - gap)));
        var r1 = function (v) { return Math.round(v * 10) / 10; };
        out.push({ path: '/pages/' + e.page + '/layers/' + e.ti, kind: 'text-over-edge', layer: t.id, other: e.im.id, severity: 'warning',
          message: 'Text ' + label(t) + ' crosses the edge of the picture ' + label(e.im) + ': over the picture it reaches ' + r1(cOn) + ':1 contrast, beside it ' + r1(cOff) + ':1' +
            (split >= 3 ? ', and the two parts sit on very different backgrounds' : '') + '. Keep the text fully on or fully off the picture (fix), or put a fade or a dark or light box behind the text.',
          fix: { op: 'update', id: t.id, set: set } });
      });
      return out;
    });
  }

  /* The height the reader gives a file text layer without "h" (the format's default font and weight filled in, as in parseDoc). */
  function measureFileText(l) {
    if (!LE.design || typeof LE.design.measureText !== 'function') return null;
    var m = LE.design.measureText(Object.assign({}, l, { font: l.font == null ? 'Plus Jakarta Sans' : l.font, weight: l.weight == null ? 700 : l.weight }));
    return m ? Math.max(1, Math.ceil(m.height)) : null;
  }
  /* parse with the given files; → { ok, res, notes, srcOf, missing }
     blobs: the images the open design already holds (by asset id). A relative path the design already uses ("assets/x.webp")
     is found there through srcOf, so a later batch that does not name the image again keeps it. A path that cannot be
     found at all stays in the file as written (missing: [{ url, refs }]) and is reported, never dropped. */
  function parseDoc(raw, files, assets, srcOf, blobs) {
    var notes = null;
    if (isObj(raw) && raw.notes != null) {
      var cn = LE.link.cleanNotes(raw.notes);
      if (!cn.ok) return Promise.resolve({ ok: false, errors: [cn.error], warnings: [] });
      notes = cn.notes;
      raw = Object.assign({}, raw); delete raw.notes;
    }
    srcOf = srcOf || {};
    var missed = {};
    var resolve = function (p) {
      if (files && files[p]) return b64ToBlob(files[p], typeOf(p));
      if (blobs) for (var id in srcOf) if (srcOf[id] === p && blobs[id]) return blobs[id];
      missed[p] = true;
      return null;
    };
    /* LE.design measures text without "font" / "weight" in the browser's default font at 400, while it draws and lints
       it in Plus Jakarta Sans 700 (the format's defaults): fill the defaults in first so the measured height is right.
       The long form leaves defaults out again, so the file does not change. */
    raw = clone(raw);
    if (isObj(raw) && Array.isArray(raw.pages)) raw.pages.forEach(function (p) {
      if (isObj(p) && Array.isArray(p.layers)) p.layers.forEach(function (l) {
        if (!isObj(l) || l.type !== 'text') return;
        if (l.font == null) l.font = 'Plus Jakarta Sans';
        if (l.weight == null) l.weight = 700;
      });
    });
    var missing = [];
    return learnSources(raw, files, srcOf).then(function () {
      return LE.design.parse(JSON.stringify(raw), { resolve: resolve, assets: assets || undefined });
    }).then(function (res) {
      missing = [];
      srcRefs(raw).forEach(function (r) {
        if (!missed[r.src] || /\/(fx|cutout)\/src$/.test(r.path)) return;
        var m = /^\/pages\/(\d+)\//.exec(r.path);
        var x = missing.filter(function (y) { return y.url === r.src; })[0];
        if (!x) { x = { url: r.src, refs: [], missing: true }; missing.push(x); }
        x.refs.push({ page: Number(m[1]), layer: r.layer || null, background: /\/background\/src$/.test(r.path), path: r.path });
      });
      var edges = null;
      if (res.ok && res.project && res.warnings) { try { var lw = lintLayout(res.project); edges = lw.edges; res.warnings = res.warnings.concat(lw); } catch (e) { /* a lint failure never blocks a file */ } }
      if (!edges || !edges.length) return res;
      return lintEdges(res.project, edges, Object.assign({}, blobs || {}, res.assets || {})).then(function (ws) { res.warnings = res.warnings.concat(ws); return res; }, function () { return res; });
    }).then(function (res) {
      if (res.warnings) res.warnings.forEach(function (w) {
        if (w.kind !== 'missing-image') return;
        w.severity = 'error';
        if (/ was not found\.$/.test(w.message)) w.message = w.message.replace(/\.$/, ' next to the design (paths are relative to the design file\'s folder). The path is kept in the file; it shows once the image is there.');
      });
      return { ok: res.ok, res: res, notes: notes, srcOf: srcOf, errors: res.errors, warnings: res.warnings, missing: missing };
    });
  }

  function summary(c, extra) {
    var out = {
      ok: true, mode: agent() ? 'agent' : 'fallback', text: c.text, warnings: c.warnings, remote: c.remote || [],
      problems: problemsOf(c.warnings, c.remote), srcOf: c.srcOf, pages: c.project.pages.length
    };
    if (extra) Object.keys(extra).forEach(function (k) { out[k] = extra[k]; });
    return out;
  }

  function load(input) {
    var raw;
    try { raw = typeof input.text === 'string' ? JSON.parse(input.text) : input.doc; } catch (e) { return Promise.resolve({ ok: false, code: 'invalid', errors: [{ path: '', message: 'This is not valid JSON: ' + String(e.message).slice(0, 160) }], warnings: [] }); }
    return parseDoc(raw, input.files, null, {}).then(function (r) {
      if (!r.ok) return r;
      var hosts = (input.allowHosts || []).filter(function (h) { return (r.res.remote || []).some(function (x) { return x.host === h; }); });
      if (!hosts.length) return r;
      /* Only hosts the caller allowed with --allow-host; the engine's network seal lets exactly these through. */
      return LE.design.fetchRemote(r.res, hosts).then(function (res2) {
        (res2.remote || r.res.remote).forEach(function (x) {
          if (!x.done) return;
          (x.refs || []).forEach(function (ref) {
            var page = res2.project.pages[ref.page];
            if (!page) return;
            if (ref.background && page.background && page.background.src) r.srcOf[page.background.src] = x.url;
            page.layers.forEach(function (l) { if (l.id === ref.layer && l.src) r.srcOf[l.src] = x.url; });
          });
        });
        r.res = res2;
        return r;
      });
    }).then(function (r) {
      if (!r.ok) return { ok: false, code: 'invalid', errors: r.errors, warnings: r.warnings || [] };
      var res = r.res;
      cur = { project: res.project, notes: r.notes, blobs: Object.assign({}, res.assets), srcOf: r.srcOf, warnings: res.warnings, remote: res.remote, missing: r.missing, canvases: {}, regen: res.regenerate || [] };
      cur.text = textOf(cur.project, cur.srcOf, cur.notes, keepRefs(cur));
      cur.doc = JSON.parse(cur.text);
      var A = agent();
      if (!A) return summary(cur);
      /* Agent mode: hand the same text to LEAgent.load, so its state matches ours. */
      return agentSession(A).then(function () {
        return A.load(JSON.parse(cur.text), { resolve: function (p) { return input.files && input.files[p] ? b64ToBlob(input.files[p], typeOf(p)) : null; }, headless: true });
      }).then(function (res) { return res && res.ok === false ? agentError(res) : summary(cur); }, function (e) { return agentError(e); });
    });
  }

  /* "make" needs the browser (LE.makers), so it is expanded here into a page replace / page add. */
  function expandMakes(ops) {
    if (isObj(ops) && Array.isArray(ops.ops)) ops = ops.ops;
    if (isObj(ops)) ops = [ops];
    if (!Array.isArray(ops) || !ops.some(function (o) { return isObj(o) && (o.op === 'make' || o.op === 'maker'); })) return Promise.resolve(ops);
    return Promise.all(ops.map(function (o) {
      if (!isObj(o) || (o.op !== 'make' && o.op !== 'maker')) return o;
      return make({ id: o.maker || o.id, values: o.values, style: o.style, size: o.size }).then(function (r) {
        if (!r.ok) { var e = new Error((r.errors[0] || {}).message || 'The maker failed.'); e.code = 'invalid'; throw e; }
        var pg = JSON.parse(r.text).pages[0];
        return o.newPage ? { op: 'page.add', page: pg } : { op: 'replace', page: o.page == null ? 0 : o.page, design: { pages: [pg] } };
      });
    }));
  }
  /* fx.call: a registered helper answers with effect operations; they take the call's place in the batch. The helper sees the
     design as it is before this batch. Helpers that measure pixels of the open design are not available on plain files. */
  function expandCalls(ops) {
    if (!Array.isArray(ops) || !ops.some(function (o) { return isObj(o) && o.op === 'fx.call'; }) || !LE.fx || !LE.fx.actions) return Promise.resolve(ops);
    return Promise.all(ops.map(function (o) {
      if (!isObj(o) || o.op !== 'fx.call') return [o];
      var page = null, layer = null;
      (cur.doc.pages || []).forEach(function (pg) { (pg.layers || []).forEach(function (l) { if (!layer && l.id === o.layer) { layer = l; page = pg; } }); });
      var bad = function (m) { var e = new Error(m); e.code = 'invalid'; throw e; };
      if (!layer) bad('fx.call: no layer "' + String(o.layer).slice(0, 48) + '" in the design as it is before this batch.');
      if (typeof o.name !== 'string' || !LE.fx.actions.get(o.name)) bad('fx.call: no helper named "' + String(o.name).slice(0, 48) + '". Helpers: ' + LE.fx.actions.list().map(function (x) { return x.id; }).join(', ') + '.');
      return LE.fx.actions.run(o.name, { layer: layer, doc: page, args: isObj(o.args) ? o.args : {} }).then(function (r) { if (!r.ok) bad(o.name + ': ' + r.message); return r.ops; });
    })).then(function (lists) { return [].concat.apply([], lists); });
  }
  /* ---------------------------------------------------------------- cut-outs on this computer
     image.cutout and text.behind without "mask": the studio's own background remover (LE.bgRemove) runs here, in the
     headless studio, and its mask goes into the operation as if the agent had passed it, so a file gets the same automatic
     cut-out as agent mode. The model comes from the local store (justedit models pull --for bgremove) or the app
     folder; the engine never downloads it. Each such operation's result then carries cutout: "model", the model, the
     kept share (coverage) and the feedback block (verdict, issues with ready operations, next). */
  var PIXEL = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
  var CUT_FEEDBACK_SIDE = 1536;
  function wantsCut(o) { if (!isObj(o) || o.mask != null) return false; var n = LE.link.canonical(o.op); return n === 'image.cutout' || n === 'text.behind'; }
  function opErr(code, message, path) { var e = new Error(message); e.code = code; e.path = path; return e; }
  function layerById(doc, id) {
    var hit = null;
    (doc.pages || []).forEach(function (pg) { (pg.layers || []).forEach(function (l) { if (!hit && l && l.id === id) hit = l; }); });
    return hit;
  }
  function srcBlob(src, files) {
    if (typeof src !== 'string' || !src) return null;
    if (/^data:/i.test(src)) return dataUriBlob(src);
    if (files && files[src]) return b64ToBlob(files[src], typeOf(src));
    if (cur.blobs[src]) return cur.blobs[src];
    for (var id in cur.srcOf) if (cur.srcOf[id] === src && cur.blobs[id]) return cur.blobs[id];
    return null;
  }
  function cutTools() {
    var root = pdfRoot();
    return Promise.all([
      LE.bgRemove && LE.bgRemove.cutout ? null : LE.lazy(root + 'assets/js/le-bgremove.js'),
      LE.cutoutKit && LE.cutoutKit.feedbackOf ? null : LE.lazy(root + 'assets/js/le-cutout-kit.js')
    ]).then(function () {
      if (!LE.bgRemove || !LE.bgRemove.cutout) throw opErr('unsupported', 'The background remover did not load in the engine.');
      return { bg: LE.bgRemove, K: LE.cutoutKit };
    });
  }
  function alphaOfCanvas(cv, w, h) {
    var t = document.createElement('canvas'); t.width = w; t.height = h;
    var x = t.getContext('2d', { willReadFrequently: true }); x.drawImage(cv, 0, 0, w, h);
    var d = x.getImageData(0, 0, w, h).data, a = new Float32Array(w * h);
    for (var i = 0; i < a.length; i++) a[i] = d[i * 4 + 3] / 255;
    return a;
  }
  /* One photo layer → { url (the mask as a PNG data URI), info (what the result says about it) }. */
  function cutOne(T, layer, blob, op, path) {
    var ids = T.bg.models().map(function (m) { return m.id; });
    var model = op.model == null ? 'u2netp' : op.model;
    /* Plain names an agent is likely to try: the studio's labels and the model families. */
    var ALIAS = { quick: 'u2netp', u2net: 'u2net-int8', detail: 'u2net-int8', 'more-detail': 'u2net-int8', 'u2net-human': 'u2net_human_seg-int8', u2net_human_seg: 'u2net_human_seg-int8', human: 'u2net_human_seg-int8', people: 'u2net_human_seg-int8', portrait: 'u2net_human_seg-int8' };
    var al = typeof model === 'string' ? ALIAS[model.toLowerCase()] : null;
    if (al && ids.indexOf(model) < 0 && ids.indexOf(al) >= 0) model = al;
    if (typeof model !== 'string' || ids.indexOf(model) < 0) return Promise.reject(opErr('invalid', '"model" is one of: ' + T.bg.models().map(function (m) { return m.id + ' (' + m.label + ')'; }).join(', ') + '. u2netp is the smallest; for people u2net-human.', path + '/model'));
    if (op.matte != null && typeof op.matte !== 'boolean') return Promise.reject(opErr('invalid', '"matte" is true (the default: soft edges and hair) or false (a hard edge).', path + '/matte'));
    if (op.subjects != null) return Promise.reject(opErr('unsupported', '"subjects" (several people or objects) needs agent mode, where the object finder runs. In a file leave it out: the main subject is kept.', path + '/subjects'));
    var E = function (code, msg, p) { return opErr(code, msg, p); };
    var box = null;
    if (op.box != null) {
      var u = op.units || 'page';
      if (['page', 'photo', 'layer'].indexOf(u) < 0) return Promise.reject(opErr('invalid', '"units" is "page" (design units, the default), "photo" (0…1 over the whole photo) or "layer" (0…1 over the frame as shown).', path + '/units'));
      try { box = T.K.boxToPhoto(T.K.frame(layer), T.K.boxSpec(op.box, path + '/box', E), u, path + '/box', E); } catch (e) { return Promise.reject(e); }
    }
    var t0 = Date.now();
    return createImageBitmap(blob).then(function (bmp) {
      var cv = document.createElement('canvas'); cv.width = bmp.width; cv.height = bmp.height;
      cv.getContext('2d').drawImage(bmp, 0, 0);
      if (bmp.close) bmp.close();
      var o = { model: model, matte: op.matte !== false };
      if (box) o.box = box;
      return T.bg.cutout(cv, o).then(function (res) { return { photo: cv, res: res }; });
    }, function () { throw opErr('invalid', 'The photo of "' + layer.id + '" is not a picture this browser can open.', path + '/id'); }).then(function (r) {
      var res = r.res, mk = res.mask;
      var info = { cutout: 'model', model: model, matte: op.matte !== false, coverage: res.coverage != null ? Math.round(res.coverage * 1e4) / 1e4 : undefined, mask: { width: mk.width, height: mk.height }, ms: Date.now() - t0 };
      if (box) info.box = Object.assign({ units: 'photo' }, box);
      if (op.feedback !== false && T.K && T.K.feedbackOf) {
        try {
          var s = Math.min(1, CUT_FEEDBACK_SIDE / Math.max(mk.width, mk.height)), w = Math.max(1, Math.round(mk.width * s)), h = Math.max(1, Math.round(mk.height * s));
          var fb = T.K.feedbackOf(Object.assign({}, layer, { cutout: {} }), r.photo, alphaOfCanvas(mk, w, h), w, h, { preview: op.preview ? (isObj(op.preview) ? op.preview : true) : false });
          if (fb) info.feedback = fb;
        } catch (e) { /* the feedback is a convenience; the cut-out stands */ }
      }
      if (info.coverage != null && info.coverage < 0.02) info.next = 'Almost nothing was kept: try another "model", or a "box" around the subject.';
      return { url: mk.toDataURL('image/png'), info: info };
    }, function (e) {
      if (e && e.code && e.path) throw e;
      var c = e && e.code;
      if (c === 'download' || c === 'offline') throw opErr('model-missing', 'The "' + model + '" cut-out model is not on this computer, and the engine never downloads. Run once: ' +
        (model === 'u2netp' ? 'justedit models pull --for bgremove --smallest (u2netp, about 4.6 MB; leave out --smallest for every cut-out model). In MCP: models_pull with "ids": ["u2netp"].'
          : 'justedit models pull ' + model + ' (about 44 MB; ask the person first). In MCP: models_pull with "ids": ["' + model + '"]. Or use "model": "u2netp" (about 4.6 MB).') + ' Nothing was changed.', path + '/model');
      if (c === 'no-subject') throw opErr('invalid', 'The "' + model + '" model found no clear subject in "' + layer.id + '". Nothing was changed. Try another "model" or a "box" around the subject.', path + '/model');
      if (c === 'memory') throw opErr('too-large', 'The engine ran out of memory cutting out "' + layer.id + '". Nothing was changed. Try "model": "u2netp", or a smaller photo.', path + '/model');
      throw opErr('invalid', 'The cut-out of "' + layer.id + '" did not finish: ' + String(e && e.message || e).slice(0, 160) + '. Nothing was changed.', path + '/id');
    });
  }
  /* Walks the batch: for each cut-out without a mask, the batch so far (with a stand-in mask) shows which photo it means
     (a photo added or filled earlier in the same batch included); then the mask is made from that photo. → { ops, info } */
  function expandCutouts(ops, files) {
    if (!Array.isArray(ops) || !ops.some(wantsCut)) return Promise.resolve({ ops: ops, info: {} });
    var list = ops.slice(), info = {};
    return cutTools().then(function (T) {
      return list.reduce(function (p, o, i) {
        return p.then(function () {
          if (!wantsCut(o)) return;
          var path = '/ops/' + i;
          var trial = list.slice(0, i).concat([Object.assign({}, o, { mask: PIXEL })]);
          var r = LE.link.applyOps(cur.doc, trial, { partial: false, measure: measureFileText });
          if (!r.ok) return;   /* the real apply reports what is wrong */
          var res = (r.results || [])[i] || {};
          var id = LE.link.canonical(o.op) === 'text.behind' ? res.photo : (res.updated || [])[0];
          var layer = id != null ? layerById(r.doc, id) : null;
          if (!layer) return;
          var blob = srcBlob(layer.src, files);
          if (!blob) throw opErr('invalid', 'The photo of "' + layer.id + '" (' + String(layer.src).slice(0, 80) + ') could not be read to cut it out. Use a path next to the design, or fill it with image.fill first.', path + '/id');
          return cutOne(T, layer, blob, o, path).then(function (cut) {
            var n = Object.assign({}, o, { mask: cut.url });
            delete n.model; delete n.matte; delete n.box; delete n.units; delete n.preview; delete n.feedback; delete n.download;
            list[i] = n;
            info[i] = cut.info;
          });
        });
      }, Promise.resolve());
    }).then(function () { return { ops: list, info: info }; });
  }
  /* ---------------------------------------------------------------- cut-out edits in a file (cutout.shape, brush, clean,
     refine, image.crop). le-link runs them through the cut-out kit, which reads and writes masks as PNG data: URIs. Node
     has zlib for that; here a canvas codec does it. Encoding is synchronous (canvas); decoding is not, so every mask a batch
     can touch (the design's and the operations') is decoded before the batch runs, and the codec answers from that. */
  var KIT_OPS = /^(cutout\.(shape|brush|clean|refine|color|points)|image\.crop)$/;
  function wantsKit(o) { return isObj(o) && KIT_OPS.test(String(LE.link.canonical(o.op) || o.op)); }
  var maskCache = new Map();
  function remember(uri, v) { maskCache.set(uri, v); if (maskCache.size > 24) maskCache.delete(maskCache.keys().next().value); return v; }
  var CODEC = {
    encode: function (a, w, h) {
      var c = document.createElement('canvas'); c.width = w; c.height = h;
      var x = c.getContext('2d'), im = x.createImageData(w, h), d = im.data, q = new Float32Array(w * h);
      for (var i = 0; i < q.length; i++) { var v = Math.round(Math.max(0, Math.min(1, a[i])) * 255); d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = 255; d[i * 4 + 3] = v; q[i] = v / 255; }
      x.putImageData(im, 0, 0);
      var uri = c.toDataURL('image/png');
      remember(uri, { w: w, h: h, a: q });
      return uri;
    },
    decode: function (uri) { var v = maskCache.get(uri); return v ? { w: v.w, h: v.h, a: new Float32Array(v.a) } : null; }
  };
  function decodeMask(uri) {
    if (maskCache.has(uri)) return Promise.resolve();
    return fetch(uri).then(function (r) { return r.blob(); }).then(function (b) { return createImageBitmap(b, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }); }).then(function (bmp) {
      var w = bmp.width, h = bmp.height, c = document.createElement('canvas'); c.width = w; c.height = h;
      var x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(bmp, 0, 0); if (bmp.close) bmp.close();
      var d = x.getImageData(0, 0, w, h).data, a = new Float32Array(w * h), lum = new Float32Array(w * h), opaque = true;
      for (var i = 0; i < a.length; i++) { var al = d[i * 4 + 3]; if (al < 255) opaque = false; a[i] = al / 255; lum[i] = (0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2]) / 255; }
      remember(uri, { w: w, h: h, a: opaque ? lum : a });
    }).catch(function () { /* not a picture: the kit reports it */ });
  }
  /* The photo's pixels for the kit (cutout.color, cutout.points, cutout.refine matte / decontaminate, and cutout.clean
     telling a real gap from a hole): photos are drawn onto canvases before the batch, so the kit can read them at once. */
  var photoCache = new Map();
  function keepPhoto(src, cv) { photoCache.set(src, cv); if (photoCache.size > 8) photoCache.delete(photoCache.keys().next().value); return cv; }
  var PIXELS = function (src) {
    var cv = photoCache.get(src);
    if (!cv) return null;
    return {
      w: cv.width, h: cv.height,
      rgb: function (w, h) {
        var t = document.createElement('canvas'); t.width = w; t.height = h;
        var x = t.getContext('2d', { willReadFrequently: true }); x.imageSmoothingQuality = 'high'; x.drawImage(cv, 0, 0, w, h);
        return x.getImageData(0, 0, w, h).data;
      },
      photo: function (rgba, w, h) {
        var t = document.createElement('canvas'); t.width = w; t.height = h;
        t.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(rgba), w, h), 0, 0);
        var uri = t.toDataURL('image/png');
        keepPhoto(uri, t);   /* a later operation in the batch reads the new photo */
        return uri;
      }
    };
  };
  var PIXEL_OPS = /^cutout\.(color|points|refine|clean)$/;
  function preparePhotos(ops) {
    if (!(ops || []).some(function (o) { return isObj(o) && PIXEL_OPS.test(String(LE.link.canonical(o.op) || o.op)); })) return Promise.resolve();
    var srcs = [];
    var add = function (v) { if (typeof v === 'string' && v && !photoCache.has(v) && srcs.indexOf(v) < 0) srcs.push(v); };
    (cur.doc.pages || []).forEach(function (pg) { (pg.layers || []).forEach(function (l) { if (l && l.type === 'image') add(l.src); }); });
    [].concat(ops || []).forEach(function (o) { if (!isObj(o)) return; if (isObj(o.layer) && o.layer.type === 'image') add(o.layer.src); if (typeof o.src === 'string') add(o.src); });
    return srcs.reduce(function (p, src) {
      return p.then(function () {
        var b = srcBlob(src);
        if (!b) return;
        return createImageBitmap(b).then(function (bmp) {
          var c = document.createElement('canvas'); c.width = bmp.width; c.height = bmp.height;
          c.getContext('2d').drawImage(bmp, 0, 0); if (bmp.close) bmp.close();
          keepPhoto(src, c);
        }, function () { /* not a picture: the kit says it needs the pixels */ });
      });
    }, Promise.resolve());
  }
  /* cutout.points with "box" (or "rerun") runs the model again: here that is image.cutout with the box, then the hints. */
  function splitPoints(ops) {
    if (!Array.isArray(ops) || !ops.some(function (o) { return isObj(o) && LE.link.canonical(o.op) === 'cutout.points' && (o.box != null || o.rerun === true); })) return ops;
    var out = [], modelOf = {};
    ops.forEach(function (o) {
      /* without its own "model", the run uses the model of the photo's earlier cut-out in this batch (--model people) */
      if (isObj(o) && LE.link.canonical(o.op) === 'image.cutout' && o.model != null) modelOf[o.id] = o.model;
      if (!(isObj(o) && LE.link.canonical(o.op) === 'cutout.points' && (o.box != null || o.rerun === true))) { out.push(o); return; }
      var cut = { op: 'image.cutout', id: o.id };
      ['model', 'matte', 'box', 'units'].forEach(function (k) { if (o[k] != null) cut[k] = o[k]; });
      if (cut.model == null && modelOf[o.id] != null) cut.model = modelOf[o.id];
      out.push(cut);
      var hasHints = (Array.isArray(o.positive) && o.positive.length) || (Array.isArray(o.negative) && o.negative.length);
      if (hasHints) { var h = Object.assign({}, o); delete h.box; delete h.rerun; delete h.model; delete h.matte; out.push(h); }
    });
    return out;
  }
  function kitReady(ops) {
    var root = pdfRoot();
    return Promise.resolve(LE.cutoutKit && LE.cutoutKit.fileOp ? null : LE.lazy(root + 'assets/js/le-cutout-kit.js')).then(function () {
      if (!LE.cutoutKit) return;
      LE.cutoutKit.codec = CODEC;
      LE.cutoutKit.pixels = PIXELS;
      var uris = [];
      var png = function (v) { if (typeof v === 'string' && /^data:image\/png;base64,/i.test(v) && uris.indexOf(v) < 0) uris.push(v); };
      (cur.doc.pages || []).forEach(function (pg) { (pg.layers || []).forEach(function (l) { if (l && isObj(l.cutout)) png(l.cutout.src); }); });
      [].concat(ops || []).forEach(function (o) { if (isObj(o)) { png(o.mask); if (isObj(o.layer) && isObj(o.layer.cutout)) png(o.layer.cutout.src); } });
      return uris.reduce(function (p, u) { return p.then(function () { return decodeMask(u); }); }, Promise.resolve()).then(function () { return preparePhotos(ops); });
    });
  }
  function apply(input) {
    if (!cur) return Promise.resolve({ ok: false, code: 'no-session', errors: [{ path: '', message: 'No design is open.' }] });
    return applyCuts(input).catch(function (e) {
      return { ok: false, code: e.code || 'invalid', errors: [{ path: e.path || '', message: String(e.message || e) }] };
    });
  }
  function applyCuts(input) {
    return expandMakes(input.ops).then(function (ops0) {
      ops0 = splitPoints(ops0);
      var kit = Array.isArray(ops0) && ops0.some(wantsKit);
      if (!Array.isArray(ops0) || !ops0.some(wantsCut)) return (kit ? kitReady(ops0) : Promise.resolve()).then(function () { return applyMain(Object.assign({}, input, { ops: ops0 })); });
      return expandCalls(ops0).then(function (ops1) {
        return (kit ? kitReady(ops1) : Promise.resolve()).then(function () { return expandCutouts(ops1, input.files); });
      }).then(function (x) {
        return (kit ? kitReady(x.ops) : Promise.resolve()).then(function () { return x; });
      }).then(function (x) {
        /* Agent mode gets the operations with their masks, so it never tries a model run of its own. */
        return applyMain(Object.assign({}, input, { ops: x.ops })).then(function (out) {
          if (out && Array.isArray(out.results)) Object.keys(x.info).forEach(function (k) {
            var r = out.results.filter(function (y) { return y && y.index === Number(k); })[0];
            if (r) { Object.assign(r, x.info[k]); if (r.ok !== false && x.info[k].feedback) r.feedback = x.info[k].feedback; }
          });
          return out;
        });
      });
    });
  }
  function applyMain(input) {
    return Promise.resolve(input.ops).then(function (ops) {
      /* Expert operations need the effect registry, which loads on first use. */
      var expert = [].concat(isObj(ops) && Array.isArray(ops.ops) ? ops.ops : ops).some(function (o) { return isObj(o) && /^(fx\.|mask\.set$|adjust\.add$|transform\.set$|page\.resize$)/.test(String(o.op)); });
      var shapes = [].concat(isObj(ops) && Array.isArray(ops.ops) ? ops.ops : ops).some(function (o) { return isObj(o) && o.op === 'shape.generate'; });
      var root = pdfRoot();
      var shapeLoad = shapes && !(LE.shapes && LE.shapes.mixes) ? Promise.resolve(LE.shapesCool ? null : LE.lazy(root + 'assets/js/le-shapes-cool.js')).then(function () { return LE.lazy(root + 'assets/js/le-shapes.js'); }).catch(function () {}) : Promise.resolve();
      return shapeLoad.then(function () { return expert && LE.fxBoot ? LE.fxBoot.load().catch(function () {}) : null; }).then(function () { return expandCalls(ops); }).then(function (list) { return applyExpanded(Object.assign({}, input, { ops: list, original: input.ops })); });
    });
  }
  /* A problem the reader found at /pages/P/layers/L/… belongs to the operation that wrote that layer: name it
     (/ops/2/set/size), so an agent fixes the right operation. → { path, op, layer } */
  function toOpPath(path, doc, ops) {
    var m = /^\/pages\/(\d+)\/layers\/(\d+)((?:\/[^/]+)*)$/.exec(String(path || ''));
    if (!m || !doc || !doc.pages || !doc.pages[+m[1]] || !(doc.pages[+m[1]].layers || [])[+m[2]]) return { path: path };
    var id = doc.pages[+m[1]].layers[+m[2]].id, rest = m[3] || '', key = rest.split('/')[1];
    var hit = null;
    (ops || []).forEach(function (o, i) {
      if (!isObj(o)) return;
      var n = LE.link.canonical(o.op);
      if (n === 'add') {
        if (isObj(o.layer) && o.layer.id === id) hit = { path: '/ops/' + i + '/layer' + rest, op: i };
        (Array.isArray(o.layers) ? o.layers : []).forEach(function (l, k) { if (isObj(l) && l.id === id) hit = { path: '/ops/' + i + '/layers/' + k + rest, op: i }; });
      } else if (n === 'update' && (o.id === id || (Array.isArray(o.ids) && o.ids.indexOf(id) >= 0))) {
        var set = isObj(o.set) ? o.set : isObj(o.patch) ? o.patch : null;
        hit = { path: '/ops/' + i + (set && key != null && Object.prototype.hasOwnProperty.call(set, key) ? '/set' + rest : ''), op: i };
      } else if (o.id === id) hit = { path: '/ops/' + i, op: i };
    });
    return hit ? { path: hit.path, op: hit.op, layer: id } : { path: path, layer: id };
  }
  function opErrors(list, doc, ops) {
    return (list || []).map(function (e) { var t = toOpPath(e.path, doc, ops); var o = { path: t.path, message: e.message, code: 'invalid' }; if (t.op != null) o.index = t.op; if (t.layer) o.layer = t.layer; return o; });
  }
  /* A negative size written in an operation is a mistake to fix (a file from a person still opens: the reader only warns). */
  function plainNeg(w) { return w.kind === 'negative-size' ? Object.assign({}, w, { suggest: 'size', message: w.message.replace(/, so it was read as [\d.]+/, '') }) : w; }
  function applyExpanded(input) {
    var A = agent();
    var r = LE.link.applyOps(cur.doc, input.ops, { partial: !!input.partial, measure: measureFileText });
    var sameShape0 = !input.original || (Array.isArray(input.original) && input.original.length === input.ops.length);
    if (!r.ok && !input.partial) {
      /* Refused: still read what the other operations wrote, so wrong values there are reported in the same answer. */
      var refused = function (extra) { return { ok: false, code: (r.errors[0] && r.errors[0].code) || 'invalid', errors: r.errors.concat(extra || []), results: r.results }; };
      if (!r.checked) return Promise.resolve(refused());
      return parseDoc(r.checked, input.files, cur.project.assets, Object.assign({}, cur.srcOf), cur.blobs).then(function (pc) {
        var own = function (e) { return e.index != null && !r.errors.some(function (x) { return x.index === e.index && x.path === e.path; }); };
        var more = pc.ok ? [] : opErrors(pc.errors, r.checked, sameShape0 ? input.ops : null).filter(own);
        var unk = ((pc.res && pc.res.warnings) || pc.warnings || []).filter(function (w) { return (w.kind === 'unknown-key' && w.suggest) || w.kind === 'negative-size'; }).map(plainNeg);
        var typo = opErrors(unk, r.checked, sameShape0 ? input.ops : null).filter(function (e) { return own(e) && /^\/ops\/\d+\/(layer|layers\/\d+|set)\//.test(e.path); });
        return refused(more.concat(typo).slice(0, 40));
      }, function () { return refused(); });
    }
    var before = problemsOf(cur.warnings, cur.remote);
    var srcOf = Object.assign({}, cur.srcOf);
    var sameShape = !input.original || (Array.isArray(input.original) && input.original.length === input.ops.length);
    return parseDoc(r.doc, input.files, cur.project.assets, srcOf, cur.blobs).then(function (p) {
      var markFailed = function (errs) { errs.forEach(function (e) { if (e.index == null) return; (r.results || []).forEach(function (x) { if (x.index === e.index) { x.ok = false; x.code = 'invalid'; x.message = e.message; x.path = e.path; } }); }); };
      /* Fields the reader did not know: a near miss ("colour") fails the batch with the field that was meant; others are warnings. */
      var unknown = ((p.res && p.res.warnings) || p.warnings || []).filter(function (w) { return w.kind === 'unknown-key' || w.kind === 'negative-size'; }).map(plainNeg);
      var mapped = opErrors(unknown, r.doc, sameShape ? input.ops : null).map(function (e, i) { e.suggest = unknown[i].suggest; return e; }).filter(function (e) { return e.index != null && /^\/ops\/\d+\/(layer|layers\/\d+|set)\//.test(e.path); });
      var typos = mapped.filter(function (e) { return e.suggest; });
      if (!p.ok) { var pe = opErrors(p.errors, r.doc, sameShape ? input.ops : null).concat(typos); markFailed(pe); return { ok: false, code: 'invalid', errors: pe, warnings: (p.warnings || []).filter(function (w) { return w.kind !== 'unknown-key'; }), results: r.results }; }
      if (typos.length && !input.partial) { markFailed(typos); return { ok: false, code: 'invalid', errors: typos, results: r.results }; }
      var opWarnings = mapped.filter(function (e) { return !e.suggest || input.partial; }).map(function (e) { return { path: e.path, layer: e.layer, kind: 'unknown-key', message: e.message, suggest: e.suggest }; });
      var res = p.res;
      /* Ignored keys are told once, as warnings of this batch: the file written is the normalised one, without them. */
      var next = { project: res.project, notes: p.notes, blobs: Object.assign({}, cur.blobs, res.assets), srcOf: p.srcOf, warnings: (res.warnings || []).filter(function (w) { return w.kind !== 'unknown-key'; }), remote: res.remote, missing: p.missing, canvases: cur.canvases, regen: res.regenerate || [] };
      next.text = textOf(next.project, next.srcOf, next.notes, keepRefs(next));
      next.doc = JSON.parse(next.text);
      var probs = problemsOf(next.warnings, next.remote);
      var had = {}; before.forEach(function (x) { had[key(x)] = 1; });
      var extra = { results: r.results, applied: r.applied, errors: r.errors, partial: !!input.partial && r.errors.length > 0, newProblems: probs.filter(function (x) { return !had[key(x)]; }), dryRun: !!input.dryRun, opWarnings: opWarnings };
      if (input.dryRun) return summary(next, extra);
      var commit = function () { cur = next; return summary(cur, extra); };
      if (!A) return commit();
      /* Agent mode gets the canonical names; file-level extensions (notes, page.update, page.move, doc.update) stay here. */
      var orig = input.original || input.ops;
      if (isObj(orig) && Array.isArray(orig.ops)) orig = orig.ops;
      var forAgent = [].concat(orig).filter(isObj).map(function (o) { return Object.assign({}, o, { op: LE.link.canonical(o.op) }); })
        .filter(function (o) { return LE.link.FILE_OPS.indexOf(o.op) < 0; });
      if (!forAgent.length) return commit();
      return agentSession(A).then(function () { return A.apply(forAgent, { label: input.label || 'justedit CLI', partial: !!input.partial, ifRev: input.ifRev }); })
        .then(function (res) { return res && res.ok === false ? agentError(res) : commit(); }, function (e) { return agentError(e); });
    });
  }

  /* ---------------------------------------------------------------- render */
  function canvasFor(id) {
    if (cur.canvases[id]) return Promise.resolve(cur.canvases[id]);
    var studioMem = window.LEStudio && window.LEStudio.mem && window.LEStudio.mem[id];
    if (studioMem && studioMem.canvas) return Promise.resolve(studioMem.canvas);
    var blob = cur.blobs[id];
    if (!blob) return Promise.resolve(null);
    return createImageBitmap(blob).then(function (bmp) {
      var c = document.createElement('canvas'); c.width = bmp.width; c.height = bmp.height;
      c.getContext('2d').drawImage(bmp, 0, 0);
      if (bmp.close) bmp.close();
      cur.canvases[id] = c;
      return c;
    }, function () { return null; });
  }
  /* Pattern and texture backgrounds are drawn by the studio's background module at the page size. */
  function pageForRender(i) {
    var pg = clone(cur.project.pages[i]);
    var bg = pg.background;
    var C = window.LEStudioColor;
    if (bg && bg.spec && cur.regen.indexOf(i) >= 0 && C && typeof C.specToBg === 'function' && window.LEStudio) {
      var k = JSON.stringify([bg.spec, pg.width, pg.height]);
      cur.bgCache = cur.bgCache || {};
      var p = cur.bgCache[k] || (cur.bgCache[k] = C.specToBg(window.LEStudio, bg.spec, { width: pg.width, height: pg.height }).catch(function () { return null; }));
      return p.then(function (nb) { if (nb) pg.background = nb; return pg; });
    }
    return Promise.resolve(pg);
  }
  function renderCanvas(i, scale, transparent) {
    return pageForRender(i).then(function (pg) {
      var ids = LE.project.assetIds({ pages: [pg], assets: cur.project.assets, meta: cur.project.meta });
      if (pg.background && pg.background.src && ids.indexOf(pg.background.src) < 0) ids.push(pg.background.src);
      return Promise.all(ids.map(function (id) { return canvasFor(id).then(function (c) { return [id, c]; }); })).then(function (pairs) {
        var host = document.createElement('div');
        host.style.cssText = 'position:fixed;left:-10000px;top:0;width:64px;height:64px;pointer-events:none;';
        document.body.appendChild(host);
        var sc = new LE.Scene({ el: host, width: pg.width, height: pg.height });
        pairs.forEach(function (p) { if (p[1]) sc.addAsset(p[0], p[1]); });
        sc.load(pg);
        var done = function () { try { sc.destroy(); } catch (e) {} host.remove(); };
        return sc.render(scale, { includeBackground: !transparent }).then(function (c) { done(); return c; }, function (e) { done(); throw e; });
      });
    });
  }
  function pageList(sel) {
    var n = cur.project.pages.length;
    if (sel == null || sel === 'all') return sel === 'all' ? Array.from({ length: n }, function (_, i) { return i; }) : [0];
    var old = (cur.project.meta && cur.project.meta.studio && cur.project.meta.studio.pageIds) || [];
    var ids = cur.project.pages.map(function (p, k) { return (p && p.id) || old[k] || ''; });   /* page ids live on the pages (older files: meta.studio.pageIds) */
    var i = typeof sel === 'number' ? sel : (ids.indexOf(sel) >= 0 ? ids.indexOf(sel) : (/^\d+$/.test(String(sel)) ? Number(sel) : -1));
    if (!(i >= 0 && i < n)) return null;
    return [i];
  }
  /* Links on layers (layer.link): the same /Link annotations as the studio's PDF downloads, from the studio's own links
     module (assets/js/le-studio-links.js, LE.studioLinks.pdf). #page-<id> links need the page ids on the page documents. */
  function pdfLinks(bytes, list, root) {
    var ids = (cur.project.meta && cur.project.meta.studio && cur.project.meta.studio.pageIds) || [];
    var pages = list.map(function (i) {
      var pg = cur.project.pages[i];
      if (!pg || pg.id || !ids[i]) return pg;
      var cp = Object.assign({}, pg); cp.id = ids[i]; return cp;
    });
    var any = pages.some(function (pg) { return pg && (pg.layers || []).some(function (l) { return l && l.link; }); });
    if (!any) return Promise.resolve(bytes);
    if (LE.studioLinks && LE.studioLinks.pdf) return LE.studioLinks.pdf(bytes, pages);
    var P = window.LEStudioPanels;
    if (P && P._pdfLinks) return Promise.resolve(P._pdfLinks(bytes, pages));
    return Promise.resolve(LE.lazy(root + 'assets/js/le-studio-links.js')).then(function () {
      return LE.studioLinks && LE.studioLinks.pdf ? LE.studioLinks.pdf(bytes, pages) : bytes;
    }, function () { return bytes; });
  }
  function render(input) {
    if (!cur) return Promise.resolve({ ok: false, code: 'no-session', errors: [{ path: '', message: 'No design is open.' }] });
    var list = pageList(input.page == null && input.format === 'pdf' ? 'all' : input.page);   /* a PDF has every page unless one is asked for */
    if (!list) return Promise.resolve({ ok: false, code: 'invalid', errors: [{ path: '/page', message: 'There is no page ' + input.page + ' (pages are counted from 0, or use a page id).' }] });
    var fmt = input.format || 'png';
    var mime = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', pdf: 'application/pdf' }[fmt];
    if (!mime) return Promise.resolve({ ok: false, code: 'unsupported', errors: [{ path: '/format', message: 'Formats: png, jpg, webp, pdf.' }] });
    var out = [];
    var chain = Promise.resolve();
    var canvases = [];
    list.forEach(function (i) {
      chain = chain.then(function () {
        var pg = cur.project.pages[i];
        var scale = input.scale || 1;
        if (input.maxEdge) scale = Math.min(scale, input.maxEdge / Math.max(pg.width, pg.height));
        if (pg.width * scale * pg.height * scale > 16384 * 16384 / 4) return Promise.reject(Object.assign(new Error('That render would be larger than the browser can draw; use a smaller --scale.'), { code: 'too-large' }));
        return renderCanvas(i, scale, !!input.transparent && fmt !== 'jpg' && fmt !== 'jpeg' && fmt !== 'pdf').then(function (c) {
          if (fmt === 'pdf') { canvases.push(c); return null; }
          return new Promise(function (res) { c.toBlob(res, mime, input.quality || (mime === 'image/png' ? undefined : 0.92)); }).then(function (blob) {
            return blobToB64(blob).then(function (b64) { out.push({ index: i, width: c.width, height: c.height, mime: mime, bytes: blob.size, data: b64 }); });
          });
        });
      });
    });
    return chain.then(function () {
      if (fmt !== 'pdf') return { ok: true, pages: out };
      var root = document.documentElement.getAttribute('data-root') || '../';
      if (root.charAt(root.length - 1) !== '/') root += '/';
      var ready = LE.pdf && LE.pdf.fromImages ? Promise.resolve() : LE.lazy(root + 'assets/js/le-pdf.js');
      return ready.then(function () { return LE.pdf.fromImages(canvases, { pageSize: 'fit', margin: 0, metadata: { title: cur.project.name } }); }).then(function (bytes) {
        return pdfLinks(bytes, list, root);
      }).then(function (bytes) {
        var blob = bytes instanceof Blob ? bytes : new Blob([bytes], { type: 'application/pdf' });
        return blobToB64(blob).then(function (b64) { return { ok: true, pages: [{ index: list[0], pages: list.length, width: canvases[0].width, height: canvases[0].height, mime: 'application/pdf', bytes: blob.size, data: b64 }] }; });
      });
    }).catch(function (e) { return { ok: false, code: e.code || 'invalid', errors: [{ path: '', message: String(e.message || e) }] }; });
  }

  /* ---------------------------------------------------------------- read helpers */
  function state(input) {
    if (!cur) return { ok: false, code: 'no-session', errors: [{ path: '', message: 'No design is open.' }] };
    var out = { ok: true, mode: agent() ? 'agent' : 'fallback', outline: LE.link.outline(cur.doc), problems: problemsOf(cur.warnings, cur.remote) };
    if (input && input.full) out.text = cur.text;
    return out;
  }
  /* Brand checks (docs/FORMAT-BRAND.md): input.brand is brand-file text, or absent for the design's own inline brand. */
  function brandLib() {
    if (LE.brand) return Promise.resolve(LE.brand);
    var root = document.documentElement.getAttribute('data-root') || '../';
    return Promise.resolve(LE.lazy(root + (/\/$/.test(root) ? '' : '/') + 'assets/js/le-brand.js')).then(function () { return LE.brand; });
  }
  function brand(input) {
    if (!cur && !input.only) return { ok: false, code: 'no-session', errors: [{ path: '', message: 'No design is open.' }] };
    return brandLib().then(function (B) {
      var b = null, notes = [];
      if (input.brand != null) {
        var r = B.read(input.brand);
        if (!r.ok) return { ok: false, code: 'invalid', errors: r.errors.map(function (e) { return { path: e.path, message: 'Brand file: ' + e.message }; }) };
        b = r.brand; notes = r.warnings;
      } else if (cur) b = B.of(cur.project.meta && cur.project.meta.studio && cur.project.meta.studio.brand);
      if (!b) return { ok: true, brand: null, problems: [], fixes: [] };
      var w = input.only ? [] : B.lint(cur.project, b);
      return { ok: true, brand: b, summary: B.summary(b), notes: notes, problems: w.map(function (x) { return { path: x.path, layer: x.layer || null, kind: x.kind, message: x.message, fix: x.fix || undefined }; }), fixes: B.fixes(w) };
    });
  }
  /* pixelDiff({ a, b }): two pictures (base64) → where they differ, as a picture: the second one faded, changed pixels marked. */
  function pixelDiff(input) {
    var load = function (b64) { return createImageBitmap(b64ToBlob(b64, input.mime || 'image/png')); };
    return Promise.all([load(input.a), load(input.b)]).then(function (im) {
      var w = Math.max(im[0].width, im[1].width), h = Math.max(im[0].height, im[1].height);
      var data = im.map(function (bmp) { var c = document.createElement('canvas'); c.width = w; c.height = h; var x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(bmp, 0, 0); return x.getImageData(0, 0, w, h); });
      var A = data[0].data, B = data[1].data, tol = input.tolerance == null ? 12 : input.tolerance, changed = 0;
      var outc = document.createElement('canvas'); outc.width = w; outc.height = h;
      var ox = outc.getContext('2d'), od = ox.createImageData(w, h), O = od.data;
      for (var i = 0; i < A.length; i += 4) {
        var diff = Math.abs(A[i] - B[i]) > tol || Math.abs(A[i + 1] - B[i + 1]) > tol || Math.abs(A[i + 2] - B[i + 2]) > tol || Math.abs(A[i + 3] - B[i + 3]) > tol;
        if (diff) { changed++; O[i] = 255; O[i + 1] = 0; O[i + 2] = 170; O[i + 3] = 255; }
        else { var g = 255 - (255 - (B[i] * 0.299 + B[i + 1] * 0.587 + B[i + 2] * 0.114)) * 0.3; O[i] = O[i + 1] = O[i + 2] = g; O[i + 3] = 255; }
      }
      ox.putImageData(od, 0, 0);
      return new Promise(function (res) { outc.toBlob(res, 'image/png'); }).then(blobToB64).then(function (b64) {
        return { ok: true, width: w, height: h, changed: changed, total: w * h, share: Math.round(changed / (w * h) * 1e6) / 1e6, sameSize: im[0].width === im[1].width && im[0].height === im[1].height, data: b64 };
      });
    });
  }
  function find(input) {
    if (!cur) return { ok: false, code: 'no-session', errors: [{ path: '', message: 'No design is open.' }] };
    var q = String(input.query || '').toLowerCase();
    var hits = [];
    (cur.doc.pages || []).forEach(function (p, pi) {
      (p.layers || []).forEach(function (l, li) {
        var hay = [l.id, l.name, l.type, l.text, l.font, l.shape, l.assetId, l.icon, typeof l.src === 'string' && !/^data:/.test(l.src) ? l.src : ''].filter(Boolean).join(' ').toLowerCase();
        if (!q || hay.indexOf(q) >= 0) hits.push({ page: pi, index: li, path: '/pages/' + pi + '/layers/' + li, id: l.id, type: l.type, name: l.name || l.id, text: l.type === 'text' ? String(l.text).slice(0, 120) : undefined, box: { x: l.x, y: l.y, w: l.w, h: l.h } });
      });
    });
    return { ok: true, matches: hits };
  }
  function slug(s) { return String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''); }
  function match(q, parts) { if (!q) return true; var h = parts.filter(Boolean).join(' ').toLowerCase(); return String(q).toLowerCase().split(/\s+/).every(function (t) { return h.indexOf(t) >= 0; }); }
  function catalog(input) {
    var kind = input.kind, q = input.query || '';
    var lim = input.limit || 60;
    /* Expert effects: the index, one effect in full by id, "schema" or "actions" (LEAgent.catalog("fx")). */
    if (kind === 'fx' || kind === 'effects') return Promise.resolve(window.LEAgent.catalog('fx', q, { limit: lim }));
    /* Charts: types, options and themes (LEAgent.catalog("charts")). */
    if (kind === 'charts' || kind === 'chart') return Promise.resolve(window.LEAgent.catalog('charts'));
    /* Poster recipes, generated art kinds and text presets (LEAgent.catalog("posters" | "art")). */
    if (kind === 'shapegen') return Promise.resolve(window.LEAgent.catalog('shapegen', q));
    if (kind === 'posters' || kind === 'poster' || kind === 'art') return Promise.resolve(window.LEAgent.catalog(kind === 'art' ? 'art' : 'posters', q));
    if (kind === 'fonts') return Promise.resolve({ ok: true, items: LE.fonts.list().filter(function (f) { return match(q, [f.family, f.category]); }).map(function (f) { return { family: f.family, category: f.category, weights: f.weights, italic: !!f.italic }; }) });
    if (kind === 'shapes') return Promise.resolve({ ok: true, items: LE.assets.shapes().filter(function (s) { return match(q, [s.id, s.name, s.group]); }).map(function (s) { return { id: s.id, name: s.name, params: s.params ? Object.keys(s.params) : undefined }; }) });
    if (kind === 'recipes') return Promise.resolve({ ok: true, items: (LE.recipes.builtins || []).map(function (r) { return { id: r.metadata.id, name: r.metadata.name, description: r.metadata.description || '', tags: r.metadata.tags || [] }; }).filter(function (r) { return match(q, [r.id, r.name, r.description, (r.tags || []).join(' ')]); }) });
    if (kind === 'sizes') {
      var S = (window.LEStudio && window.LEStudio.SIZES) || [];
      return Promise.resolve({ ok: true, items: S.filter(function (s) { return match(q, [s.id, s.name, slug(s.name), s.group, s.w + 'x' + s.h]); }).map(function (s) { return { id: s.id, preset: slug(s.name), name: s.name, group: s.group, width: s.w, height: s.h }; }) });
    }
    if (kind === 'layouts') {
      var n = Number(q) || 0;
      var out = [];
      for (var k = n || 1; k <= (n || 9); k++) LE.collage.layouts(k, 1).forEach(function (l) { out.push({ id: l.id, cells: k, name: l.name || LE.collage.layoutName && LE.collage.layoutName(l.id) || l.id }); });
      return LE.collage.index().then(function (ix) {
        var styles = ((ix && (ix.templates || ix.styles || ix.items)) || []).slice(0, 400).map(function (t) { return { template: t.id, name: t.name, photos: t.slots || t.count || t.photos }; });
        return { ok: true, items: out, templates: styles };
      }, function () { return { ok: true, items: out }; });
    }
    if (kind === 'makers') return LE.makers.ready().then(function (list) { return { ok: true, items: list.filter(function (m) { return match(q, [m.id, m.name, m.category, m.summary, (m.keywords || []).join(' ')]); }).map(function (m) { return { id: m.id, name: m.name, category: m.category, summary: m.summary, sizes: m.sizes.map(function (s) { return s.id; }), styles: m.styles.map(function (s) { return s.id; }), inputs: m.inputs.map(function (i) { var o = { key: i.key, type: i.type, label: i.label }; if (i.required) o.required = true; if (i.max) o.max = i.max; if (i.options) o.options = i.options.map(function (x) { return x.id || x; }); return o; }), sample: m.sample && m.sample.values }; }) }; });
    if (kind === 'icons') {
      if (!q) return Promise.resolve({ ok: true, items: LE.assets.sets().filter(function (s) { return s.kind !== 'shape'; }), hint: 'Give a query, e.g. "sun" or "arrow"; icon ids look like lucide:sun.' });
      return Promise.all(['lucide', 'phosphor', 'emoji', 'stickers'].map(function (s) { return LE.assets.load(s).catch(function () {}); })).then(function () {
        var hits = LE.assets.search(q, { limit: lim }) || [];
        return { ok: true, items: hits.slice(0, lim).map(function (h) { return { id: h.id || ((h.set || '') + ':' + (h.name || '')), name: h.name || h.label || '', set: h.set }; }) };
      });
    }
    return Promise.resolve({ ok: false, code: 'invalid', errors: [{ path: '/kind', message: 'Catalogues: fonts, icons, shapes, recipes, makers, layouts, sizes, fx, photos, posters, art, shapegen.' }] });
  }
  function make(input) {
    return LE.makers.build(input.id, input.values || {}, { style: input.style, size: input.size }).then(function (r) {
      var studio = { originalSize: { w: r.pages[0].width, h: r.pages[0].height }, fit: 'cover', focal: { x: 0.5, y: 0.5 }, scaleContent: true };
      var raw = { schema: LE.project.SCHEMA, v: LE.project.VERSION, name: r.name, kind: 'design', pages: r.pages, activePage: 0, assets: {}, meta: { app: '2.0', studio: studio } };
      var chk = LE.project.validate(raw);
      if (!chk.ok) return { ok: false, code: 'invalid', errors: (chk.errors || []).map(function (m) { return { path: '', message: m }; }) };
      var text = LE.design.stringify(chk.project, { images: 'ids' }).text;
      return { ok: true, text: text, warnings: r.warnings || [] };
    }, function (e) { return { ok: false, code: 'invalid', errors: (e.errors || [{ key: '', message: e.message }]).map(function (x) { return { path: '/values' + (x.key ? '/' + x.key : ''), message: x.message }; }) }; });
  }
  function validate(input) {
    var raw;
    try { raw = JSON.parse(input.text); } catch (e) { return Promise.resolve({ ok: false, errors: [{ path: '', message: 'This is not valid JSON: ' + String(e.message).slice(0, 160) }], warnings: [] }); }
    return parseDoc(raw, input.files, null, {}).then(function (r) {
      return { ok: r.ok, errors: r.errors || [], warnings: r.warnings || [], problems: r.ok ? problemsOf(r.res.warnings, r.res.remote) : [], remote: r.ok ? r.res.remote : [] };
    });
  }
  /* ---------------------------------------------------------------- containers */
  /* What leaves in a converted file (assets/js/le-files-out.js, the studio's own export gate). clean: a copy without what
     others do not need. Else the design as it is, and "holds" counts what of that is inside, so the command can say so.
     → { project, blobs, removed, left, holds } */
  function outgoing(project, pack, clean) {
    /* Always through need(): until the module is loaded LE.filesOut may be a stand-in whose functions only give promises. */
    var ready = LE.modules && LE.modules.need ? Promise.resolve(LE.modules.need('filesout')) : Promise.resolve();
    return ready.then(function () { return !!LE.filesOut; }, function () { return false; }).then(function (ok) {
      if (!ok) { if (clean) throw new Error('The file check did not load, so no file was written.'); return { project: project, blobs: cur.blobs }; }
      var holds = function (p, d) {
        var a = LE.filesOut.audit(p);
        return {
          unused: pack ? a.unused.length : 0, history: pack ? a.history : 0, details: d.detailed || 0, located: d.located || 0,
          notes: a.notes + (pack ? 0 : (cur.notes || []).length), hiddenPages: pack ? a.hiddenPages : 0, hiddenLayers: a.hiddenLayers, covers: a.covers
        };
      };
      /* Notes, hidden layers and covers stay in a cleaned file too, so they are still counted. */
      if (clean) return LE.filesOut.clean(project, LE.filesOut.PROFILES.share, { blobs: cur.blobs }).then(function (o) { o.holds = holds(o.project, {}); return o; });
      return LE.filesOut.photoDetails(project, { blobs: cur.blobs }).catch(function () { return {}; }).then(function (d) {
        return { project: project, blobs: cur.blobs, holds: holds(project, d) };
      });
    });
  }
  function exportProject(input) {
    if (!cur) return Promise.resolve({ ok: false, code: 'no-session', errors: [{ path: '', message: 'No design is open.' }] });
    var p = clone(cur.project);
    p.id = p.id || 'd' + Date.now().toString(36);
    return outgoing(p, true, input && input.clean).then(function (o) {
      return LE.project.exportFile(o.project, { blobs: o.blobs }).then(blobToB64).then(function (b64) { return { ok: true, data: b64, removed: o.removed, left: o.left, holds: o.holds }; });
    });
  }
  function importProject(input) {
    var blob = b64ToBlob(input.data, 'application/zip');
    var file = new File([blob], input.name || 'design.jepack', { type: 'application/zip' });
    return LE.project.readFile(file).then(function (r) {
      var project = r.project;
      var srcOf = {};
      cur = { project: project, notes: null, blobs: Object.assign({}, r.blobs), srcOf: srcOf, warnings: [], remote: [], canvases: {}, regen: [] };
      return LE.design.exportText(project, { images: 'embed', blobs: cur.blobs }).then(function (t) {
        return LE.design.parse(t.text).then(function (res) {
          if (!res.ok) return { ok: false, code: 'invalid', errors: res.errors };
          cur.warnings = res.warnings;
          cur.text = textOf(cur.project, srcOf, null);
          cur.doc = JSON.parse(cur.text);
          return summary(cur, { importWarnings: r.warnings || [] });
        });
      });
    }, function (e) { return { ok: false, code: 'invalid', errors: [{ path: '', message: String(e.message || e) }] }; });
  }
  /* The open design as text with images embedded (data URIs) or as assets/<name>.<ext> paths (+ the bytes). */
  function exportText(input) {
    if (!cur) return Promise.resolve({ ok: false, code: 'no-session', errors: [{ path: '', message: 'No design is open.' }] });
    var images = input.images === 'paths' ? 'paths' : 'embed';
    return outgoing(cur.project, false, input.clean).then(function (o) { return LE.design.exportText(o.project, { images: images, blobs: o.blobs }).then(function (r) {
      var text = r.text;
      if (cur.notes && cur.notes.length) text = text.replace(/\n\}\s*$/, ',\n  "notes": [\n' + cur.notes.map(function (n) { return '    ' + JSON.stringify(n); }).join(',\n') + '\n  ]\n}\n');
      return Promise.all((r.assets || []).map(function (a) {
        var b = a.blob || o.blobs[a.id];
        return b ? blobToB64(b).then(function (d) { return { id: a.id, path: a.path, type: a.type, data: d }; }) : { id: a.id, path: a.path, missing: true };
      })).then(function (assets) { return { ok: true, text: text, assets: images === 'paths' ? assets : [], missing: r.missing || [], removed: o.removed, left: o.left, holds: o.holds }; });
    }); });
  }
  /* ---------------------------------------------------------------- PDF tools (the PDF Studio's own functions, bytes in, bytes out)
     input: { action, files: [{ name, data (base64) }], opts } → { ok, outputs: [{ name, data, bytes, pages }], report } */
  function pdfRoot() { var r = document.documentElement.getAttribute('data-root') || '../'; return r.charAt(r.length - 1) === '/' ? r : r + '/'; }
  function b64ToU8(b64) { var bin = atob(b64), u = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u; }
  function u8ToB64(u) {
    var bytes = u instanceof Uint8Array ? u : new Uint8Array(u), s = '', CH = 0x8000;
    for (var i = 0; i < bytes.length; i += CH) s += String.fromCharCode.apply(null, bytes.subarray(i, i + CH));
    return btoa(s);
  }
  /* The runner is shared with agent mode in the PDF Studio: assets/js/le-pdf-agent.js (LE.pdfAgent.run). */
  function pdf(input) {
    var ready = LE.pdfAgent ? Promise.resolve() : Promise.resolve(LE.lazy(pdfRoot() + 'assets/js/le-pdf-agent.js'));
    return ready.then(function () {
      var files = (input.files || []).map(function (f) { return { name: f.name, bytes: b64ToU8(f.data) }; });
      return LE.pdfAgent.run(input.action, files, input.opts || {});
    }).then(function (r) {
      return { ok: true, action: r.action, report: r.report, outputs: r.outputs.map(function (x) { return { name: x.name, data: u8ToB64(x.bytes), bytes: x.bytes.length, pages: x.pages }; }) };
    });
  }
  /* Create many on the open design (LEAgent.bulk): one design per row → a zip or a PDF, base64. */
  function bulk(input) {
    if (!cur) return Promise.resolve({ ok: false, code: 'no-session', errors: [{ path: '', message: 'No design is open.' }] });
    var A = agent();
    if (!A || typeof A.bulk !== 'function') return Promise.resolve({ ok: false, code: 'unsupported', errors: [{ path: '', message: 'Create many needs the studio engine (it is not available in the fallback adapter).' }] });
    var o = {};
    ['rows', 'csv', 'output', 'name', 'page', 'scale', 'quality', 'dryRun', 'skipProblems', 'mapping', 'photos'].forEach(function (k) { if (input[k] !== undefined) o[k] = input[k]; });
    return agentSession(A).then(function () { return A.bulk(o); }).then(function (r) {
      if (!r || r.ok === false) return { ok: false, code: (r && r.code) || 'invalid', errors: (r && r.errors && r.errors.length) ? r.errors : [{ path: (r && r.path) || '', message: (r && r.message) || 'Create many did not finish.' }] };
      return r;
    });
  }
  /* Batch edit (the studio's Batch wizard, headless): one photo in, the same look on it, one picture out. The photo becomes a
     one-layer design ("photo"), so every design operation works on it: recipe, fx.add, text, a watermark, a crop.
     input: { name, data (base64), recipe, strength, fx: [entries], ops: [operations], format, maxEdge, quality } */
  /* The verdict on a photo's final cut-out (after cutout.brush, clean … in the same batch), with the photo's pixels. */
  function finalFeedback(blob, layerId) {
    var layer = layerById(cur.doc, layerId), uri = layer && isObj(layer.cutout) ? layer.cutout.src : null;
    if (typeof uri !== 'string' || !/^data:image\//i.test(uri) || !LE.cutoutKit || !LE.cutoutKit.feedbackOf) return Promise.resolve(null);
    /* after decontaminate the layer shows a cleaned copy of the photo: judge the edge against that */
    var shown = layer.src && photoCache.get(layer.src);
    return Promise.all([shown || createImageBitmap(blob),fetch(uri).then(function (r) { return r.blob(); }).then(function (b) { return createImageBitmap(b); })]).then(function (bm) {
      var ph = document.createElement('canvas'); ph.width = bm[0].width; ph.height = bm[0].height; ph.getContext('2d').drawImage(bm[0], 0, 0);
      var mk = document.createElement('canvas'); mk.width = bm[1].width; mk.height = bm[1].height; mk.getContext('2d').drawImage(bm[1], 0, 0);
      bm.forEach(function (b) { if (b.close) b.close(); });
      var sc = Math.min(1, CUT_FEEDBACK_SIDE / Math.max(mk.width, mk.height)), w = Math.max(1, Math.round(mk.width * sc)), h = Math.max(1, Math.round(mk.height * sc));
      return LE.cutoutKit.feedbackOf(Object.assign({}, layer, { cutout: {} }), ph, alphaOfCanvas(mk, w, h), w, h, { preview: false });
    }).catch(function () { return null; });
  }
  /* What else to try, without the model that just ran. */
  function otherModels(used) {
    var tips = [['u2net_human_seg-int8', 'u2net-human for people'], ['u2net-int8', 'u2net for fine edges']].filter(function (t) { return t[0] !== used; }).map(function (t) { return t[1]; });
    return (tips.length ? 'another model (' + tips.join(', ') + '), or ' : '') + 'a box around the subject';
  }
  function batchPhoto(input) {
    var type = typeOf(input.name) || 'image/jpeg', blob = b64ToBlob(input.data, type);
    return createImageBitmap(blob).then(function (bmp) {
      var w = bmp.width, h = bmp.height; if (bmp.close) bmp.close();
      var file = 'photo' + (/\.[a-z0-9]+$/i.exec(input.name || '') || ['.jpg'])[0].toLowerCase(), files = {};
      files[file] = input.data;
      /* A cut-out in the batch: PNG with a see-through background by default (or the "background" colour given). */
      var cuts = (input.ops || []).some(function (o) { return isObj(o) && /^(image\.cutout|cutout\.)/.test(String(LE.link.canonical(o.op) || o.op)); });
      var bgc = typeof input.background === 'string' && /^#[0-9a-f]{3,8}$/i.test(input.background) ? input.background : null;
      var text = JSON.stringify({ format: LE.design.FORMAT, version: 1, name: input.name || 'photo', pages: [{ width: w, height: h, background: bgc || '#ffffff', layers: [{ id: 'photo', type: 'image', src: file, x: 0, y: 0, w: w, h: h }] }] });
      return load({ text: text, files: files }).then(function (r) {
        if (!r || r.ok === false) return r;
        var ops = [];
        if (input.recipe) ops.push({ op: 'recipe', id: 'photo', recipe: input.recipe, strength: input.strength == null ? 100 : input.strength });
        (input.fx || []).forEach(function (e) { ops.push({ op: 'fx.add', layer: 'photo', entry: e }); });
        (input.ops || []).forEach(function (o) { ops.push(o); });
        return (ops.length ? apply({ ops: ops }) : Promise.resolve({ ok: true })).then(function (a) {
          if (a && a.ok === false) return a;
          var fmt = input.format === 'jpeg' ? 'jpg' : input.format || (cuts ? 'png' : type === 'image/png' ? 'png' : type === 'image/webp' ? 'webp' : 'jpg');
          var scale = input.maxEdge ? Math.min(1, input.maxEdge / Math.max(w, h)) : 1;
          var cutInfo = ((a && a.results) || []).filter(function (x) { return x && x.cutout === 'model'; }).map(function (x) {
            var fb = x.feedback || {};
            return { model: x.model, coverage: x.coverage, verdict: fb.verdict, issues: (fb.issues || []).map(function (q) { var o = { issue: q.issue, severity: q.severity, why: q.why }; if (q.op) o.op = q.op; return o; }),
              /* The studio's advice says "send issues[0].op"; here that means a second run with it in ops. */
              next: x.next || (fb.verdict && fb.verdict !== 'good' ? 'Run again with ops [issues[0].op] after the cut-out (CLI: --ops), or ' + otherModels(x.model) + '.' : fb.verdict === 'good' ? 'The cut-out looks clean.' : fb.next) };
          });
          var edited = cutInfo.length && (input.ops || []).some(wantsKit);
          return (edited ? finalFeedback(blob, 'photo') : Promise.resolve(null)).then(function (fb) {
            if (!fb) return;
            var c = cutInfo[0];
            c.verdict = fb.verdict; c.after = 'the final cut-out, after the other operations';
            c.issues = (fb.issues || []).map(function (q) { var o = { issue: q.issue, severity: q.severity, why: q.why }; if (q.op) o.op = q.op; return o; });
            if (fb.metrics && fb.metrics.kept != null) c.coverage = fb.metrics.kept;
            c.next = fb.verdict === 'good' ? 'The cut-out looks clean.' : 'Run again with ops [issues[0].op] added (CLI: --ops), or ' + otherModels(c.model) + '.';
          }).then(function () { return render({ page: 0, scale: scale, format: fmt, quality: input.quality, transparent: cuts && !bgc }); }).then(function (out) {
            if (!out.ok) return out;
            var p = out.pages[0];
            var res = { ok: true, width: p.width, height: p.height, mime: p.mime, bytes: p.bytes, data: p.data, format: fmt, source: { width: w, height: h } };
            if (cutInfo.length) res.cutout = cutInfo[0];
            if (cuts && !bgc && fmt === 'jpg') res.warning = 'JPG has no transparency: the cut-out is on white. Use --format png or webp for a see-through background, or --background <colour>.';
            return res;
          });
        });
      });
    }, function () { return { ok: false, code: 'invalid', errors: [{ path: '/inputs', message: (input.name || 'A file') + ' is not a picture this browser can open (JPEG, PNG, WebP, GIF, AVIF).' }] }; });
  }
  function selfTest() {
    /* Proves the network seal from inside the page: any request off this origin must fail. */
    return fetch('https://example.com/le-cli-seal-check', { cache: 'no-store', mode: 'no-cors' }).then(function () { return { sealed: false }; }, function () { return { sealed: true }; });
  }
  function info() {
    var A = window.LEAgent;
    return {
      ok: true, mode: agent() ? 'agent' : 'fallback', ready: !!(LE && LE.design && LE.Scene && LE.link),
      format: LE.design && LE.design.VERSION, agent: A ? { protocol: A.protocol || null, hasApplyExternal: typeof A.applyExternal === 'function' } : null,
      headless: window.LE_AGENT_HEADLESS === true, userAgent: navigator.userAgent, ops: LE.link ? LE.link.OPS : []
    };
  }

  function guard(fn) {
    return function (input) {
      try {
        return Promise.resolve(fn(input || {})).catch(function (e) { return { ok: false, code: (e && e.code) || 'invalid', errors: [{ path: '', message: String((e && e.message) || e) }] }; });
      } catch (e) { return Promise.resolve({ ok: false, code: 'invalid', errors: [{ path: '', message: String((e && e.message) || e) }] }); }
    };
  }
  window.__lecli = {
    info: guard(info), load: guard(load), apply: guard(apply), state: guard(state), render: guard(render), find: guard(find),
    catalog: guard(catalog), make: guard(make), validate: guard(validate), selfTest: guard(selfTest), brand: guard(brand), pixelDiff: guard(pixelDiff),
    exportProject: guard(exportProject), importProject: guard(importProject), exportText: guard(exportText), pdf: guard(pdf), bulk: guard(bulk), batchPhoto: guard(batchPhoto),
    close: function () { cur = null; return true; }
  };
})();
