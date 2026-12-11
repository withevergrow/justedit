/* JustEdit layered scene. Document units stay independent of zoom.

   Calls for hosts that want to stay out of the way of a gesture (all additive):

   scene.on('gesture', fn)   fn({ phase: 'start' | 'end', type }). type is 'move', 'resize', 'rotate', 'pan', 'pinch'
                             (two-finger zoom), 'wheel' (wheel zoom or scroll; ends 120 ms after the last wheel event),
                             'crop', 'draw' (pen, eraser, new shape) or 'marquee'. A two-finger resize of one object
                             reports 'resize'. Every start is followed by exactly one end, and the end comes after the
                             last 'change' and 'select' of that gesture. A plain tap reports nothing.
   scene.hold(true | false)  While held, a change of the host element's size neither reallocates nor redraws the canvas:
                             the last frame keeps its size in pixels (CSS never stretches or squashes canvas.le-view,
                             held or not) and its place in the window: when the host's box moves as it changes size,
                             the frame is shifted back, so the page stays still. Call hold(true) before changing the
                             layout. Changes to the document still draw, at the held size. hold(false) measures the
                             host, places the handles and draws once, in the same task. After a plain hold it does not
                             change zoom or pan: call fit() after it if wanted. Not counted: two hold(true) need one
                             hold(false).
   scene.holdTo(to, ms, easing)  Moves and scales the held frame (and the handles with it) by transform alone, in step
                             with the host's own motion, to where the page will be at release. Holds first if not held.
                             `to` is either the view the host will show at release, { zoom, panX, panY } (as view()
                             gives, in the host box as it will be then: exact, the host computes it with its own fit),
                             or the host's box at release, { width, height } (the scene keeps the page in it: a page
                             that is wholly in view is fitted again with the margin it has now, a zoomed-in page keeps
                             its zoom and its centre). Add { left, top } (window coordinates, as viewRect() gives) when
                             the box will not be where it is at the time of the call. ms and easing are the host's own
                             (a CSS easing; ms 0 or none jumps, for a motion the host drives frame by frame). A new
                             call starts from where the frame is at that moment. From the call on, view(), zoom(),
                             screenRect(), pageRect() and pointer input use the view of release, in the host's box as
                             it is (so they are right as soon as the box has its final place, and agree with each
                             other throughout; for the length of the move they are ahead of the picture). hold(false)
                             sizes the canvas and draws that view once in the same task, so nothing snaps; it reports
                             the view by a 'zoom' event (one, at release). scene.shownView() gives the view that is
                             on screen at this moment (part way through the move), for a host that stops the move at a
                             press: v = scene.shownView(); scene.hold(false); scene.setView(v.zoom, v.panX, v.panY). The scene does not look at prefers-reduced-motion here: pass ms 0 when the
                             host itself does not travel.
                             Example, a phone sheet growing by n px over 320 ms:
                               var r = scene.viewRect(true);
                               scene.hold(true);                                 // before the layout changes
                               scene.holdTo(fitView(r.width, r.height - n), 320, 'cubic-bezier(.2,.8,.2,1)');
                               ... at the end of the motion: scene.hold(false);
                             The view preview (below) and its helpers free their bitmaps as the gesture caches do: at
                             once on the low tier, after 8 s of rest elsewhere, and when the tab is hidden.
   scene.viewRect(fresh)     The host element's rectangle in the viewport: { x, y, left, top, width, height, right,
                             bottom }. It is measured again after a resize of the host, any scroll, a window resize and
                             at every pointer down; between those, during a gesture, the kept copy is returned with no
                             layout read. A caller that has just changed layout itself passes true to measure now. */
(function (global) {
  'use strict';

  var LE = global.LE = global.LE || {};

  if (!LE.lazy) {
    var lazyLoads = {};
    LE.lazy = function (src) {
      src = String(src || '');
      if (lazyLoads[src]) return lazyLoads[src];
      lazyLoads[src] = new Promise(function (resolve, reject) {
        var nodes = document.getElementsByTagName('script');
        var found = null;
        for (var i = 0; i < nodes.length; i++) {
          if (nodes[i].getAttribute('data-le-src') === src || nodes[i].src === src) { found = nodes[i]; break; }
        }
        function fail() { delete lazyLoads[src]; if (script && script.parentNode) script.parentNode.removeChild(script); reject(new Error('Could not load ' + src)); }   /* forgotten, so the next call tries again */
        if (found && found.getAttribute('data-le-loaded') === '1') { resolve(); return; }
        var script = found || document.createElement('script');
        script.async = true;
        script.setAttribute('data-le-src', src);
        script.addEventListener('load', function () {
          script.setAttribute('data-le-loaded', '1');
          resolve();
        });
        script.addEventListener('error', fail);
        if (!found) {
          script.src = src;
          document.head.appendChild(script);
        }
      });
      return lazyLoads[src];
    };
  }

  if (!LE.perf) {
    var PERF_KEY = 'le-perf';
    function readMode() {
      try {
        var m = global.localStorage && localStorage.getItem(PERF_KEY);
        if (m === 'quality' || m === 'saver' || m === 'auto') return m;
      } catch (e) { /* private mode */ }
      return 'auto';
    }
    function levelFrom(mode) {
      if (mode === 'quality') return 'high';
      if (mode === 'saver') return 'low';
      var tier = (LE.device && LE.device.tier) ? LE.device.tier() : 'desktop';
      if (tier === 'desktop') return 'high';
      if (tier === 'modern') return 'mid';
      return 'low';
    }
    LE.perf = {
      mode: readMode,
      set: function (mode) {
        if (mode !== 'quality' && mode !== 'saver' && mode !== 'auto') mode = 'auto';
        try { localStorage.setItem(PERF_KEY, mode); } catch (e2) { /* ignore */ }
      },
      level: function () { return levelFrom(readMode()); },
      previewMax: function () {
        var level = levelFrom(readMode());
        return level === 'high' ? 2400 : level === 'mid' ? 1600 : 1000;
      },
      pdfScale: function () {
        var level = levelFrom(readMode());
        return level === 'high' ? 2 : level === 'mid' ? 1.5 : 1;
      },
      fps: function () {
        var level = levelFrom(readMode());
        return level === 'high' ? 60 : level === 'mid' ? 45 : 30;
      }
    };
  }

  function num(v, d) { v = Number(v); return isFinite(v) ? v : d; }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function hash32(s) {
    s = String(s || '');
    var h = 2166136261;
    for (var i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
    return (h >>> 0).toString(36);
  }
  function clone(v) { return v == null ? v : JSON.parse(JSON.stringify(v)); }
  function uid() {
    uid.n = (uid.n || 0) + 1;
    return 'l' + uid.n.toString(36) + Math.floor(Math.random() * 1296).toString(36);
  }
  function asIds(ids) {
    if (!ids) return [];
    if (typeof ids === 'string') return [ids];
    var out = [];
    for (var i = 0; i < ids.length; i++) if (ids[i]) out.push(ids[i]);
    return out;
  }
  function round3(n) { return Math.round(n * 1000) / 1000; }

  var BLENDS = {
    'source-over': 1, normal: 1, multiply: 1, screen: 1, overlay: 1, darken: 1, lighten: 1,
    'color-dodge': 1, 'color-burn': 1, 'hard-light': 1, 'soft-light': 1, difference: 1,
    exclusion: 1, hue: 1, saturation: 1, color: 1, luminosity: 1
  };
  function blendOf(name) {
    if (name === 'normal' || !name) return 'source-over';
    return BLENDS[name] ? name : 'source-over';
  }

  var SHAPE_ALIAS = {
    rectangle: 'rect', circle: 'ellipse', round: 'rounded-rect', rounded: 'rounded-rect',
    'rounded-rectangle': 'rounded-rect', 'round-rect': 'rounded-rect', rrect: 'rounded-rect'
  };

  function r2(n) { return Math.round(n * 100) / 100; }

  var pinSeq = 0;
  function roundedPath(w, h, r) {
    r = Math.max(0, Math.min(num(r, 0), w / 2, h / 2));
    if (r <= 0) return 'M0 0H' + r2(w) + 'V' + r2(h) + 'H0Z';
    return 'M' + r2(r) + ' 0H' + r2(w - r) +
      'A' + r2(r) + ' ' + r2(r) + ' 0 0 1 ' + r2(w) + ' ' + r2(r) +
      'V' + r2(h - r) + 'A' + r2(r) + ' ' + r2(r) + ' 0 0 1 ' + r2(w - r) + ' ' + r2(h) +
      'H' + r2(r) + 'A' + r2(r) + ' ' + r2(r) + ' 0 0 1 0 ' + r2(h - r) +
      'V' + r2(r) + 'A' + r2(r) + ' ' + r2(r) + ' 0 0 1 ' + r2(r) + ' 0Z';
  }

  function starPath(w, h, points, inner) {
    points = Math.max(3, Math.round(num(points, 5)));
    inner = inner == null ? 0.4 : num(inner, 0.4);
    var cx = w / 2, cy = h / 2, ro = Math.min(w, h) / 2, ri = ro * inner;
    var d = '', n = points * 2, i, a, rad, x, y;
    for (i = 0; i < n; i++) {
      rad = i % 2 ? ri : ro;
      a = -Math.PI / 2 + i * Math.PI / points;
      x = cx + Math.cos(a) * rad;
      y = cy + Math.sin(a) * rad;
      d += (i ? 'L' : 'M') + r2(x) + ' ' + r2(y);
    }
    return d + 'Z';
  }

  var VECTOR_PATHS = new Map();   /* scaled Path2D of vector shapes, by path text */
  var FALLBACK_SHAPES = [
    { id: 'rect', name: 'Rectangle', path: function (w, h) { return 'M0 0H' + r2(w) + 'V' + r2(h) + 'H0Z'; } },
    { id: 'rounded-rect', name: 'Rounded rectangle', editable: { radius: true }, path: function (w, h, p) {
      return roundedPath(w, h, p && p.radius != null ? p.radius : Math.min(w, h) * 0.16);
    } },
    { id: 'ellipse', name: 'Ellipse', path: function (w, h) {
      var rx = w / 2, ry = h / 2;
      return 'M' + r2(w) + ' ' + r2(ry) + 'A' + r2(rx) + ' ' + r2(ry) + ' 0 1 1 0 ' + r2(ry) +
        'A' + r2(rx) + ' ' + r2(ry) + ' 0 1 1 ' + r2(w) + ' ' + r2(ry) + 'Z';
    } },
    { id: 'triangle', name: 'Triangle', path: function (w, h) {
      return 'M' + r2(w / 2) + ' 0L' + r2(w) + ' ' + r2(h) + 'L0 ' + r2(h) + 'Z';
    } },
    { id: 'star', name: 'Star', editable: { points: true, innerRatio: true }, path: function (w, h, p) {
      return starPath(w, h, p && p.points, p && p.innerRatio);
    } },
    { id: 'line', name: 'Line', strokeOnly: true, path: function (w, h) {
      return 'M0 ' + r2(h / 2) + 'L' + r2(w) + ' ' + r2(h / 2);
    } },
    /* A vector shape (docs/VECTOR.md). Two ways to write its outline, both drawn by this one entry; holes follow the
       even-odd rule. The pen tool, Combine shapes and Trace to vector (le-vector.js): params.d, an SVG path in a params.vw x
       params.vh box, drawn scaled to the layer. Expert's pen, combined shapes and outlined text (expert/tools/vector.js):
       params.nodes, params.open and params.polys, see vectorD. With neither, the plain box. */
    { id: 'vector', name: 'Vector shape', fillRule: 'evenodd', path: function (w, h, p) {
      var d = p && typeof p.d === 'string' && p.d.length <= 600000 && !/[^MmLlCcSsQqTtAaZzHhVv0-9eE+.,\s-]/.test(p.d) ? p.d : '';
      if (!d) return vectorD(w, h, p || {}) || 'M0 0H' + r2(w) + 'V' + r2(h) + 'H0Z';
      var vw = num(p.vw, 0) > 0 ? +p.vw : w, vh = num(p.vh, 0) > 0 ? +p.vh : h;
      if (Math.abs(vw - w) < 0.005 && Math.abs(vh - h) < 0.005) return d;
      var key = r2(w) + '|' + r2(h) + '|' + vw + '|' + vh, hit = VECTOR_PATHS.get(d);
      if (hit && hit.key === key) return hit.path;
      var out = new Path2D();
      out.addPath(new Path2D(d), new DOMMatrix([w / vw, 0, 0, h / vh, 0, 0]));
      if (VECTOR_PATHS.size > 300) VECTOR_PATHS.clear();
      VECTOR_PATHS.set(d, { key: key, path: out });
      return out;
    } },
    { id: 'arrow', name: 'Arrow', path: function (w, h) {
      var head = Math.min(w * 0.38, h * 0.95);
      var shaft = Math.max(1, h * 0.28);
      var y1 = h / 2 - shaft / 2, y2 = h / 2 + shaft / 2, xh = Math.max(0, w - head);
      return 'M0 ' + r2(y1) + 'H' + r2(xh) + 'V0L' + r2(w) + ' ' + r2(h / 2) + 'L' + r2(xh) + ' ' + r2(h) + 'V' + r2(y2) + 'H0Z';
    } }
  ];
  /* Expert's vector outlines as path text, '' when there is none. Coordinates are fractions of the layer box, so the shape
     follows a resize. params.nodes: bezier anchors [{ x, y, ix, iy, ox, oy }] (handles relative to the anchor), params.open:
     an open path; params.polys: [[x, y, x, y, ...], ...] filled even-odd (holes). */
  function vectorD(w, h, p) {
    var d = '', i, k;
    if (Array.isArray(p.nodes) && p.nodes.length) {
      var n = p.nodes, X = function (v) { return r2(v * w); }, Y = function (v) { return r2(v * h); };
      d = 'M' + X(n[0].x) + ' ' + Y(n[0].y);
      var seg = function (a, b) { d += 'C' + X(a.x + (a.ox || 0)) + ' ' + Y(a.y + (a.oy || 0)) + ' ' + X(b.x + (b.ix || 0)) + ' ' + Y(b.y + (b.iy || 0)) + ' ' + X(b.x) + ' ' + Y(b.y); };
      for (i = 1; i < n.length; i++) seg(n[i - 1], n[i]);
      if (!p.open && n.length > 2) { seg(n[n.length - 1], n[0]); d += 'Z'; }
    }
    if (Array.isArray(p.polys)) {
      for (i = 0; i < p.polys.length; i++) {
        var q = p.polys[i]; if (!q || q.length < 6) continue;
        d += 'M' + r2(q[0] * w) + ' ' + r2(q[1] * h);
        for (k = 2; k < q.length; k += 2) d += 'L' + r2(q[k] * w) + ' ' + r2(q[k + 1] * h);
        d += 'Z';
      }
    }
    return d;
  }

  function shapeCatalog() {
    var extra = [];
    try {
      if (LE.assets && typeof LE.assets.shapes === 'function') {
        var list = LE.assets.shapes();
        if (list && list.length) extra = list;
      }
    } catch (e) { extra = []; }
    if (!extra.length) return FALLBACK_SHAPES;
    var seen = {};
    extra.forEach(function (s) { if (s && s.id) seen[s.id] = 1; });
    var out = extra.slice();
    FALLBACK_SHAPES.forEach(function (s) { if (!seen[s.id]) out.push(s); });
    return out;
  }

  function findShape(id) {
    id = SHAPE_ALIAS[id] || id || 'rect';
    var list = shapeCatalog();
    for (var i = 0; i < list.length; i++) if (list[i] && list[i].id === id) return list[i];
    for (var j = 0; j < FALLBACK_SHAPES.length; j++) if (FALLBACK_SHAPES[j].id === id) return FALLBACK_SHAPES[j];
    return FALLBACK_SHAPES[0];
  }

  var SVG_DROP = { script: 1, foreignobject: 1, iframe: 1, object: 1, embed: 1, audio: 1, video: 1, link: 1, meta: 1, base: 1, set: 1, animate: 1, animatetransform: 1, animatemotion: 1, handler: 1 };

  function safePaint(value) {
    if (!value || typeof value !== 'string') return '';
    var c = value.trim();
    if (/^#(?:[0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(c)) return c;
    if (/^(?:rgb|hsl)a?\(\s*[\d.%\s,\/]+\)$/i.test(c)) return c;
    if (/^[a-z]{3,24}$/i.test(c)) return c;
    return '';
  }

  function cleanSvgStyle(css) {
    return String(css || '')
      .replace(/<\/\s*/gi, '')
      .replace(/@import\b[^;]*;?/gi, '')
      .replace(/expression\s*\([^)]*\)/gi, '')
      .replace(/javascript\s*:/gi, '')
      .replace(/url\(\s*(['"]?)([\s\S]*?)\1\s*\)/gi, function (_, q, u) {
        u = String(u || '').trim();
        if (/^data:image\/(?:png|jpe?g|gif|webp);base64,/i.test(u)) return 'url(' + (q || '"') + u + (q || '"') + ')';
        if (u.charAt(0) === '#') return 'url(#' + u.slice(1).replace(/[^A-Za-z0-9_.:-]/g, '') + ')';
        return 'none';
      });
  }

  function sanitizeSvg(svg) {
    svg = String(svg || '');
    if (!/<svg[\s>]/i.test(svg)) return '';
    var doc;
    try { doc = new DOMParser().parseFromString(svg, 'image/svg+xml'); }
    catch (e) { return ''; }
    var root = doc.documentElement;
    if (!root || /parsererror/i.test(root.nodeName || root.localName || '')) return '';
    var all = [].slice.call(doc.getElementsByTagName('*'));
    for (var i = all.length - 1; i >= 0; i--) {
      var n = all[i];
      var name = String(n.localName || '').toLowerCase();
      if (name === 'style') {
        n.textContent = cleanSvgStyle(n.textContent || '');
        continue;
      }
      if (SVG_DROP[name]) {
        if (n.parentNode) n.parentNode.removeChild(n);
        continue;
      }
      var attrs = [].slice.call(n.attributes || []);
      for (var a = 0; a < attrs.length; a++) {
        var nm = String(attrs[a].name || '').toLowerCase();
        var val = attrs[a].value || '';
        if (nm.indexOf('on') === 0) { n.removeAttribute(attrs[a].name); continue; }
        if (nm === 'style') {
          var css = cleanSvgStyle(val);
          if (css) n.setAttribute('style', css);
          else n.removeAttribute(attrs[a].name);
          continue;
        }
        if (nm === 'href' || nm.slice(-4) === 'href') {
          var u = val.replace(/^\s+|\s+$/g, '');
          if (u.charAt(0) === '#') continue;
          if (/^data:image\/(?:png|jpe?g|gif|webp);base64,/i.test(u)) continue;
          n.removeAttribute(attrs[a].name);
          continue;
        }
        if (/javascript\s*:/i.test(val)) n.removeAttribute(attrs[a].name);
      }
    }
    try { return new XMLSerializer().serializeToString(doc); }
    catch (e2) { return ''; }
  }

  function tintSvg(svg, color) {
    color = safePaint(color);
    if (!color) return svg;
    if (/currentColor/i.test(svg)) return svg.replace(/currentColor/gi, color);
    return svg.replace(/\sfill=(['"])(?!none\b|url\()[^'"]*\1/gi, ' fill="' + color + '"');
  }

  function prepSvg(markup, rw, rh) {
    markup = sanitizeSvg(markup);
    if (!markup) return '';
    if (!/\sxmlns=/.test(markup)) markup = markup.replace(/<svg\b/i, '<svg xmlns="http://www.w3.org/2000/svg"');
    markup = markup.replace(/<svg\b([^>]*)>/i, function (_, attrs) {
      attrs = attrs.replace(/\swidth\s*=\s*(['"])[^'"]*\1/i, '').replace(/\sheight\s*=\s*(['"])[^'"]*\1/i, '');
      return '<svg' + attrs + ' width="' + rw + '" height="' + rh + '">';
    });
    return markup;
  }

  function fontFamily(name) {
    if (LE.fonts && typeof LE.fonts.css === 'function') {
      try { return LE.fonts.css(name) || 'sans-serif'; } catch (e) { /* fall through */ }
    }
    name = name || 'sans-serif';
    if (name.indexOf(',') >= 0 || name.charAt(0) === '"') return name;
    return '"' + String(name).replace(/"/g, '') + '", sans-serif';
  }

  function assignInto(target, patch) {
    Object.keys(patch || {}).forEach(function (k) {
      if (k === '__proto__' || k === 'constructor' || k === 'prototype') return;
      var v = patch[k];
      if (typeof v === 'function') return;
      if (v && typeof v === 'object' && !Array.isArray(v)) {
        if (!target[k] || typeof target[k] !== 'object' || Array.isArray(target[k])) target[k] = {};
        assignInto(target[k], v);
      } else if (Array.isArray(v)) {
        target[k] = clone(v);
      } else {
        target[k] = v;
      }
    });
  }

  function shadowOf(src) {
    if (!src) return null;
    return {
      color: src.color || 'rgba(23,19,31,.35)',
      blur: num(src.blur, 16),
      x: num(src.x, 0),
      y: num(src.y, 8)
    };
  }

  function slotOf(s) {
    if (!s || typeof s !== 'object' || Array.isArray(s)) return null;
    var id = typeof s.id === 'string' ? s.id.replace(/[^\w.-]/g, '').slice(0, 40) : '';
    var label = typeof s.label === 'string' ? s.label.replace(/[<>]/g, '').slice(0, 80) : '';
    var photo = typeof s.photo === 'string' ? s.photo.replace(/[^\w.-]/g, '').slice(0, 80) : '';
    if (!id && !label && !photo) return null;
    return { id: id, label: label, photo: photo };
  }

  /* Subject cut-out (layer.cutout): an alpha-mask asset applied to the photo before crop and adjust. Non-destructive. */
  function cutoutOf(c) {
    if (!c || typeof c !== 'object' || Array.isArray(c) || typeof c.asset !== 'string') return null;
    var asset = c.asset.replace(/[^\w:.-]/g, '').slice(0, 80);
    if (!asset) return null;
    var o = c.outline && typeof c.outline === 'object' ? c.outline : null;
    var out = {
      asset: asset, enabled: c.enabled !== false,
      model: typeof c.model === 'string' ? c.model.replace(/[^\w.-]/g, '').slice(0, 40) : '',
      feather: clamp(num(c.feather, 0), 0, 50), refine: c.refine === 'none' ? 'none' : 'guided', version: 1,
      outline: o && num(o.width, 0) > 0 ? { color: safePaint(o.color) || '#ffffff', width: clamp(num(o.width, 0), 0, 200) } : null
    };
    /* Several subjects (le-cutout-kit.js): the model's full mask and which subjects are kept. */
    var base = typeof c.base === 'string' ? c.base.replace(/[^\w:.-]/g, '').slice(0, 80) : '';
    if (base && Array.isArray(c.subjects)) {
      var bx = function (b) { return b && typeof b === 'object' ? { x: clamp(num(b.x, 0), 0, 1), y: clamp(num(b.y, 0), 0, 1), w: clamp(num(b.w, 0), 0, 1), h: clamp(num(b.h, 0), 0, 1) } : null; };
      out.base = base; out.rest = c.rest !== false;
      out.subjects = c.subjects.slice(0, 40).filter(function (q) { return q && typeof q.id === 'string' && /^s\d{1,3}$/.test(q.id) && bx(q.box); }).map(function (q) {
        return { id: q.id, label: typeof q.label === 'string' ? q.label.slice(0, 40) : 'subject', box: bx(q.box), area: clamp(num(q.area, 0), 0, 1), score: clamp(num(q.score, 0), 0, 1), from: q.from === 'detector' || q.from === 'face' ? q.from : 'mask', keep: q.keep !== false };
      });
    }
    return out;
  }

  /* Collage meta (doc.collage): plain data the collage builder re-opens from. */
  function collageOf(c) {
    if (!c || typeof c !== 'object' || Array.isArray(c)) return null;
    var out = { v: 1 };
    function word(v, n) { return typeof v === 'string' ? v.replace(/[^\w.:-]/g, '').slice(0, n) : ''; }
    if (word(c.layout, 40)) out.layout = word(c.layout, 40);
    if (word(c.template, 60)) out.template = word(c.template, 60);
    if (word(c.aspect, 12)) out.aspect = word(c.aspect, 12);
    ['spacing', 'margin', 'radius'].forEach(function (k) {
      var v = Number(c[k]);
      if (c[k] != null && isFinite(v)) out[k] = Math.round(clamp(v, 0, 4000) * 100) / 100;
    });
    if (c.border && typeof c.border === 'object') {
      var bw = Number(c.border.width);
      var bc = typeof c.border.color === 'string' ? c.border.color.replace(/[^#\w(),.%\s-]/g, '').slice(0, 40) : '';
      out.border = { width: isFinite(bw) ? Math.round(clamp(bw, 0, 400) * 100) / 100 : 0, color: bc || '#FFFFFF' };
    }
    if (Array.isArray(c.cells)) {
      /* [x, y, w, h] in 0..1, plus an optional rotation in degrees for free-placed styles (prints, fans). */
      out.cells = c.cells.slice(0, 60).filter(function (r) {
        return Array.isArray(r) && (r.length === 4 || r.length === 5) && r.every(function (v) { return typeof v === 'number' && isFinite(v); });
      }).map(function (r) { return r.map(function (v, i) { return i === 4 ? Math.round(clamp(v, -360, 360) * 100) / 100 : Math.round(clamp(v, 0, 1) * 1e4) / 1e4; }); });
    }
    if (Array.isArray(c.order)) out.order = c.order.slice(0, 60).map(function (id) { return word(String(id == null ? '' : id), 40); });
    /* Collage styles (LE.collage.place): the look id, shadow strength 0..1, and the ids of the style's own decor layers. */
    if (word(c.style, 40)) out.style = word(c.style, 40);
    if (c.shadow != null && isFinite(Number(c.shadow))) out.shadow = Math.round(clamp(Number(c.shadow), 0, 1) * 100) / 100;
    if (Array.isArray(c.decor)) out.decor = c.decor.slice(0, 200).map(function (id) { return word(String(id == null ? '' : id), 40); }).filter(Boolean);
    return out;
  }
  /* Carousel meta (doc.carousel): the page is N slides of slideWidth side by side. */
  function carouselOf(c) {
    if (!c || typeof c !== 'object' || Array.isArray(c)) return null;
    var n = Math.round(Number(c.slides)), w = Number(c.slideWidth);
    if (!(n >= 1) || !(w >= 1) || !isFinite(w)) return null;
    return { v: 1, slides: Math.min(n, 20), slideWidth: Math.round(clamp(w, 1, 20000) * 100) / 100 };
  }

  /* Quick-maker meta (doc.maker): the form values a page was made from, so it can be reopened and remade. */
  function makerOf(m) {
    if (!m || typeof m !== 'object' || Array.isArray(m)) return null;
    function word(v, n) { return typeof v === 'string' ? v.replace(/[^\w.:-]/g, '').slice(0, n) : ''; }
    function val(v, d) {
      if (typeof v === 'string') return v.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').slice(0, 2000);
      if (typeof v === 'number') return isFinite(v) ? v : null;
      if (typeof v === 'boolean') return v;
      if (Array.isArray(v) && d < 2) return v.slice(0, 40).map(function (x) { return val(x, d + 1); }).filter(function (x) { return x != null; });
      return null;
    }
    var out = { v: 1, id: word(m.id, 40), style: word(m.style, 40), size: word(m.size, 24), values: {} };
    if (!out.id) return null;
    var src = m.values && typeof m.values === 'object' && !Array.isArray(m.values) ? m.values : {};
    Object.keys(src).slice(0, 40).forEach(function (k) {
      if (!/^[a-zA-Z]\w{0,31}$/.test(k) || k === 'constructor' || k === 'prototype') return;
      var v = val(src[k], 0);
      if (v != null) out.values[k] = v;
    });
    if (word(m.sig, 16)) out.sig = word(m.sig, 16);
    /* "Your brand" (docs/MAKERS.md): four colours and two type families, so Edit details remakes it the same way. */
    var b = m.brand;
    if (b && typeof b === 'object' && !Array.isArray(b) && Array.isArray(b.c) && b.c.length === 4 && b.c.every(function (x) { return typeof x === 'string' && /^#[0-9a-fA-F]{6}$/.test(x); })) {
      var fam = function (x) { return typeof x === 'string' && /^[\w .'-]{1,60}$/.test(x) ? x : ''; };
      var wt = function (x) { x = Math.round(Number(x) / 100) * 100; return x >= 100 && x <= 900 ? x : 400; };
      out.brand = { c: b.c.map(function (x) { return x.toUpperCase(); }) };
      if (fam(b.h)) { out.brand.h = fam(b.h); out.brand.hw = wt(b.hw); }
      if (fam(b.b)) { out.brand.b = fam(b.b); out.brand.bw = wt(b.bw); }
    }
    return out;
  }
  /* Expert fields (docs/FX-AUTHORING.md): fx, layerMask, transform.quad, retouch, maps, raw. Shape only (types, sizes, forbidden
     keys); LE.fx checks every entry against its effect's schema before it runs. */
  function fxVal(v, d, inList, cap) {
    if (typeof v === 'number') return isFinite(v) ? v : null;
    if (typeof v === 'boolean') return v;
    if (typeof v === 'string') return v.replace(/[^\w #:.,()%\/+=-]/g, '').slice(0, cap || 120);
    if (!v || typeof v !== 'object' || d > 4) return null;
    /* A parameter may be a long flat list of numbers (type `data`: strokes, spots, mesh points): up to 4096, numbers only. */
    if (Array.isArray(v) && d === 2 && !inList && !cap && v.length > 512 && typeof v[0] === 'number') return v.slice(0, 4096).map(function (x) { return typeof x === 'number' && isFinite(x) ? x : 0; });
    if (Array.isArray(v)) return v.slice(0, inList && !cap ? 4 : 512).map(function (x) { return fxVal(x, d + 1, true, cap); });
    var o = {};
    Object.keys(v).slice(0, 48).forEach(function (k) { if (/^[a-zA-Z][\w-]{0,31}$/.test(k) && k !== 'constructor' && k !== 'prototype') o[k] = fxVal(v[k], d + 1, inList, cap); });
    return o;
  }
  function fxObj(v, d, cap) { v = fxVal(v, d, false, cap); return v && !Array.isArray(v) && Object.keys(v).length ? v : null; }
  function layerMaskOf(m) {
    var parts = m && Array.isArray(m.parts) ? m.parts.slice(0, 8).map(function (q) { q = fxObj(q, 2); return q && typeof q.kind === 'string' ? q : null; }).filter(Boolean) : [];
    return parts.length || (m && m.invert === true && Array.isArray(m.parts)) ? { on: m.on !== false, invert: m.invert === true, parts: parts } : null;
  }
  function expertOf(src, layer) {
    var fx = (Array.isArray(src.fx) ? src.fx : []).slice(0, 32).map(function (e) {
      return e && typeof e.type === 'string' && /^[a-z][a-z0-9.-]{1,39}$/.test(e.type) ? {
        id: typeof e.id === 'string' && /^[\w.-]{1,40}$/.test(e.id) ? e.id : uid(), type: e.type, on: e.on !== false, amount: clamp(num(e.amount, 1), 0, 1),
        blend: typeof e.blend === 'string' && /^[a-z-]{1,20}$/.test(e.blend) ? e.blend : 'normal', mask: layerMaskOf(e.mask), p: fxObj(e.p, 1) || {}
      } : null;
    }).filter(Boolean);
    /* Long lists count against one allowance per layer (16384 numbers); a list that does not fit is left out whole. */
    var room = 16384;
    fx.forEach(function (e) { Object.keys(e.p).forEach(function (k) { var a = e.p[k]; if (Array.isArray(a) && a.length > 512) { if (a.length > room) e.p[k] = []; else room -= a.length; } }); });
    var mask = layerMaskOf(src.layerMask || (typeof src.mask === 'object' ? src.mask : null));
    var q = src.transform && src.transform.quad, rt = src.retouch, maps = fxObj(src.maps, 0, 12000), raw = fxObj(src.raw, 2);   /* maps hold packed face landmarks (about 4 KB of base64 per face) */
    ['fx', 'layerMask', 'transform', 'retouch', 'maps', 'raw'].forEach(function (k) { delete layer[k]; });
    /* clip on an ordinary layer: true draws it only inside the layer below, 'knockout' cuts its shape out of that layer. */
    if (layer.type !== 'adjust' && layer.type !== 'group') { if (src.clip === true || src.clip === 'knockout') layer.clip = src.clip; else delete layer.clip; }
    if (fx.length) layer.fx = fx;
    if (mask) layer.layerMask = mask;
    if (Array.isArray(q) && q.length === 4 && q.every(function (c) { return Array.isArray(c) && typeof c[0] === 'number' && typeof c[1] === 'number' && isFinite(c[0] + c[1]); })) {
      layer.transform = { quad: q.map(function (c) { return [clamp(c[0], -1e5, 1e5), clamp(c[1], -1e5, 1e5)]; }) };
    }
    if (rt && typeof rt.asset === 'string' && /^[\w:.-]{1,80}$/.test(rt.asset)) layer.retouch = { asset: rt.asset, version: Math.max(0, Math.round(num(rt.version, 1))) };
    if (maps) layer.maps = maps;
    if (raw) layer.raw = raw;
    /* A generated graphic's settings (le-generators.js, "Waves & shapes"): plain data, so it reopens editable. */
    var gen = layer.type === 'svg' && src.gen && (src.gen.kind === 'gen' || src.gen.kind === 'blob') ? fxObj(src.gen, 1) : null;   /* 'blob': le-blobs.js */
    delete layer.gen;
    if (gen) layer.gen = gen;
    return layer;
  }
  /* Asset ids a layer's expert data and cut-out point at (masks, LUTs, retouch, maps), so projects keep them. */
  function expertAssets(l) { return JSON.stringify([l.fx, l.layerMask, l.retouch, l.maps, l.cutout, l.raw && l.raw.source]).match(/[a-f0-9]{64}/g) || []; }

  /* Links on layers (docs/FORMAT-DESIGN.md "Links", le-studio-links.js): layer.link = { url }. url is a web address
     (https:// or http:// with a host and no user name), mailto:, tel:, a page of this design (#page-<page id>) or one whole
     template field ({{key}}, filled in before a download). javascript:, data: and every other scheme, spaces, quotes, angle
     brackets, control and direction characters give null, so the link is dropped. le-project.js keeps its own copy (linkSpec). */
  var LINK_BAD = /[\s<>"'`\\\u0000-\u001f\u007f-\u009f\u00ad\u200b-\u200f\u2028\u2029\u202a-\u202e\u2060-\u2064\u2066-\u2069\ufeff]/;
  function linkUrlOf(u) {
    if (typeof u !== 'string') return '';
    u = u.trim();
    var f = /^\{\{ ?([\w.-]{1,40}) ?\}\}$/.exec(u);
    if (f) return '{{' + f[1] + '}}';
    if (!u || u.length > 2000 || LINK_BAD.test(u)) return '';
    if (/^#page-[\w:.-]{1,48}$/.test(u)) return u;
    if (/^https?:\/\/[^\/?#@]+(?:[\/?#]|$)/i.test(u)) return u;
    if (/^mailto:[^?]/i.test(u)) return u;
    if (/^tel:[+\d(][\d().*#;=+a-z-]{1,63}$/i.test(u)) return u;
    return '';
  }
  function linkOf(v) {
    var u = linkUrlOf(typeof v === 'string' ? v : v && typeof v === 'object' && !Array.isArray(v) ? v.url : null);
    return u ? { url: u } : null;
  }

  /* Print meta (doc.print): the physical page this page is meant for, in mm, and the pixels per inch it was laid out at.
     PDF export uses it for the page size. */
  /* Entrance animation (docs/FORMAT-DESIGN.md "Animation", le-studio-animate.js plays and exports it): plain data on a layer,
     layer.anim = { in, delay 0-10 s, dur 0.2-4 s, ease }, and on a page, page.anim = { length 2-30 s, style }. Unknown words
     drop the whole entry; numbers are clamped. */
  var ANIM_IN = ['fade', 'rise', 'drop', 'slide-left', 'slide-right', 'pop', 'zoom', 'wipe', 'typewriter', 'blur', 'pan'];
  var ANIM_EASE = ['out', 'inout', 'spring'];
  var ANIM_STYLES = ['rise', 'fade', 'pop', 'typewriter', 'slide', 'zoom', 'custom'];
  function animOf(a) {
    if (!a || typeof a !== 'object' || Array.isArray(a) || ANIM_IN.indexOf(a.in) < 0) return null;
    var r2 = function (v) { return Math.round(v * 100) / 100; };
    return { in: a.in, delay: r2(clamp(num(a.delay, 0), 0, 10)), dur: r2(clamp(num(a.dur, 0.6), 0.2, 4)), ease: ANIM_EASE.indexOf(a.ease) >= 0 ? a.ease : 'out' };
  }
  function pageAnimOf(a) {
    if (!a || typeof a !== 'object' || Array.isArray(a)) return null;
    var o = { length: Math.round(clamp(num(a.length, 5), 2, 30) * 10) / 10 };
    if (ANIM_STYLES.indexOf(a.style) >= 0) o.style = a.style;
    return o;
  }
  function printOf(p) {
    if (!p || typeof p !== 'object' || Array.isArray(p)) return null;
    var w = Number(p.w), h = Number(p.h), dpi = Number(p.dpi);
    if (!(w > 0) || !(h > 0) || !isFinite(w) || !isFinite(h)) return null;
    var paper = typeof p.paper === 'string' ? p.paper.replace(/[^\w.:-]/g, '').slice(0, 24) : '';
    return { v: 1, paper: paper, w: Math.round(clamp(w, 10, 2000) * 100) / 100, h: Math.round(clamp(h, 10, 2000) * 100) / 100, dpi: Math.round(clamp(isFinite(dpi) && dpi > 0 ? dpi : 300, 72, 1200)) };
  }
  /* A chart on a group layer (docs/CHARTS.md): plain data, at most 5,000 cells; its drawn parts are the group's ordinary layers. */
  function chartPlain(v, d) {
    var t = typeof v;
    if (t === 'number') return isFinite(v) ? v : null;
    if (t === 'boolean') return v;
    if (t === 'string') return varText(v, 300);
    if (!v || t !== 'object' || d > 3) return null;
    if (Array.isArray(v)) return v.slice(0, 60).map(function (x) { return chartPlain(x, d + 1); });
    var o = {};
    Object.keys(v).slice(0, 40).forEach(function (k) { if (/^[a-zA-Z][\w-]{0,31}$/.test(k) && k !== 'constructor' && k !== 'prototype') o[k] = chartPlain(v[k], d + 1); });
    return o;
  }
  function chartOf(c) {
    if (!c || typeof c.type !== 'string' || !/^[a-z][a-z0-9-]{1,23}$/.test(c.type)) return null;
    var d = c.data || {}, n = 0, list = function (a) { return Array.isArray(a) ? a : []; }, obj = function (o) { return o && !Array.isArray(o) && chartPlain(o, 0) || {}; };
    var cols = list(d.columns).slice(0, 60).map(function (v) { return varText(v == null ? '' : v, 80); });
    var rows = list(d.rows).filter(function (r) { return Array.isArray(r) && (n += Math.max(1, Math.min(r.length, cols.length || 60))) <= 5000; }).map(function (r) {
      return r.slice(0, cols.length || 60).map(function (v) { return typeof v === 'number' ? (isFinite(v) ? v : '') : varText(v == null ? '' : v, 200); });
    });
    return { v: 1, type: c.type, data: { columns: cols, rows: rows }, map: obj(c.map), theme: typeof c.theme === 'string' && /^[a-z][a-z0-9-]{0,23}$/.test(c.theme) ? c.theme : 'clean', options: obj(c.options) };
  }
  /* Template fields (docs/VARIABLES.md). layer.bind { content, color, show, fit } and text overflow / minSize on layers;
     doc.values (the page's filled-in values) on pages; the document's variable list (meta.studio.variables). Plain data. */
  var VAR_KEY = /^[A-Za-z_][\w.-]{0,39}$/;
  var VAR_TYPES = { text: 1, number: 1, date: 1, image: 1, colour: 1, url: 1, boolean: 1 };
  function varText(v, n) { return String(v).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').slice(0, n); }
  function bindOf(src, layer) {
    delete layer.bind; delete layer.overflow; delete layer.minSize;
    var b = src && src.bind;
    if (typeof b === 'string') b = { content: b };
    if (b && typeof b === 'object' && !Array.isArray(b)) {
      var o = {};
      ['content', 'color'].forEach(function (k) { if (typeof b[k] === 'string' && VAR_KEY.test(b[k])) o[k] = b[k]; });
      if (typeof b.show === 'string' && VAR_KEY.test(b.show.replace(/^!/, ''))) o.show = b.show;
      if (b.fit === 'contain' || b.fit === 'cover') o.fit = b.fit;
      if (o.content || o.color || o.show) layer.bind = o;
    }
    if (layer.type === 'text' && src) {
      if (src.overflow === 'shrink' || src.overflow === 'wrap' || src.overflow === 'ellipsis') layer.overflow = src.overflow;
      var ms = Number(src.minSize);
      if (src.minSize != null && isFinite(ms) && ms > 0) layer.minSize = Math.round(clamp(ms, 1, 5000) * 100) / 100;
    }
    return layer;
  }
  function valuesOf(v) {
    if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
    var out = {}, n = 0;
    Object.keys(v).slice(0, 80).forEach(function (k) {
      if (n >= 60 || !(VAR_KEY.test(k) || k === '#' || k === '#total') || k === 'constructor' || k === 'prototype' || k === '__proto__') return;
      var x = v[k];
      if (typeof x === 'string') x = varText(x, 2000);
      else if (typeof x === 'number') { if (!isFinite(x)) return; }
      else if (typeof x !== 'boolean') return;
      out[k] = x; n++;
    });
    return n ? out : null;
  }
  function variablesOf(list) {
    if (!Array.isArray(list)) return null;
    var seen = {};
    return list.slice(0, 50).map(function (v) {
      if (!v || typeof v !== 'object') return null;
      var key = typeof v.key === 'string' ? v.key : v.name;
      if (typeof key !== 'string' || !VAR_KEY.test(key) || seen[key] || key === 'constructor' || key === 'prototype') return null;
      seen[key] = 1;
      var t = v.type === 'color' ? 'colour' : v.type;
      var o = { key: key, label: varText(v.label == null ? key : v.label, 80).replace(/[<>]/g, ''), type: VAR_TYPES[t] ? t : 'text' };
      ['default', 'sample'].forEach(function (k) {
        if (typeof v[k] === 'string') o[k] = varText(v[k], 2000);
        else if ((typeof v[k] === 'number' && isFinite(v[k])) || typeof v[k] === 'boolean') o[k] = v[k];
      });
      if (v.required === true) o.required = true;
      return o;
    }).filter(Boolean);
  }
  /* Loads le-variables.js the first time a page with values is drawn or rendered (like LE.fxBoot). */
  var VAR_SRC = (function () { try { return document.currentScript.src.replace(/le-objects\.js.*$/, '') + 'le-variables.js'; } catch (e) { return '../assets/js/le-variables.js'; } })();
  var varJob = null, varScenes = [];
  function varTouch(l) { return !!l && (!!l.bind || (l.type === 'text' && String(l.text || '').indexOf('{{') >= 0)); }
  LE.varBoot = LE.varBoot || {
    src: VAR_SRC, touches: varTouch,
    needs: function (d) { return !!(d && d.values && (d.layers || []).some(varTouch)); },
    ready: function (scene) {
      if (scene && varScenes.indexOf(scene) < 0) varScenes.push(scene);
      if (!varJob) {
        varJob = LE.lazy(VAR_SRC).then(function () { varScenes.splice(0).forEach(function (s) { if (!s._dead && s._mark) s._mark(); }); return LE.variables; });
        varJob.catch(function () { varJob = null; });
      } else if (LE.variables) varScenes = [];
      return varJob;
    }
  };
  /* Icon and emoji patterns (docs/FORMAT-DESIGN.md "Motif patterns"): plain data, drawn by le-motif.js, which loads
     the first time a page background or a shape fill uses one (like LE.varBoot). Motifs are self-contained SVG text. */
  var MOTIF_LAYOUTS = { grid: 1, brick: 1, halfdrop: 1, diagonal: 1, diamond: 1, scatter: 1, poisson: 1, slant: 1, concentric: 1, radial: 1, wave: 1, honeycomb: 1, spiral: 1 };
  var MAKER_MODES = { set: 1, own: 1, surprise: 1 }, MAKER_COLOURS = { one: 1, palette: 1, random: 1, duotone: 1, original: 1, brand: 1 };
  /* The pattern maker's own settings (what the pattern was made from), kept so the maker reopens as it was left. */
  /* The pattern maker's settings on a motif fill. Its own name: a second makerOf here would replace the quick makers' one. */
  function patternMakerOf(m) {
    if (!m || typeof m !== 'object') return null;
    var items = (Array.isArray(m.items) ? m.items : []).filter(function (x) { return typeof x === 'string' && /^[\w-]{1,12}:[\w.\/-]{1,80}$/.test(x); }).slice(0, 24);
    var id = function (v, d) { return typeof v === 'string' && /^[\w-]{1,40}$/.test(v) ? v : d; };
    return {
      v: 1, mode: MAKER_MODES[m.mode] ? m.mode : 'own', set: id(m.set, ''), cat: id(m.cat, ''), style: id(m.style, 'line'), items: items, n: clamp(Math.round(num(m.n, 8)), 1, 24),
      colorMode: MAKER_COLOURS[m.colorMode] ? m.colorMode : 'palette', palette: typeof m.palette === 'string' ? m.palette.replace(/[^\w .&-]/g, '').slice(0, 40) : ''
    };
  }
  var motifSvgMemo = {}, motifSvgN = 0;
  function motifSvg(v) {
    if (typeof v !== 'string' || v.length > 40000 || !/^\s*<svg[\s>]/i.test(v)) return '';
    if (/<script|<foreignobject|<iframe|<!entity|<!doctype|\bon\w+\s*=|javascript:|data:text/i.test(v)) return '';
    if (motifSvgMemo[v] != null) return motifSvgMemo[v];
    var out = LE.project && LE.project.sanitizeSvg ? (LE.project.sanitizeSvg(v) || '') : v;
    if (++motifSvgN > 400) { motifSvgMemo = {}; motifSvgN = 0; }
    return (motifSvgMemo[v] = out);
  }
  function motifOf(s) {
    if (!s || typeof s !== 'object') return null;
    var motifs = [];
    (Array.isArray(s.motifs) ? s.motifs : []).slice(0, 24).forEach(function (m) {
      var svg = m && typeof m === 'object' ? motifSvg(m.svg) : '';
      if (!svg) return;
      var o = { svg: svg, mono: m.mono === true };
      if (typeof m.ref === 'string' && /^[\w-]{1,24}:[\w-]{1,80}(?:\/[\w-]{1,80})?$/.test(m.ref)) o.ref = m.ref;
      motifs.push(o);
    });
    if (!motifs.length) return null;
    var j = s.jitter && typeof s.jitter === 'object' ? s.jitter : {};
    var colors = (Array.isArray(s.colors) ? s.colors : []).slice(0, 8).map(safePaint).filter(Boolean);
    var o = {
      kind: 'motif', id: typeof s.id === 'string' && /^[\w-]{1,60}$/.test(s.id) ? s.id : 'custom',
      layout: MOTIF_LAYOUTS[s.layout] ? s.layout : 'grid', size: clamp(num(s.size, 0.12), 0.02, 0.6), spacing: clamp(num(s.spacing, 0.6), 0, 4),
      rotation: clamp(num(s.rotation, 0), -360, 360), jitter: { rotate: clamp(num(j.rotate, 0), 0, 180), scale: clamp(num(j.scale, 0), 0, 0.9) },
      seed: clamp(Math.round(num(s.seed, 1)), 1, 999999), colors: colors.length ? colors : ['#17131F'], cycle: s.cycle === 'random' ? 'random' : 'sequence',
      bg: safePaint(s.bg) || '#ffffff', opacity: clamp(num(s.opacity, 1), 0, 1), tint: s.tint === true, motifs: motifs
    };
    if (s.flip === true) o.flip = true;
    if (num(s.pad, 0) > 0) o.pad = clamp(num(s.pad, 0), 0, 0.4);
    var bg2 = safePaint(s.bg2);
    if (bg2) { o.bg2 = bg2; o.bgAngle = clamp(num(s.bgAngle, 135), 0, 360); }
    var mk = patternMakerOf(s.maker);
    if (mk) o.maker = mk;
    if (typeof s.name === 'string' && s.name.trim()) o.name = s.name.replace(/[<>\u0000-\u001f]/g, '').trim().slice(0, 60);
    return o;
  }
  /* A shape filled with a pattern: { type: 'pattern', color, pattern }. color is the swatch shown for it elsewhere. */
  function patternFillOf(f) {
    var p = f && motifOf(f.pattern);
    return p ? { type: 'pattern', color: safePaint(f.color) || p.colors[0], pattern: p } : { type: 'solid', color: (f && safePaint(f.color)) || '#7457F0' };
  }
  var MOTIF_SRC = VAR_SRC.replace(/le-variables\.js$/, 'le-motif.js');
  var motifJob = null, motifScenes = [];
  function motifUses(d) {
    var list = [];
    if (d && d.background && d.background.spec && d.background.spec.kind === 'motif') list.push(d.background.spec);
    ((d && d.layers) || []).forEach(function (l) { if (l && l.type === 'shape' && (l.shape === 'glyph' || (l.fill && l.fill.type === 'pattern'))) list.push(l.fill && l.fill.pattern || null); });
    return list;
  }
  LE.motifBoot = LE.motifBoot || {
    src: MOTIF_SRC, uses: motifUses,
    load: function (scene) {
      if (scene && motifScenes.indexOf(scene) < 0) motifScenes.push(scene);
      if (!motifJob) {
        motifJob = LE.lazy(MOTIF_SRC).then(function () { motifScenes.forEach(function (s) { if (!s._dead && s._mark) s._mark(); }); return LE.motif; });
        motifJob.catch(function () { motifJob = null; });
      }
      return motifJob;
    },
    scenes: function () { motifScenes = motifScenes.filter(function (s) { return !s._dead; }); return motifScenes; },
    /* Draws the pattern over 0,0 – w,h; until le-motif.js is here, its background colour only. */
    paint: function (scene, ctx, spec, w, h, opts) {
      if (LE.motif) return LE.motif.paint(ctx, spec, w, h, Object.assign({ scene: scene }, opts || {}));
      LE.motifBoot.load(scene);
      if (spec && spec.bg) { ctx.fillStyle = spec.bg; ctx.fillRect(0, 0, w, h); }
      return false;
    },
    prepare: function (scene) {
      var list = motifUses(scene._doc);
      if (!list.length) return null;
      return LE.motifBoot.load(scene).then(function (M) { return M.prepare(list, scene._doc); }, function () {});
    }
  };

  /* Rich gradients: LE.grad.clean once le-gradients.js is here; until then known keys, safe colours, plain words. */
  var RICH_K = /^(\d|kind|type|colors|stops|angle|spread|soft|grain|scale|seed|points|x|y|color|id|palette|name|warp|vignette|grainSize|noise)$/;   /* warp…noise: Gradient Studio */
  function richOf(s) {
    if (LE.grad) return LE.grad.clean(s);
    var o = s && typeof s == 'object' && Array.isArray(s.colors) && JSON.parse(JSON.stringify(s, function (k, v) {
      return k && !RICH_K.test(k) ? undefined : Array.isArray(v) ? v.slice(0, 9) : typeof v == 'number' ? clamp(v, -1e6, 1e6) || 0 : typeof v == 'string' ? safePaint(v) || v.replace(/[^\w -]/g, '').slice(0, 60) : v;
    }));
    if (!o || (o.colors = o.colors.map(safePaint).filter(Boolean)).length < 2) return null;
    o.kind = 'rich';
    return o;
  }
  function richFillOf(f) {
    var g = f && richOf(f.gradient);
    return g ? { type: 'rich', color: safePaint(f.color) || g.colors[0], gradient: g } : { type: 'solid', color: (f && safePaint(f.color)) || '#7457F0' };
  }
  /* Drawing code loaded on first use; the scene redraws when it arrives. */
  var parts = {};
  function part(f, sc, ok) {
    var j = ok ? Promise.resolve() : parts[f] || (parts[f] = LE.lazy(VAR_SRC.replace(/le-variables\.js$/, f)));
    j.catch(function () { delete parts[f]; });
    if (sc && !ok) j.then(function () { if (!sc._dead && sc.el) sc._mark(); }, function () {});
    return j;
  }
  LE.gradBoot = LE.gradBoot || { load: function (sc) { return part('le-gradients.js', sc, LE.grad).then(function () { return LE.grad; }); } };

  /* 3D objects (docs/3D.md): an image layer with model3d { id, rx, ry, rz, fov, zoom, light, finish, main, accent, shadow }
     is drawn by le-3d.js (three.js, loaded on first use) at the size asked; its src is a still picture of the model,
     used where WebGL is missing. */
  /* Poster type effects on a text layer (le-text-fx.js draws them): stack, warp, skew, rough, repeat, echo. Plain numbers and
     a few words; anything else is dropped. Returns null when nothing is on. */
  var TFX_WARP = { flag: 1, wave: 1, arch: 1, valley: 1, bulge: 1, rise: 1 };
  function tfxOf(t) {
    if (!t || typeof t !== 'object' || Array.isArray(t)) return null;
    var o = {}, r2 = function (v) { return Math.round(v * 1000) / 1000; };
    if (t.stack === true) o.stack = true;
    if (t.ring === true) o.ring = true;
    if (t.contain === true) o.contain = true;
    var w = t.warp;
    if (w && typeof w === 'object' && TFX_WARP[w.kind] === 1 && num(w.amount, 0.5) !== 0) {
      o.warp = { kind: w.kind, amount: r2(clamp(num(w.amount, 0.5), -1, 1)), waves: r2(clamp(num(w.waves, 1.5), 0.5, 6)), phase: Math.round(clamp(num(w.phase, 0), 0, 360)) };
    }
    var sk = clamp(num(t.skew, 0), -40, 40);
    if (sk) o.skew = r2(sk);
    var ro = t.rough;
    if (ro && typeof ro === 'object' && num(ro.amount, 0.5) > 0) o.rough = { amount: r2(clamp(num(ro.amount, 0.5), 0, 1)), size: r2(clamp(num(ro.size, 1), 0.2, 4)), seed: Math.round(clamp(num(ro.seed, 7), 0, 99999)) };
    var rp = t.repeat;
    if (rp && typeof rp === 'object') {
      o.repeat = { sep: typeof rp.sep === 'string' ? rp.sep.replace(/[<>\n\r]/g, '').slice(0, 12) : '  \u25C6  ', rows: Math.round(clamp(num(rp.rows, 1), 1, 12)),
        gap: r2(clamp(num(rp.gap, 0), 0, 2)), offset: r2(clamp(num(rp.offset, 0.5), 0, 1)), shift: r2(clamp(num(rp.shift, 0), 0, 1)) };
    }
    var e = t.echo;
    if (e && typeof e === 'object') {
      var col = typeof e.color === 'string' && /^(#[0-9a-fA-F]{3,8}|rgba?\([\d.,\s%]+\))$/.test(e.color) ? e.color : null;
      o.echo = { count: Math.round(clamp(num(e.count, 3), 1, 10)), dx: r2(clamp(num(e.dx, 0.04), -2, 2)), dy: r2(clamp(num(e.dy, 0.04), -2, 2)), outline: e.outline === true, fade: e.fade !== false };
      if (col) o.echo.color = col;
    }
    return Object.keys(o).length ? o : null;
  }

  var M3_LIGHT = { studio: 1, soft: 1, dramatic: 1, flat: 1 }, M3_FINISH = { glossy: 1, matte: 1, clay: 1, glass: 1 };
  function model3dOf(m) {
    if (!m || typeof m !== 'object' || Array.isArray(m) || typeof m.id !== 'string' || !/^[a-z0-9][a-z0-9-]{0,47}$/.test(m.id)) return null;
    var ang = function (v) { v = num(v, 0) % 360; if (v > 180) v -= 360; if (v < -180) v += 360; return Math.round(v * 100) / 100; };
    var col = function (c) { return typeof c === 'string' && /^#[0-9a-fA-F]{6}$/.test(c) ? c.toUpperCase() : null; };
    var o = { v: 1, id: m.id, rx: ang(m.rx), ry: ang(m.ry), rz: ang(m.rz), fov: Math.round(clamp(num(m.fov, 30), 8, 80) * 10) / 10, zoom: Math.round(clamp(num(m.zoom, 1), 0.5, 2.5) * 100) / 100,
      light: M3_LIGHT[m.light] ? m.light : 'studio', finish: M3_FINISH[m.finish] ? m.finish : 'glossy', shadow: m.shadow !== false };
    if (col(m.main)) o.main = col(m.main);
    if (col(m.accent)) o.accent = col(m.accent);
    return o;
  }
  /* Photo to art (docs/ART.md): an image layer with art { style, strength, detail, line, brush, colour, paper, face, seed,
     orig } shows a picture that le-art.js drew from the photo "orig" (an image id). le-studio-art.js draws it again
     from these values ("Edit again") and puts "orig" back ("Back to the photo"). */
  function artOf(a) {
    if (!a || typeof a !== 'object' || Array.isArray(a)) return null;
    if (typeof a.style !== 'string' || !/^[a-z]{2,24}$/.test(a.style) || typeof a.orig !== 'string' || !/^[a-f0-9]{64}$/.test(a.orig)) return null;
    var o = { v: 1, style: a.style, orig: a.orig };
    ['strength', 'detail', 'line', 'brush'].forEach(function (k) { if (a[k] != null && isFinite(Number(a[k]))) o[k] = Math.round(clamp(Number(a[k]), 0, 100)); });
    if (a.colour === 'full' || a.colour === 'soft' || a.colour === 'bw') o.colour = a.colour;
    if (a.paper === 'white' || a.paper === 'cream' || a.paper === 'toned') o.paper = a.paper;
    o.face = a.face !== false;
    o.seed = Math.round(clamp(Number(a.seed) || 0, 0, 99999));
    return o;
  }
  /* Maps (docs/MAPS.md): an image layer with geomap { lat, lng, zoom, bearing, theme, aspect, vw, show, font, place, pins, join,
     brand, credit } is a picture of an OpenStreetMap view; le-studio-maps.js draws it again from these values ("Edit map"). */
  var GM_PARTS = ['land', 'water', 'roads', 'parks', 'buildings', 'labels', 'pin'];
  var GM_SHOW = ['labels', 'roads', 'buildings', 'water', 'parks', 'pois'], GM_PINS = { classic: 1, heart: 1, star: 1, dot: 1, flag: 1, paw: 1 };
  function geomapOf(m) {
    if (!m || typeof m !== 'object' || Array.isArray(m)) return null;
    var lat = Number(m.lat), lng = Number(m.lng);
    if (!isFinite(lat) || !isFinite(lng)) return null;
    var col = function (c) { return typeof c === 'string' && /^#[0-9a-fA-F]{6}$/.test(c) ? c.toUpperCase() : null; };
    var word = function (s, n) { return typeof s === 'string' && new RegExp('^[a-z0-9][a-z0-9-]{0,' + (n - 1) + '}$').test(s) ? s : ''; };
    var r6 = function (v) { return Math.round(v * 1e6) / 1e6; };
    var o = { v: 1, lat: r6(clamp(lat, -85.05, 85.05)), lng: r6(((lng + 540) % 360) - 180), zoom: Math.round(clamp(num(m.zoom, 12), 0, 22) * 1000) / 1000,
      bearing: Math.round(clamp(num(m.bearing, 0), -360, 360) * 10) / 10, theme: word(m.theme, 32) || 'original', aspect: word(m.aspect, 12) || 'square',
      vw: Math.round(clamp(num(m.vw, 320), 120, 2000)), show: {} };
    var sh = m.show && typeof m.show === 'object' ? m.show : {};
    GM_SHOW.forEach(function (k) { o.show[k] = sh[k] !== false; });
    if (typeof m.font === 'string' && /^[A-Za-z][\w .'-]{0,59}$/.test(m.font)) o.font = m.font;
    if (typeof m.place === 'string' && m.place) o.place = m.place.replace(/[\u0000-\u001F\u007F<>]/g, '').slice(0, 160);
    var pins = Array.isArray(m.pins) ? m.pins.slice(0, 20).map(function (p) {
      if (!p || typeof p !== 'object' || !isFinite(Number(p.lat)) || !isFinite(Number(p.lng))) return null;
      var q = { lat: r6(clamp(Number(p.lat), -85.05, 85.05)), lng: r6(((Number(p.lng) + 540) % 360) - 180), style: GM_PINS[p.style] ? p.style : 'classic' };
      if (col(p.color)) q.color = col(p.color);
      return q;
    }).filter(Boolean) : [];
    if (pins.length) o.pins = pins;
    if (m.join === true && pins.length > 1) o.join = true;
    var br = Array.isArray(m.brand) ? m.brand.map(col).filter(Boolean).slice(0, 6) : [];
    if (br.length) o.brand = br;
    /* Colours by part and road thickness (the map editor's Colours section): only these seven keys, each #RRGGBB. */
    if (m.colors && typeof m.colors === 'object' && !Array.isArray(m.colors)) {
      var cs = {}, cn = 0;
      GM_PARTS.forEach(function (k) { var c = col(m.colors[k]); if (c) { cs[k] = c; cn++; } });
      if (cn) o.colors = cs;
    }
    var th = Number(m.thick);
    if (isFinite(th) && Math.abs(th - 1) > 0.004) o.thick = Math.round(clamp(th, 0.4, 2.5) * 100) / 100;
    o.credit = '© OpenStreetMap contributors';
    return o;
  }
  var m3Job = null;
  LE.threeBoot = LE.threeBoot || {
    src: VAR_SRC.replace(/le-variables\.js$/, 'le-3d.js'),
    load: function () {
      if (!m3Job) { m3Job = LE.lazy(LE.threeBoot.src).then(function () { return LE.three3d; }); m3Job.catch(function () { m3Job = null; }); }
      return m3Job;
    },
    /* For the bitmap cache key: the view, and whether the layer is being turned (a lighter draft while dragging). */
    key: function (l) { return l && l.model3d ? JSON.stringify(l.model3d) + (LE.three3d && LE.three3d.draftKey ? LE.three3d.draftKey(l) : '') : 0; },
    /* The model drawn at targetMax on its long edge, or null (no WebGL, offline): the layer then shows its still picture. */
    render: function (layer, targetMax, preview) { return LE.threeBoot.load().then(function (T) { return T && T.layerBitmap ? T.layerBitmap(layer, targetMax, preview) : null; }).catch(function () { return null; }); }
  };

  /* Keeps a crop's centre and zoom when the photo moves into a frame of another shape. */
  function refitCrop(crop, iw, ih, W, H) {
    crop = crop || { x: 0, y: 0, w: 1, h: 1 };
    function cover(T) {
      var A = iw / ih;
      return A > T ? { w: T / A, h: 1 } : { w: 1, h: A / T };
    }
    if (!iw || !ih || !W || !H) return { x: crop.x, y: crop.y, w: crop.w, h: crop.h };
    var was = cover((crop.w * iw) / (crop.h * ih));
    var zoom = Math.max(1, Math.min(was.w / crop.w, was.h / crop.h) || 1);
    var next = cover(W / H);
    var w = next.w / zoom, h = next.h / zoom;
    var cx = crop.x + crop.w / 2, cy = crop.y + crop.h / 2;
    return { x: clamp(cx - w / 2, 0, 1 - w), y: clamp(cy - h / 2, 0, 1 - h), w: w, h: h };
  }

  function sanitizeMaskPath(d) {
    if (typeof d !== 'string' || !d || d.length > 20000) return '';
    if (!/[MmLlCcQqAaZzHhVv]/.test(d)) return '';
    if (/[^MmLlCcQqAaZzHhVv0-9eE+.,\s-]/.test(d)) return '';
    return d;
  }
  /* layer.maskCells: which pieces of a puzzle or tile frame this photo shows, one character per piece, row by row
     ('1' shown, '0' hidden). The frame's shape (le-assets.js) ignores a choice that does not fit it. */
  function sanitizeMaskCells(v) {
    return typeof v === 'string' && /^[01]{2,400}$/.test(v) && v.indexOf('1') >= 0 ? v : '';
  }

  /* Credit for an SVG that came from a stock source (provider, author, page, licence). Strings only, clipped. */
  function svgSource(v) {
    if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
    var out = {}, any = false;
    ['provider', 'photographer', 'pageUrl', 'photographerUrl', 'license', 'attribution'].forEach(function (k) {
      if (typeof v[k] !== 'string' || !v[k].trim()) return;
      if ((k === 'pageUrl' || k === 'photographerUrl') && !/^https?:\/\/[^\s<>"']+$/i.test(v[k])) return;
      out[k] = v[k].trim().slice(0, k === 'attribution' ? 600 : 300);
      any = true;
    });
    return any ? out : null;
  }

  function placeholderFill() {
    try {
      var v = getComputedStyle(document.documentElement).getPropertyValue('--surface-2');
      if (v && v.trim()) return v.trim();
    } catch (e) { /* canvas tests may have no theme */ }
    return '#F6F5F8';
  }

  function normalize(src, scene, keepName) {
    src = src || {};
    var type = src.type || 'shape';
    if (type !== 'image' && type !== 'text' && type !== 'shape' && type !== 'svg' && type !== 'path' && type !== 'group' && type !== 'adjust') type = 'shape';
    var names = { image: 'Image', text: 'Text', shape: 'Shape', svg: 'Graphic', path: 'Drawing', group: 'Group', adjust: 'Adjustment' };
    var layer = {
      id: src.id || uid(),
      type: type,
      name: (keepName && src.name) ? src.name : (src.name || ((names[type] || 'Layer') + ' ' + scene._nextName(type))),
      x: num(src.x, 48),
      y: num(src.y, 48),
      w: Math.max(1, num(src.w, type === 'text' ? 360 : type === 'path' ? 80 : 240)),
      h: Math.max(1, num(src.h, type === 'text' ? 96 : type === 'path' ? 80 : 180)),
      rotation: num(src.rotation, 0),
      opacity: clamp(src.opacity == null ? 1 : num(src.opacity, 1), 0, 1),
      blend: blendOf(src.blend),
      visible: src.visible !== false,
      locked: !!src.locked,
      flipX: !!src.flipX,
      flipY: !!src.flipY,
      shadow: shadowOf(src.shadow),
      groupId: src.groupId || null
    };
    if (type === 'image') {
      layer.src = src.src || '';
      var crop = src.crop || {};
      layer.crop = {
        x: clamp(num(crop.x, 0), 0, 1),
        y: clamp(num(crop.y, 0), 0, 1),
        w: clamp(num(crop.w, 1), 0.01, 1),
        h: clamp(num(crop.h, 1), 0.01, 1)
      };
      layer.radius = Math.max(0, num(src.radius, 0));
      layer.border = src.border ? { width: Math.max(0, num(src.border.width, 0)), color: src.border.color || '#17131F' } : null;
      layer.mask = typeof src.mask === 'string' && src.mask ? src.mask : 'none';
      layer.adjust = clone(src.adjust) || {};
      layer.filter = src.filter && src.filter.name ? { name: String(src.filter.name), intensity: num(src.filter.intensity, 100) } : null;
      layer.removeBg = src.removeBg ? { tolerance: num(src.removeBg.tolerance, 28), color: src.removeBg.color || '#ffffff' } : null;
      var maskPath = sanitizeMaskPath(src.maskPath);
      if (maskPath) layer.maskPath = maskPath;
      var maskCells = sanitizeMaskCells(src.maskCells);
      if (maskCells) layer.maskCells = maskCells;
      var slot = slotOf(src.slot);
      if (slot) layer.slot = slot;
      var cutout = cutoutOf(src.cutout);
      if (cutout) layer.cutout = cutout;
      var m3 = model3dOf(src.model3d);   /* 3D objects */
      if (m3) layer.model3d = m3;
      var gm = geomapOf(src.geomap);   /* maps (docs/MAPS.md) */
      if (gm) layer.geomap = gm;
      var art = artOf(src.art);   /* photo to art (docs/ART.md) */
      if (art) layer.art = art;
    } else if (type === 'text') {
      layer.text = src.text == null ? 'Text' : String(src.text);
      layer.font = src.font || 'Plus Jakarta Sans';
      layer.weight = num(src.weight, 700);
      layer.italic = !!src.italic;
      layer.size = Math.max(1, num(src.size, 48));
      layer.color = src.color || '#17131F';
      if (src.autoColor === true) layer.autoColor = true;   /* black or white by what is under it, until a colour is picked */
      layer.fill = src.fill ? clone(src.fill) : null;
      if (layer.fill && layer.fill.type === 'rich') layer.fill = richFillOf(layer.fill);
      layer.align = src.align === 'center' || src.align === 'right' ? src.align : 'left';
      layer.lineHeight = num(src.lineHeight, 1.2);
      if (num(src.paraSpacing, 0) > 0) layer.paraSpacing = Math.min(2000, num(src.paraSpacing, 0));   /* extra space after each paragraph, px */
      layer.letterSpacing = num(src.letterSpacing, 0);
      layer.uppercase = !!src.uppercase;
      layer.underline = !!src.underline;
      layer.strike = !!src.strike;
      layer.stroke = src.stroke ? { width: Math.max(0, num(src.stroke.width, 0)), color: src.stroke.color || '#17131F' } : null;
      layer.background = src.background ? {
        color: src.background.color || 'rgba(255,255,255,.92)',
        radius: num(src.background.radius, 999),
        padding: num(src.background.padding, 8),
        padY: clamp(num(src.background.padY, 0), 0, 2000),          /* extra height above and below each line */
        soft: clamp(num(src.background.soft, 0), 0, 400),            /* blurred edge, in layer units */
        opacity: clamp(num(src.background.opacity, 1), 0, 1),
        shape: /^(block|marker)$/.test(src.background.shape || '') ? src.background.shape : 'line',
        tilt: clamp(num(src.background.tilt, 0), -15, 15)            /* degrees: a hand-laid highlighter stroke */
      } : null;
      layer.curve = clamp(num(src.curve, 0), -360, 360);
      var tfx = tfxOf(src.tfx);   /* poster type effects (le-text-fx.js) */
      if (tfx) layer.tfx = tfx;
    } else if (type === 'shape') {
      layer.shape = src.shape || 'rect';
      layer.params = clone(src.params) || {};
      layer.radius = Math.max(0, num(src.radius, layer.params.radius || 0));
      layer.fill = src.fill ? clone(src.fill) : { type: 'solid', color: '#7457F0' };
      if (layer.fill && layer.fill.type === 'pattern') layer.fill = patternFillOf(layer.fill);
      if (layer.fill && layer.fill.type === 'rich') layer.fill = richFillOf(layer.fill);
      layer.stroke = src.stroke ? {
        width: Math.max(0, num(src.stroke.width, 0)),
        color: src.stroke.color || '#17131F',
        dash: src.stroke.dash ? src.stroke.dash.slice() : null,
        cap: src.stroke.cap || 'butt',
        join: src.stroke.join || 'miter'
      } : null;
      var redact = redactOf(src.redact);
      if (redact) layer.redact = redact;
    } else if (type === 'svg') {
      layer.assetId = src.assetId || '';
      layer.svg = src.svg || '';
      layer.color = src.color || null;
      layer.strokeWidth = src.strokeWidth == null ? null : num(src.strokeWidth, 2);
      var credit = svgSource(src.source);
      if (credit) layer.source = credit;
    } else if (type === 'path') {
      layer.points = (src.points || []).map(function (p) {
        return [num(p[0], 0), num(p[1], 0), p[2] == null ? 0.5 : num(p[2], 0.5)];
      });
      layer.smoothing = clamp(num(src.smoothing, 0.55), 0, 1);
      layer.width = Math.max(0.5, num(src.width, 4));
      layer.color = src.color || '#17131F';
      layer.mode = /^(marker|highlighter|pencil|calligraphy)$/.test(src.mode || '') ? src.mode : 'pen';   /* pencil, calligraphy: le-lines.js */
    } else if (type === 'adjust') {
      /* Adjustment layer: its fx stack applies to what is beneath. Covers the page unless a box is given. */
      layer.clip = src.clip === true;
      if (src.w == null && src.h == null) { layer.x = 0; layer.y = 0; layer.w = scene._doc.width; layer.h = scene._doc.height; }
    }
    if (type === 'group' && src.chart) { var chart = chartOf(src.chart); if (chart) layer.chart = chart; }
    var anim = animOf(src.anim);   /* entrance animation (le-studio-animate.js) */
    if (anim) layer.anim = anim;
    var link = linkOf(src.link);   /* a link (le-studio-links.js): clickable in PDFs and in Present */
    if (link) layer.link = link;
    /* Links to named styles in the brand kit (Expert styles): colour style of a fill or text colour, a text style. */
    ['fillStyle', 'colorStyle', 'textStyle'].forEach(function (k) { if (typeof src[k] === 'string' && /^[\w-]{1,40}$/.test(src[k])) layer[k] = src[k]; });
    if (type === 'shape' && src.frame === true) layer.frame = true;
    return bindOf(src, expertOf(src, layer));
  }

  function blank(w, h) {
    return {
      v: 1,
      width: Math.max(1, num(w, 1080)),
      height: Math.max(1, num(h, 1080)),
      background: { type: 'color', color: '#ffffff' },
      layers: []
    };
  }

  function imageSteps(layer, skipBlur) {
    var steps = [];
    var crop = layer.crop || { x: 0, y: 0, w: 1, h: 1 };
    if ((crop.x || 0) > 0.0001 || (crop.y || 0) > 0.0001 || (crop.w == null ? 1 : crop.w) < 0.9999 || (crop.h == null ? 1 : crop.h) < 0.9999) {
      steps.push({ operation: 'crop', parameters: { x: crop.x || 0, y: crop.y || 0, w: crop.w == null ? 1 : crop.w, h: crop.h == null ? 1 : crop.h } });
    }
    var a = layer.adjust || {};
    var pack = {};
    function put(from, to) {
      if (a[from] == null || a[from] === 0) return;
      pack[to] = a[from];
    }
    put('brightness', 'brightness');
    put('contrast', 'contrast');
    put('saturation', 'saturation');
    put('tint', 'tint');
    put('exposure', 'exposure');
    put('highlights', 'highlights');
    put('shadows', 'shadows');
    put('vibrance', 'vibrance');
    put('vignette', 'vignette');
    put('grain', 'grain');
    put('hue', 'hue');
    if (a.temperature != null && a.temperature !== 0) pack.temperature = a.temperature;
    else if (a.warmth != null && a.warmth !== 0) pack.temperature = a.warmth;
    var sharp = num(a.sharpness, 0);
    if (Object.keys(pack).length) steps.push({ operation: 'adjust', parameters: pack });
    if (layer.filter && layer.filter.name) {
      steps.push({ operation: 'filter', parameters: { name: layer.filter.name, intensity: layer.filter.intensity == null ? 100 : layer.filter.intensity } });
    }
    if (sharp) steps.push({ operation: 'sharpen', parameters: { amount: sharp } });
    if (a.blur && !skipBlur) steps.push({ operation: 'blur', parameters: { radius: a.blur, type: 'gaussian' } });
    /* Fade, clarity, split tone and levels (recipe format 1.1), in the same place the file pipeline runs them. */
    if (LE.recipes && typeof LE.recipes.lookExtSteps === 'function') steps = steps.concat(LE.recipes.lookExtSteps(a) || []);
    if (layer.removeBg && (layer.removeBg.color || layer.removeBg.tolerance != null)) {
      steps.push({ operation: 'background', parameters: { color: layer.removeBg.color || '#ffffff', tolerance: layer.removeBg.tolerance == null ? 28 : layer.removeBg.tolerance } });
    }
    return steps;
  }

  function cloneCanvas(src) {
    if (LE.clone) return LE.clone(src);
    var c = document.createElement('canvas');
    c.width = src.width;
    c.height = src.height;
    c.getContext('2d').drawImage(src, 0, 0);
    return c;
  }

  function assetNode(rec) {
    if (!rec) return null;
    if (rec.canvas) return rec.canvas;
    if (rec.image && rec.image.complete && (rec.image.naturalWidth || rec.image.width)) return rec.image;
    return null;
  }

  function assetCanvas(rec) {
    if (!rec) return null;
    if (rec.canvas) return rec.canvas;
    var img = assetNode(rec);
    if (!img || img.getContext) return img;
    var w = img.naturalWidth || img.width;
    var h = img.naturalHeight || img.height;
    if (!w || !h) return null;
    if (!rec._raster || rec._raster.width !== w || rec._raster.height !== h) {
      rec._raster = document.createElement('canvas');
      rec._raster.width = w;
      rec._raster.height = h;
      rec._raster.getContext('2d').drawImage(img, 0, 0);
    }
    return rec._raster;
  }

  function makeFill(ctx, fill, w, h, ro) {
    if (!fill) return '#7457F0';
    if (typeof fill === 'string') return fill;
    if (fill.type === 'none') return null;
    if (fill.type === 'rich' && fill.gradient) {
      var rp = LE.grad ? LE.grad.fillStyle(ctx, fill.gradient, w, h, ro) : LE.gradBoot.load(ro && ro.scene) && null;
      if (rp) return rp;
      fill = { type: 'linear', colors: fill.gradient.colors, angle: fill.gradient.angle };
    }
    var colors = fill.colors || (fill.color ? [fill.color] : ['#7457F0', '#E0668E']);
    if (!colors.length) colors = ['#7457F0'];
    if (fill.type === 'linear') {
      var ang = num(fill.angle, 0) * Math.PI / 180;
      var cx = w / 2, cy = h / 2;
      var len = Math.abs(w * Math.cos(ang)) + Math.abs(h * Math.sin(ang));
      var g = ctx.createLinearGradient(cx - Math.cos(ang) * len / 2, cy - Math.sin(ang) * len / 2, cx + Math.cos(ang) * len / 2, cy + Math.sin(ang) * len / 2);
      colors.forEach(function (c, i) { g.addColorStop(colors.length === 1 ? 0 : i / (colors.length - 1), c); });
      return g;
    }
    if (fill.type === 'radial') {
      var rg = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, Math.max(w, h) / 2);
      colors.forEach(function (c, i) { rg.addColorStop(colors.length === 1 ? 0 : i / (colors.length - 1), c); });
      return rg;
    }
    return fill.color || colors[0];
  }

  function roundRect(ctx, x, y, w, h, r) {
    r = Math.max(0, Math.min(r || 0, w / 2, h / 2));
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  /* Highlight behind text (layer.background), shared by plain text and le-text-fx.js. lines: [{ x, y (middle), w, size }]
     in box units. shape: line (one bar a line), block (one box round all lines), marker (the lower half, like a pen).
     soft blurs the edge; it uses the shadow of a copy drawn far away, so it works in every browser and in workers. */
  function paintTextBg(ctx, layer, lines) {
    var bg = layer.background;
    if (!bg || !lines || !lines.length) return;
    var size = layer.size || 32, lhK = layer.lineHeight || 1.2;
    var px = bg.padding == null ? size * 0.18 : bg.padding, py = bg.padY || 0;
    var rects = [];
    lines.forEach(function (l) {
      if (!l || !(l.w > 0)) return;
      var ls = l.size || size, llh = ls * lhK;
      if (bg.shape === 'marker') rects.push({ x: l.x - px, y: l.y + ls * 0.02 - py, w: l.w + px * 2, h: ls * 0.4 + py * 2 });
      else rects.push({ x: l.x - px, y: l.y - llh * 0.38 - py, w: l.w + px * 2, h: llh * 0.76 + py * 2 });
    });
    if (!rects.length) return;
    if (bg.shape === 'block') {
      var x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      rects.forEach(function (r) { x0 = Math.min(x0, r.x); y0 = Math.min(y0, r.y); x1 = Math.max(x1, r.x + r.w); y1 = Math.max(y1, r.y + r.h); });
      rects = [{ x: x0, y: y0, w: x1 - x0, h: y1 - y0 }];
    }
    ctx.save();
    ctx.globalAlpha *= bg.opacity == null ? 1 : bg.opacity;
    var color = bg.color || 'rgba(255,255,255,.92)';
    var rad = bg.radius == null ? 999 : bg.radius;
    var path = function (dx) {
      ctx.beginPath();
      rects.forEach(function (r) {
        var rr = Math.max(0, Math.min(rad, r.w / 2, r.h / 2)), x = r.x + dx, y = r.y;
        if (bg.tilt) {   /* lean the bar about its middle */
          var t = Math.tan(bg.tilt * Math.PI / 180) * r.w / 2;
          ctx.moveTo(x, y + r.h / 2 + t); ctx.lineTo(x, y + t); ctx.lineTo(x + r.w, y - t); ctx.lineTo(x + r.w, y + r.h - t); ctx.lineTo(x, y + r.h + t); ctx.closePath();
          return;
        }
        ctx.moveTo(x + rr, y);
        ctx.arcTo(x + r.w, y, x + r.w, y + r.h, rr);
        ctx.arcTo(x + r.w, y + r.h, x, y + r.h, rr);
        ctx.arcTo(x, y + r.h, x, y, rr);
        ctx.arcTo(x, y, x + r.w, y, rr);
        ctx.closePath();
      });
    };
    if (bg.soft > 0 && typeof ctx.getTransform === 'function') {
      var m = ctx.getTransform(), sc = Math.sqrt(m.a * m.a + m.b * m.b) || 1, D = 100000;
      ctx.shadowColor = color;
      ctx.shadowBlur = bg.soft * sc;
      ctx.shadowOffsetX = m.a * D;
      ctx.shadowOffsetY = m.b * D;
      ctx.fillStyle = '#000';
      path(-D);
    } else {
      ctx.shadowColor = 'transparent';
      ctx.fillStyle = color;
      path(0);
    }
    ctx.fill();
    ctx.restore();
  }
  LE.paintTextBg = paintTextBg;

  function measureText(ctx, text, spacing) {
    if (!text) return 0;
    if (!spacing) return ctx.measureText(text).width;
    var w = 0;
    for (var i = 0; i < text.length; i++) w += ctx.measureText(text.charAt(i)).width + spacing;
    return Math.max(0, w - spacing);
  }

  function wrapText(ctx, text, maxW, spacing) {
    var paras = String(text).replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
    var lines = [];
    function breakWord(word) {
      var buf = '';
      for (var i = 0; i < word.length; i++) {
        var next = buf + word.charAt(i);
        if (buf && measureText(ctx, next, spacing) > maxW) {
          lines.push(buf);
          buf = word.charAt(i);
        } else buf = next;
      }
      return buf;
    }
    paras.forEach(function (para) {
      if (!para) { lines.push(''); return; }
      var words = para.split(/(\s+)/);
      var line = '';
      words.forEach(function (word) {
        if (!word) return;
        if (!word.trim()) {
          if (line && measureText(ctx, line + word, spacing) <= maxW) line += word;
          return;
        }
        if (line && measureText(ctx, line + word, spacing) > maxW) {
          lines.push(line.replace(/\s+$/, ''));
          line = '';
        }
        if (!line && measureText(ctx, word, spacing) > maxW) line = breakWord(word);
        else line += word;
      });
      lines.push(line.replace(/\s+$/, ''));
    });
    return lines.length ? lines : [''];
  }

  function alignX(align, box, tw) {
    if (align === 'center') return (box - tw) / 2;
    if (align === 'right') return box - tw;
    return 0;
  }

  function paintLine(ctx, line, x, y, spacing, fill, stroke) {
    ctx.textAlign = 'left';
    function glyph(ch, gx) {
      if (stroke && stroke.width) {
        ctx.lineWidth = stroke.width;
        ctx.strokeStyle = stroke.color || '#17131F';
        ctx.lineJoin = 'round';
        ctx.strokeText(ch, gx, y);
      }
      if (fill) {
        ctx.fillStyle = fill;
        ctx.fillText(ch, gx, y);
      }
    }
    if (!spacing) { glyph(line, x); return; }
    var cx = x;
    for (var i = 0; i < line.length; i++) {
      var ch = line.charAt(i);
      glyph(ch, cx);
      cx += ctx.measureText(ch).width + spacing;
    }
  }

  function catmull(p0, p1, p2, p3, t) {
    var t2 = t * t, t3 = t2 * t;
    function axis(k) {
      return 0.5 * ((2 * p1[k]) + (-p0[k] + p2[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t2 + (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * t3);
    }
    var pr = p1[2] == null ? 0.5 : p1[2];
    var pr2 = p2[2] == null ? pr : p2[2];
    return [axis(0), axis(1), pr + (pr2 - pr) * t];
  }

  function smoothSamples(points, amount) {
    if (points.length < 3 || amount <= 0.01) return points;
    var src = [points[0]].concat(points, [points[points.length - 1]]);
    var out = [];
    for (var i = 1; i < src.length - 2; i++) {
      var steps = 6;
      for (var s = 0; s < steps; s++) {
        var t = s / steps;
        var c = catmull(src[i - 1], src[i], src[i + 1], src[i + 2], t);
        var lx = src[i][0] + (src[i + 1][0] - src[i][0]) * t;
        var ly = src[i][1] + (src[i + 1][1] - src[i][1]) * t;
        out.push([lx + (c[0] - lx) * amount, ly + (c[1] - ly) * amount, c[2]]);
      }
    }
    out.push(points[points.length - 1]);
    return out;
  }

  function localToWorld(layer, lx, ly) {
    var x = lx - layer.w / 2;
    var y = ly - layer.h / 2;
    if (layer.flipX) x = -x;
    if (layer.flipY) y = -y;
    var r = (layer.rotation || 0) * Math.PI / 180;
    var c = Math.cos(r), s = Math.sin(r);
    return {
      x: layer.x + layer.w / 2 + x * c - y * s,
      y: layer.y + layer.h / 2 + x * s + y * c
    };
  }

  function worldToLocal(layer, wx, wy) {
    var dx = wx - (layer.x + layer.w / 2);
    var dy = wy - (layer.y + layer.h / 2);
    var r = -(layer.rotation || 0) * Math.PI / 180;
    var c = Math.cos(r), s = Math.sin(r);
    var x = dx * c - dy * s;
    var y = dx * s + dy * c;
    if (layer.flipX) x = -x;
    if (layer.flipY) y = -y;
    return { x: x + layer.w / 2, y: y + layer.h / 2 };
  }

  function layerAabb(layer) {
    var corners = [[0, 0], [layer.w, 0], [layer.w, layer.h], [0, layer.h]];
    var minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    corners.forEach(function (p) {
      var w = localToWorld(layer, p[0], p[1]);
      if (w.x < minX) minX = w.x;
      if (w.y < minY) minY = w.y;
      if (w.x > maxX) maxX = w.x;
      if (w.y > maxY) maxY = w.y;
    });
    return { x: minX, y: minY, w: Math.max(1, maxX - minX), h: Math.max(1, maxY - minY) };
  }

  /* Uniform scale for a ratio-locked corner drag: the pointer's offset (width and height growth along the box's own axes, outward
     positive) projected onto the diagonal, never below 8 units on the short side, never flipped. */
  function diagScale(w, h, gx, gy) {
    w = Math.max(1, w); h = Math.max(1, h);
    var k = 1 + (gx * w + gy * h) / (w * w + h * h);
    return Math.max(8 / Math.min(w, h), k);
  }
  /* The handles stand round the box as it is seen; the sums work in the thing's own, mirrored frame. So on a mirrored
     thing the right-hand handle is its own left side: without this it shrank when it was pulled out. */
  function ownHandle(handle, l) {
    var swap = {};
    if (l.flipX) { swap.e = 'w'; swap.w = 'e'; }
    if (l.flipY) { swap.n = 's'; swap.s = 'n'; }
    return handle.replace(/[nsew]/g, function (k) { return swap[k] || k; });
  }
  function resizeLocal(start, handle, worldDx, worldDy, lock) {
    var rot = start.rotation || 0;
    var rad = -rot * Math.PI / 180;
    var c = Math.cos(rad), s = Math.sin(rad);
    var lx = worldDx * c - worldDy * s;
    var ly = worldDx * s + worldDy * c;
    if (start.flipX) lx = -lx;
    if (start.flipY) ly = -ly;
    var left = 0, right = start.w, top = 0, bottom = start.h;
    if (handle.indexOf('e') >= 0) right = start.w + lx;
    if (handle.indexOf('w') >= 0) left = lx;
    if (handle.indexOf('s') >= 0) bottom = start.h + ly;
    if (handle.indexOf('n') >= 0) top = ly;
    if (right < left + 8) {
      if (handle.indexOf('e') >= 0) right = left + 8;
      else left = right - 8;
    }
    if (bottom < top + 8) {
      if (handle.indexOf('s') >= 0) bottom = top + 8;
      else top = bottom - 8;
    }
    var corner = handle.length === 2;
    if (lock && corner) {
      /* Keep the ratio by projecting the pointer onto the box's diagonal. Picking the axis that changed more mixed units:
         on a wide photo a little vertical drift outweighed a big inward pull, so a corner dragged inwards could grow. */
      var k = diagScale(start.w, start.h, handle.indexOf('w') >= 0 ? -lx : lx, handle.indexOf('n') >= 0 ? -ly : ly);
      var nw = start.w * k, nh = start.h * k;
      if (handle.indexOf('w') >= 0) { right = start.w; left = right - nw; } else { left = 0; right = nw; }
      if (handle.indexOf('n') >= 0) { bottom = start.h; top = bottom - nh; } else { top = 0; bottom = nh; }
    }
    var sw = Math.max(8, right - left);
    var sh = Math.max(8, bottom - top);
    var fixed = {
      se: [0, 0], nw: [start.w, start.h], ne: [0, start.h], sw: [start.w, 0],
      n: [start.w / 2, start.h], s: [start.w / 2, 0], e: [0, start.h / 2], w: [start.w, start.h / 2]
    }[handle];
    var next = {
      se: [0, 0], nw: [sw, sh], ne: [0, sh], sw: [sw, 0],
      n: [sw / 2, sh], s: [sw / 2, 0], e: [0, sh / 2], w: [sw, sh / 2]
    }[handle];
    var worldFixed = localToWorld(start, fixed[0], fixed[1]);
    var vx = next[0] - sw / 2;
    var vy = next[1] - sh / 2;
    if (start.flipX) vx = -vx;
    if (start.flipY) vy = -vy;
    var rr = rot * Math.PI / 180;
    var cc = Math.cos(rr), ss = Math.sin(rr);
    var cx = worldFixed.x - (vx * cc - vy * ss);
    var cy = worldFixed.y - (vx * ss + vy * cc);
    return { x: cx - sw / 2, y: cy - sh / 2, w: sw, h: sh };
  }

  function Scene(opts) {
    if (!(this instanceof Scene)) return new Scene(opts);
    opts = opts || {};
    var el = opts.el;
    if (typeof el === 'string') el = document.querySelector(el);
    if (!el) throw new Error('LE.Scene needs a container element.');
    this.el = el;
    this._forced = opts.perf === 'high' || opts.perf === 'mid' || opts.perf === 'low' ? opts.perf : null;
    this._names = { image: 0, text: 0, shape: 0, svg: 0, path: 0, group: 0 };
    this._doc = blank(opts.width, opts.height);
    if (opts.background) this._doc.background = clone(opts.background);
    this._assets = {};
    this._sel = [];
    this._hover = null;
    this._tool = 'select';
    this._zoom = 1;
    this._panX = 0;
    this._panY = 0;
    this._dpr = 1;
    this._hist = { undo: [], redo: [], key: null, base: null, pushed: false, uSel: [], rSel: [], baseSel: [] };
    this._ev = {};
    this._imageCache = {};
    this._svgCache = {};
    this._textCache = {};
    this._jobs = {};
    this._fontAsked = {};
    this._fontEpoch = 0;
    this._clipboard = [];
    this._pasteN = 0;
    this._gesture = null;
    this._crop = null;
    this._editing = null;
    this._guides = [];
    this._space = false;
    this._dead = false;
    this._mark();
    this._lastSnap = '';
    this._lastDraw = 0;
    this._workspace = '#EEEBF3';
    this._pointers = {};
    this._build();
    this._bind();
    this._lastSnap = this._snapshot();
    var self = this;
    requestAnimationFrame(function () { if (!self._dead) self.fit(); });
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(function () {
        if (self._dead) return;
        self._textCache = {};
        self._fontEpoch++;
        self._mark();
      });
    }
  }

  var P = Scene.prototype;

  P._level = function () {
    if (this._forced) return this._forced;
    return LE.perf.level();
  };
  P._fps = function () {
    if (!this._forced) return LE.perf.fps();
    return this._forced === 'high' ? 60 : this._forced === 'mid' ? 45 : 30;
  };
  P._previewMax = function () {
    if (!this._forced) return LE.perf.previewMax();
    return this._forced === 'high' ? 2400 : this._forced === 'mid' ? 1600 : 1000;
  };
  P._dprCap = function () {
    var level = this._level();
    return level === 'high' ? 2 : level === 'mid' ? 1.5 : 1;
  };
  P._histCap = function () {
    var level = this._level();
    return level === 'high' ? 100 : level === 'mid' ? 60 : 30;
  };
  P._nextName = function (type) {
    this._names[type] = (this._names[type] || 0) + 1;
    return this._names[type];
  };

  P._build = function () {
    var el = this.el;
    el.classList.add('le-scene');
    el.setAttribute('tabindex', '0');
    el.setAttribute('role', 'application');
    el.setAttribute('aria-label', 'Design canvas');
    el.innerHTML = '';
    var canvas = document.createElement('canvas');
    canvas.className = 'le-view';
    var overlay = document.createElement('div');
    overlay.className = 'le-overlay';
    var hover = document.createElement('div');
    hover.className = 'le-hover';
    var marquee = document.createElement('div');
    marquee.className = 'le-marquee';
    var guides = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    guides.setAttribute('class', 'le-guides');
    var sel = document.createElement('div');
    sel.className = 'le-sel';
    var crop = document.createElement('div');
    crop.className = 'le-crop';
    var editor = document.createElement('div');
    editor.className = 'le-textedit';
    editor.setAttribute('role', 'textbox');
    editor.setAttribute('aria-label', 'Edit text');
    editor.setAttribute('hidden', '');
    try {
      editor.contentEditable = 'plaintext-only';
      if (editor.contentEditable !== 'plaintext-only') editor.contentEditable = 'true';
    } catch (e) { editor.contentEditable = 'true'; }
    function icon(node, paths) {
      var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg.setAttribute('viewBox', '0 0 24 24');
      svg.setAttribute('aria-hidden', 'true');
      paths.forEach(function (d) {
        var p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        p.setAttribute('d', d);
        p.setAttribute('fill', 'none');
        p.setAttribute('stroke', '#17131F');
        p.setAttribute('stroke-width', '2');
        p.setAttribute('stroke-linecap', 'round');
        p.setAttribute('stroke-linejoin', 'round');
        svg.appendChild(p);
      });
      node.appendChild(svg);
    }
    /* The selection has the eight resize handles, the turn handle and (for fingers: le-objects.css) the move handle. */
    function handles(parent, withRotate) {
      ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'].concat(withRotate ? ['rotate', 'move'] : []).forEach(function (h) {
        var n = document.createElement('span');
        n.className = 'le-h';
        n.setAttribute('data-h', h);
        if (h === 'rotate') {
          n.setAttribute('aria-label', 'Rotate');
          icon(n, ['M19 12a7 7 0 1 1-2-4.9', 'M17 3v5h5']);
        }
        if (h === 'move') {
          n.setAttribute('role', 'img');
          n.setAttribute('aria-label', 'Move');
          icon(n, ['M12 3v18', 'M3 12h18', 'M9 6l3-3 3 3', 'M9 18l3 3 3-3', 'M6 9l-3 3 3 3', 'M18 9l3 3-3 3']);
        }
        parent.appendChild(n);
      });
    }
    var press = document.createElement('div');
    press.className = 'le-press';
    press.setAttribute('aria-hidden', 'true');
    handles(sel, true);
    handles(crop, false);
    [hover, marquee, sel, crop].forEach(function (n) { n.style.left = '0'; n.style.top = '0'; });
    overlay.appendChild(hover);
    overlay.appendChild(marquee);
    overlay.appendChild(guides);
    overlay.appendChild(sel);
    overlay.appendChild(crop);
    overlay.appendChild(press);
    overlay.appendChild(editor);
    el.appendChild(canvas);
    el.appendChild(overlay);
    this._canvas = canvas;
    this._ctx = canvas.getContext('2d');
    this._overlay = overlay;
    this._hoverEl = hover;
    this._marqueeEl = marquee;
    this._guidesEl = guides;
    this._selEl = sel;
    this._cropEl = crop;
    this._pressEl = press;
    this._handleEls = {};
    for (var hi = 0; hi < sel.children.length; hi++) this._handleEls[sel.children[hi].getAttribute('data-h')] = sel.children[hi];
    this._editor = editor;
    try {
      /* With the design system's canvas surround (--stage), paint nothing: the scene's CSS background shows it and follows theme, surround and Expert. */
      var root = getComputedStyle(document.documentElement), bg = root.getPropertyValue('--stage') ? 'rgba(0,0,0,0)' : root.getPropertyValue('--bg');
      if (bg && bg.trim()) this._workspace = bg.trim();
    } catch (e2) { /* keep default */ }
  };

  P._bind = function () {
    var self = this;
    this._onKey = function (e) { self._key(e, false); };
    this._onKeyUp = function (e) { self._key(e, true); };
    this.el.addEventListener('pointerdown', function (e) { self._down(e); });
    this.el.addEventListener('pointermove', function (e) { self._move(e); });
    this.el.addEventListener('pointerup', function (e) { self._up(e); });
    this.el.addEventListener('pointercancel', function (e) { self._up(e); });
    /* Capture lost with no lift reported: the finger counts until anything shows it is gone (the next press, _ptrHeal). */
    this.el.addEventListener('lostpointercapture', function (e) { var p = self._pointers[e.pointerId]; if (p) p.loose = true; });
    /* What is really on the glass (_touchTruth), and the ways a gesture can be taken away without a lift. */
    this._onTouch = function (e) { self._touchTruth(e); };
    this.el.addEventListener('touchstart', this._onTouch, { passive: true });
    document.addEventListener('touchend', this._onTouch, { capture: true, passive: true });
    document.addEventListener('touchcancel', this._onTouch, { capture: true, passive: true });
    this._onGone = function (e) {
      if (e && e.type === 'visibilitychange' && !document.hidden) return;
      if (self._dead || (!self._gesture && !Object.keys(self._pointers).length)) return;
      self.cancelInput();
    };
    window.addEventListener('blur', this._onGone);
    window.addEventListener('pagehide', this._onGone);
    document.addEventListener('visibilitychange', this._onGone);
    this.el.addEventListener('pointerleave', function () { if (!self._gesture) { self._pend = null; self._setHover(null); } });
    this.el.addEventListener('wheel', function (e) { self._wheel(e); }, { passive: false });
    this.el.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    this.el.addEventListener('dblclick', function (e) { self._double(e); });
    window.addEventListener('keydown', this._onKey);
    window.addEventListener('keyup', this._onKeyUp);
    this._editor.addEventListener('input', function () { self._onEditInput(); });
    this._editor.addEventListener('blur', function () { self._commitEdit(false); });
    if (window.ResizeObserver) {
      /* The view's height is kept here so the handles can fit without forcing a layout on every edit (_fitHandles). */
      this._ro = new ResizeObserver(function () { self._resized(); });
      this._ro.observe(this.el);
    }
    this._onView = function () { self._vr = null; };
    window.addEventListener('scroll', this._onView, { capture: true, passive: true });
    window.addEventListener('resize', this._onView);
    if (window.visualViewport) {   /* the keyboard, a pinch of the whole page, the address bar: the view's box moved */
      window.visualViewport.addEventListener('resize', this._onView);
      window.visualViewport.addEventListener('scroll', this._onView);
    }
    /* A tab in the background gives its gesture caches back. */
    this._onHide = function () { if (document.hidden && !self._gesture) { self._gcDrop(); if (!self._viewOn) self._pvDrop(); } };
    document.addEventListener('visibilitychange', this._onHide);
  };

  /* The host's size, kept so that drawing and handle placement read no layout. */
  P._measure = function () {
    this._vw = this.el.clientWidth;
    this._vh = this.el.clientHeight;
  };
  P._resized = function () {
    this._vr = null;
    if (this._dead) return;
    if (this._held) { this._holdAnchor(); return; }
    this._measure();
    this._mark();
    this._layout();
  };
  P.hold = function (on) {
    on = !!on;
    if (this._dead || on === !!this._held) return;
    var st = this._canvas.style, h;
    if (on) {
      if (this._vw == null) this._measure();
      /* A zoom or pan preview ends first: the held frame is a whole one, with no transform of its own. */
      if (this._pv && !this._paused) this._drawNow();
      this._fadeEnd();
      var b = this.el.getBoundingClientRect();
      this._held = { x: b.left, y: b.top };   /* where the frame is in the window: kept there (_holdAnchor) */
      /* The stylesheet sizes the canvas to its box (100%, important): only an important inline size keeps the frame as it is. */
      st.setProperty('width', this._vw + 'px', 'important');
      st.setProperty('height', this._vh + 'px', 'important');
      return;
    }
    h = this._held;
    this._held = false;
    this._holdClear(h);
    this._vr = null;
    this._measure();
    this._cssKey = null;   /* the canvas takes the host's size in the draw below, not before: no stretched frame between */
    this._layout();
    this._drawNow();
    if (h.to) this._emit('zoom', { zoom: this._zoom, panX: this._panX, panY: this._panY });
  };
  /* The view that is on screen at this moment, in the host's box as it is: the frame under holdTo's transform, part way.
     Outside a holdTo it is view(). One layout read. */
  P.shownView = function () {
    var h = this._held, f = h && h.from;
    if (!f || !this._vw) return this.view();
    var b = this.el.getBoundingClientRect(), r = this._canvas.getBoundingClientRect(), k = r.width / this._vw;
    if (!(k > 0) || !isFinite(k)) return this.view();
    return { zoom: f.zoom * k, panX: r.left - b.left + k * f.panX, panY: r.top - b.top + k * f.panY };
  };
  /* Held: the host's box moved in the window (a panel opened beside it), so the frame and the handles are shifted back. */
  P._holdAnchor = function () {
    var h = this._held, b = this.el.getBoundingClientRect();
    var dx = h.x - b.left, dy = h.y - b.top, key = dx + ',' + dy;
    if (h.key !== key && (h.key || dx || dy)) {
      h.key = key;
      [this._canvas, this._overlay].forEach(function (n) { n.style.left = dx + 'px'; n.style.top = dy + 'px'; });
    }
    return b;
  };
  P._holdClear = function (h) {
    if (h.anims) h.anims.forEach(function (a) { try { a.cancel(); } catch (e) { /* gone */ } });
    h.anims = null;
    if (!h.key && !h.moved) return;
    [this._canvas, this._overlay].forEach(function (n) { n.style.left = ''; n.style.top = ''; n.style.transform = ''; n.style.transformOrigin = ''; });
  };
  P.holdTo = function (to, ms, easing) {
    if (this._dead || !to || typeof to !== 'object') return;
    if (!this._held) this.hold(true);
    var h = this._held, b = this._holdAnchor(), d = this._doc;
    var z0 = this._dz, x0 = this._dpx, y0 = this._dpy, vw = this._vw, vh = this._vh;
    if (h.from) { z0 = h.from.zoom; x0 = h.from.panX; y0 = h.from.panY; }
    else if (z0 == null) { z0 = this._zoom; x0 = this._panX; y0 = this._panY; }
    var z, px, py;
    if (to.zoom != null) {
      z = clamp(num(to.zoom, z0), 0.05, 8); px = num(to.panX, x0); py = num(to.panY, y0);
    } else {
      var w1 = num(to.width, b.width), h1 = num(to.height, b.height);
      var pad = Math.min(x0, y0, vw - x0 - d.width * z0, vh - y0 - d.height * z0);
      if (pad >= 0) {
        /* the whole page is in view: fitted again, with the margin it has now */
        z = clamp(Math.min(Math.max(8, w1 - pad * 2) / d.width, Math.max(8, h1 - pad * 2) / d.height), 0.05, 8);
        px = (w1 - d.width * z) / 2; py = (h1 - d.height * z) / 2;
      } else { z = z0; px = x0 + (w1 - vw) / 2; py = y0 + (h1 - vh) / 2; }
    }
    if (this._pend) this._flushInput();
    if (!h.from) h.from = { zoom: z0, panX: x0, panY: y0 };
    h.to = { zoom: z, panX: px, panY: py };
    this._zoom = z; this._panX = px; this._panY = py;   /* view(), screenRect(), pageRect() and pointer input: the view of release */
    /* The frame shows the drawn view at h.x, h.y in the window; the page is to be where the new view puts it in the box at release. */
    var k = z / z0;
    var tx = num(to.left, b.left) - h.x + px - k * x0, ty = num(to.top, b.top) - h.y + py - k * y0;
    var t = 'translate(' + tx + 'px,' + ty + 'px) scale(' + k + ')';
    var nodes = [this._canvas, this._overlay], from = null;
    if (h.anims) {
      try { from = getComputedStyle(this._canvas).transform; } catch (e) { /* keep null */ }
      h.anims.forEach(function (a) { try { a.cancel(); } catch (e2) { /* gone */ } });
      h.anims = null;
    } else from = this._canvas.style.transform || 'none';
    h.moved = true;
    nodes.forEach(function (n) { n.style.transformOrigin = '0 0'; n.style.transform = t; });
    ms = num(ms, 0);
    if (!(ms > 0) || !from || from === t || !this._canvas.animate) return;
    function run(ease) { return nodes.map(function (n) { return n.animate([{ transform: from }, { transform: t }], { duration: ms, easing: ease }); }); }
    try { h.anims = run(easing || 'ease'); } catch (e3) {
      try { h.anims = run('ease'); } catch (e4) { h.anims = null; }   /* an easing this browser does not know */
    }
  };
  /* The host's rectangle. Kept for the length of a gesture; between gestures for one frame at most. */
  P._rect = function (fresh) {
    if (fresh || !this._vr) {
      var b = this.el.getBoundingClientRect();
      this._vr = { left: b.left, top: b.top, width: b.width, height: b.height };
      if (!this._gesture && !this._vrRaf) {
        var self = this;
        this._vrRaf = requestAnimationFrame(function () { self._vrRaf = 0; if (!self._gesture) self._vr = null; });
      }
    }
    return this._vr;
  };
  P.viewRect = function (fresh) {
    var r = this._rect(!!fresh);
    return { x: r.left, y: r.top, left: r.left, top: r.top, width: r.width, height: r.height, right: r.left + r.width, bottom: r.top + r.height };
  };
  /* What a gesture is called outside (scene.on('gesture')). */
  var GESTURES = { move: 'move', resize: 'resize', rotate: 'rotate', objpinch: 'resize', pan: 'pan', pinch: 'pinch', crop: 'crop', croppan: 'crop', croppinch: 'crop',
    path: 'draw', erase: 'draw', shape: 'draw', marquee: 'marquee' };
  P._gestureSync = function () {
    var g = this._gesture;
    var type = (g && GESTURES[g.type]) || (this._wheelT ? 'wheel' : null);
    var was = this._gPub || null;
    if (type === was) return;
    this._gPub = type;
    if (was) this._emit('gesture', { phase: 'end', type: was });
    if (type) this._emit('gesture', { phase: 'start', type: type });
  };
  P._wheelNote = function () {
    var self = this;
    if (this._wheelT) clearTimeout(this._wheelT);
    else this._vr = null;
    this._wheelT = setTimeout(function () { self._wheelT = 0; self._gestureSync(); }, 120);
    this._gestureSync();
  };
  P._drawNow = function () {
    if (this._dead) return;
    if (this._paused) { this._mark(); return; }
    if (this._raf) { cancelAnimationFrame(this._raf); this._raf = 0; }
    this._dirty = false;
    this._lastDraw = global.performance && performance.now ? performance.now() : 0;
    this._draw();
    if (this._dirty) this._arm();
  };

  /* For a host that copies the screen canvas (a thumbnail): a redraw still waiting for its frame is drawn now. Answers
     false while the canvas is not a picture of the page: paused under a cover, not laid out yet, or destroyed. */
  P.settle = function () {
    if (this._dead || this._paused) return false;
    if (this._pend) this._flushInput();
    if (this._dirty || !this._settled) this._drawNow();
    this._settled = !this._dirty && this._vw >= 2 && this._vh >= 2 && this._canvas.width > 1;
    return this._settled;
  };
  /* A small picture of the whole page, drawn the way the screen is drawn (the previews already in memory, no full-size
     work), whatever the zoom or pan and also while paused: a host's thumbnail when the page is not all on screen.
     null when it cannot be drawn. */
  P.thumb = function (maxEdge) {
    if (this._dead) return null;
    if (this._pend) this._flushInput();
    var d = this._doc;
    if (!d || !(d.width > 0) || !(d.height > 0)) return null;
    var s = Math.min(1, (maxEdge || 360) / Math.max(d.width, d.height));
    var c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(d.width * s));
    c.height = Math.max(1, Math.round(d.height * s));
    var ctx = c.getContext('2d');
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.setTransform(c.width / d.width, 0, 0, c.height / d.height, 0, 0);
    try { this._drawDocument(ctx, { preview: true, includeBackground: true }); } catch (e) { return null; }
    return c;
  };

  P._mark = function () {
    if (this._dead) return;
    this._dirty = true;
    this._gcStale = true;   /* anything may have changed: the gesture's layer caches are drawn again */
    this._bkStale = true;   /* and so is the picture of the whole page kept for a zoom or pan (_bkBuild) */
    this._arm();
  };
  /* The mark of a gesture's own step: only the layers being moved changed, so the caches of the others stay. */
  P._markOwn = function () {
    if (this._dead) return;
    this._dirty = true;
    this._bkStale = true;
    this._arm();
  };
  /* The mark of a zoom or pan: the view moved, the document did not. */
  P._markView = function () {
    if (this._dead) return;
    this._dirty = true;
    this._arm();
  };
  P._arm = function () {
    if (this._raf || this._dead) return;
    var self = this;
    this._raf = requestAnimationFrame(function (t) { self._loop(t); });
  };
  /* Paused while something covers the canvas (the studio's start screen): changes keep it dirty and it draws on resume. */
  P.pause = function (on) {
    this._paused = !!on;
    if (on) { this._gcDrop(); this._pvDrop(); }
    if (!on && this._dirty) this._mark();
  };
  P._loop = function (t) {
    this._raf = 0;
    if (this._dead || !this._dirty || this._paused) return;
    var min = 1000 / this._fps();
    if (this._lastDraw && t - this._lastDraw < min - 0.5) {
      this._arm();
      return;
    }
    this._lastDraw = t;
    this._dirty = false;
    this._draw();
    if (this._dirty) this._arm();
  };

  P.on = function (event, fn) {
    var arr = this._ev[event] || (this._ev[event] = []);
    arr.push(fn);
    return function () {
      var i = arr.indexOf(fn);
      if (i >= 0) arr.splice(i, 1);
    };
  };
  P._emit = function (event, payload) {
    var arr = this._ev[event] || [];
    arr.slice().forEach(function (fn) {
      try { fn(payload); } catch (e) { /* host listener */ }
    });
  };

  P._snapshot = function () {
    return JSON.stringify({
      v: 1,
      width: this._doc.width,
      height: this._doc.height,
      background: this._doc.background,
      layers: this._doc.layers,
      collage: this._doc.collage || undefined,
      carousel: this._doc.carousel || undefined,
      maker: this._doc.maker || undefined,
      print: this._doc.print || undefined,
      values: this._doc.values || undefined,
      anim: this._doc.anim || undefined
    });
  };
  P._histInfo = function () {
    return { canUndo: this._hist.undo.length > 0, canRedo: this._hist.redo.length > 0 };
  };
  P._before = function (key) {
    if (key && this._hist.key === key) return;
    this._hist.key = key || null;
    this._hist.pushed = false;
    this._hist.base = this._snapshot();
    this._hist.baseSel = this._sel.slice();
  };
  /* One undo entry remembers the selection that went with it (Figma and Photoshop style). */
  P._pushUndo = function (snap, sel) {
    var h = this._hist;
    h.undo.push(snap);
    h.uSel = h.uSel || [];
    h.uSel[h.undo.length - 1] = (sel || []).slice();
    h.redo = [];
    h.rSel = [];
    var cap = this._histCap();
    while (h.undo.length > cap) { h.undo.shift(); h.uSel.shift(); }
  };
  P._after = function () {
    var own = this._gcOwn;
    this._gcOwn = false;
    if (own && this._gesture && this._hist.pushed) {
      /* A step of a gesture that is already one undo step: nothing is left to compare, so the whole design is not written
         out as text (twice) for every move of the finger. _finish takes the snapshot once, at the end. */
      var self = this;
      this._lastSnap = '';
      this._emit('change', { get doc() { return self.toJSON(); } });
      this._markOwn();
      this._layout();
      return;
    }
    var now = this._snapshot();
    if (this._hist.base != null && now !== this._hist.base && !this._hist.pushed) {
      this._pushUndo(this._hist.base, this._hist.baseSel);
      this._hist.pushed = true;
      this._emit('history', this._histInfo());
    }
    if (now !== this._lastSnap) {
      this._lastSnap = now;
      this._emit('change', { doc: this.toJSON() });
    }
    if (own) this._markOwn(); else this._mark();
    this._layout();
  };
  P._endHist = function () { this._hist.key = null; };
  P._live = function (fn) {
    fn();
    var now = this._snapshot();
    if (now !== this._lastSnap) {
      this._lastSnap = now;
      this._emit('change', { doc: this.toJSON() });
    }
    this._mark();
    this._layout();
  };

  P._restore = function (json, silentHist, sel) {
    var data = JSON.parse(json);
    this._doc.width = data.width;
    this._doc.height = data.height;
    this._doc.background = data.background || { type: 'color', color: '#ffffff' };
    this._doc.layers = data.layers || [];
    if (data.collage) this._doc.collage = collageOf(data.collage); else delete this._doc.collage;
    if (carouselOf(data.carousel)) this._doc.carousel = carouselOf(data.carousel); else delete this._doc.carousel;
    if (makerOf(data.maker)) this._doc.maker = makerOf(data.maker); else delete this._doc.maker;
    if (printOf(data.print)) this._doc.print = printOf(data.print); else delete this._doc.print;
    if (valuesOf(data.values)) this._doc.values = valuesOf(data.values); else delete this._doc.values;
    if (pageAnimOf(data.anim)) this._doc.anim = pageAnimOf(data.anim); else delete this._doc.anim;
    /* Photos keep the bitmap they have until the one for the restored values is made (_paintImage compares the keys): dropped
       here, a cut-out photo was not drawn at all for a moment after every undo. */
    var pics = this._imageCache || {};
    this._imageCache = {};
    this._clearBitmaps();
    var still = this._imageCache;
    this._doc.layers.forEach(function (l) { if (pics[l.id]) { still[l.id] = pics[l.id]; delete pics[l.id]; } });
    Object.keys(pics).forEach(function (k) { if (pics[k]) this._dropCanvas(pics[k].canvas); }, this);
    this._jobs = {};
    var self = this;
    var keep = [];
    (sel || this._sel).forEach(function (id) { if (self._find(id) && keep.indexOf(id) < 0) keep.push(id); });
    this._sel = keep;
    this._doc.layers.forEach(function (layer) { self._watch(layer); });
    if (this._editing && !this._find(this._editing)) this._closeEdit();
    if (this._editing && this._editor) {
      var editing = this._find(this._editing);
      if (editing) this._editor.textContent = editing.text || '';
    }
    this._lastSnap = this._snapshot();
    this._emit('change', { doc: this.toJSON() });
    if (!silentHist) this._emit('history', this._histInfo());
    this._emitSelect();
    this._mark();
    this._layout();
  };

  /* Undo, redo: a gesture under way ends first, as its own undo step, and its fingers do nothing more until they lift
     (going on from here they would change the design with no undo step to take it back). */
  P._endGesture = function () {
    if (this._pend) this._flushInput();
    if (!this._gesture) return;
    this._finish(false);
    this._pointers = {};
    this._gestureSync();
  };
  P.undo = function () {
    this._endGesture();
    if (this._crop) { this._cancelCrop(); return; }
    if (this._editing) this._commitEdit(true);
    if (!this._hist.undo.length) return;
    this._hist.redo.push(this._snapshot());
    this._hist.rSel = this._hist.rSel || [];
    this._hist.rSel[this._hist.redo.length - 1] = this._sel.slice();
    var prev = this._hist.undo.pop();
    var prevSel = (this._hist.uSel || [])[this._hist.undo.length];
    this._endHist();
    this._hist.pushed = false;
    this._hist.base = null;
    this._restore(prev, false, prevSel);
  };
  P.redo = function () {
    this._endGesture();
    if (this._crop) this._applyCrop();
    if (this._editing) this._commitEdit(true);
    if (!this._hist.redo.length) return;
    this._hist.undo.push(this._snapshot());
    this._hist.uSel = this._hist.uSel || [];
    this._hist.uSel[this._hist.undo.length - 1] = this._sel.slice();
    var next = this._hist.redo.pop();
    var nextSel = (this._hist.rSel || [])[this._hist.redo.length];
    this._endHist();
    this._hist.pushed = false;
    this._hist.base = null;
    this._restore(next, false, nextSel);
  };
  P.canUndo = function () { return this._hist.undo.length > 0; };
  P.canRedo = function () { return this._hist.redo.length > 0; };

  P.toJSON = function () {
    if (this._pend) this._flushInput();
    return JSON.parse(this._snapshot());
  };
  P.load = function (doc) {
    this._crop = null;
    this._closeEdit();
    this._gesture = null;
    if (this._longTimer) { clearTimeout(this._longTimer); this._longTimer = 0; }
    this._pend = null;
    Object.keys(this._pointers).forEach(function (k) { this._pointers[k].off = true; }, this);   /* fingers still down do nothing to the new page */
    doc = doc || blank(1080, 1080);
    var self = this;
    this._doc = {
      v: 1,
      width: Math.max(1, num(doc.width, 1080)),
      height: Math.max(1, num(doc.height, 1080)),
      background: clone(doc.background || { type: 'color', color: '#ffffff' }),
      layers: []
    };
    (doc.layers || []).forEach(function (layer) {
      self._doc.layers.push(normalize(layer, self, true));
    });
    if (collageOf(doc.collage)) this._doc.collage = collageOf(doc.collage);
    if (carouselOf(doc.carousel)) this._doc.carousel = carouselOf(doc.carousel);
    if (makerOf(doc.maker)) this._doc.maker = makerOf(doc.maker);
    if (printOf(doc.print)) this._doc.print = printOf(doc.print);
    if (valuesOf(doc.values)) this._doc.values = valuesOf(doc.values);
    if (pageAnimOf(doc.anim)) this._doc.anim = pageAnimOf(doc.anim);
    this._sel = [];
    this._hist = { undo: [], redo: [], key: null, base: null, pushed: false, uSel: [], rSel: [], baseSel: [] };
    this._clearBitmaps();
    this._jobs = {};
    this._doc.layers.forEach(function (layer) { self._watch(layer); });
    this._lastSnap = this._snapshot();
    this._emit('change', { doc: this.toJSON() });
    this._emit('history', this._histInfo());
    this._emitSelect();
    this.fit();
  };

  P._find = function (id) {
    var layers = this._doc.layers;
    for (var i = 0; i < layers.length; i++) if (layers[i].id === id) return layers[i];
    return null;
  };
  P._index = function (id) {
    var layers = this._doc.layers;
    for (var i = 0; i < layers.length; i++) if (layers[i].id === id) return i;
    return -1;
  };
  P.layer = function (id) {
    if (this._pend) this._flushInput();
    var layer = this._find(id);
    return layer ? JSON.parse(JSON.stringify(layer)) : null;
  };
  P.layers = function () { if (this._pend) this._flushInput(); return JSON.parse(JSON.stringify(this._doc.layers)); };

  P._direct = function (gid) {
    var out = [];
    this._doc.layers.forEach(function (l) { if (l.groupId === gid) out.push(l); });
    return out;
  };
  P._shiftTree = function (layer, dx, dy) {
    layer.x += dx;
    layer.y += dy;
    if (layer.type !== 'group') return;
    var self = this;
    this._direct(layer.id).forEach(function (m) { self._shiftTree(m, dx, dy); });
  };
  P._descendants = function (id, into) {
    var self = this;
    this._direct(id).forEach(function (m) {
      into.push(m);
      if (m.type === 'group') self._descendants(m.id, into);
    });
    return into;
  };
  P._roots = function (ids) {
    var set = {};
    ids.forEach(function (id) { set[id] = 1; });
    var self = this;
    return ids.filter(function (id) {
      var l = self._find(id);
      while (l && l.groupId) {
        if (set[l.groupId]) return false;
        l = self._find(l.groupId);
      }
      return true;
    });
  };
  P._topGroup = function (id) {
    var l = this._find(id);
    var guard = 0;
    while (l && l.groupId && guard++ < 16) {
      var g = this._find(l.groupId);
      if (!g) break;
      l = g;
    }
    return l ? l.id : id;
  };
  P._hidden = function (layer) {
    var guard = 0;
    var l = layer;
    while (l && guard++ < 16) {
      if (l.visible === false) return true;
      l = l.groupId ? this._find(l.groupId) : null;
    }
    return false;
  };
  P._locked = function (layer) {
    var guard = 0;
    var l = layer;
    while (l && guard++ < 16) {
      if (l.locked) return true;
      l = l.groupId ? this._find(l.groupId) : null;
    }
    return false;
  };
  P._opacity = function (layer) {
    var o = layer.opacity == null ? 1 : layer.opacity;
    var guard = 0;
    var l = layer.groupId ? this._find(layer.groupId) : null;
    while (l && guard++ < 16) {
      o *= l.opacity == null ? 1 : l.opacity;
      l = l.groupId ? this._find(l.groupId) : null;
    }
    return o;
  };

  P._watch = function (layer) {
    if (layer.type === 'image') this._scheduleImage(layer.id);
    if (layer.type === 'svg') this._scheduleSvg(layer.id);
    if (layer.type === 'text') this._ensureFont(layer);
  };
  P._ensureFont = function (layer) {
    if (!LE.fonts || typeof LE.fonts.load !== 'function') return;
    var key = [layer.font, layer.weight, layer.italic ? 1 : 0].join('|');
    if (this._fontAsked[key]) return;
    this._fontAsked[key] = 1;
    var self = this;
    LE.fonts.load(layer.font, layer.weight, !!layer.italic).then(function () {
      self._fontEpoch++;
      self._textCache = {};
      self._mark();
    }, function () {});
  };

  P._insert = function (src, index) {
    var layer = normalize(src, this, !!src.id);
    if (typeof index === 'number') this._doc.layers.splice(index, 0, layer);
    else this._doc.layers.push(layer);
    this._watch(layer);
    return layer;
  };

  P.add = function (layer) {
    this._before(null);
    var created = this._insert(layer || {});
    this._after();
    this.select([created.id]);
    return created.id;
  };

  P._patch = function (id, patch) {
    var layer = this._find(id);
    if (!layer || !patch) return null;
    var prevX = layer.x, prevY = layer.y, prevMask = layer.mask;
    assignInto(layer, patch);
    if (layer.autoColor && (patch.color !== undefined || patch.fill !== undefined) && patch.autoColor === undefined) delete layer.autoColor;   /* a colour was picked: it stays */
    if (patch.fx !== undefined || patch.layerMask !== undefined || patch.transform !== undefined || patch.retouch !== undefined || patch.maps !== undefined || patch.raw !== undefined || patch.gen !== undefined || (patch.mask && typeof patch.mask === 'object')) {
      var asMask = layer.mask && typeof layer.mask === 'object' ? layer.mask : null;
      if (asMask) { layer.layerMask = asMask; if (typeof prevMask === 'string') layer.mask = prevMask; else delete layer.mask; }
      expertOf(layer, layer);
      if (layer.type === 'image') this._scheduleImage(layer.id);
    }
    layer.opacity = clamp(num(layer.opacity, 1), 0, 1);
    layer.blend = blendOf(layer.blend);
    layer.w = Math.max(1, num(layer.w, 1));
    layer.h = Math.max(1, num(layer.h, 1));
    if (layer.type === 'group' && (patch.x != null || patch.y != null)) {
      var dx = layer.x - prevX, dy = layer.y - prevY;
      var self = this;
      this._direct(layer.id).forEach(function (m) { self._shiftTree(m, dx, dy); });
    }
    if (layer.type === 'text' && patch.tfx !== undefined) { var tf = tfxOf(layer.tfx); if (tf) layer.tfx = tf; else delete layer.tfx; }
    if (patch.anim !== undefined) { var an = patch.anim ? animOf(patch.anim) : null; if (an) layer.anim = an; else delete layer.anim; }   /* replaced whole, never merged */
    if (patch.link !== undefined) { var lk = linkOf(patch.link); if (lk) layer.link = lk; else delete layer.link; }   /* the same; a bad link is dropped */
    if (layer.type === 'image' && patch.maskPath != null) {
      var maskPath = sanitizeMaskPath(layer.maskPath);
      if (maskPath) layer.maskPath = maskPath;
      else delete layer.maskPath;
    }
    if (layer.type === 'image' && patch.maskCells != null) {
      var maskCells = sanitizeMaskCells(layer.maskCells);
      if (maskCells) layer.maskCells = maskCells;
      else delete layer.maskCells;
    }
    if (layer.type === 'image' && patch.slot != null) {
      var slot = slotOf(layer.slot);
      if (slot) layer.slot = slot;
      else delete layer.slot;
    }
    if (layer.type === 'image' && patch.cutout !== undefined) {
      var cut = cutoutOf(layer.cutout);
      if (cut) layer.cutout = cut;
      else delete layer.cutout;
    }
    if (layer.type === 'image' && patch.model3d !== undefined) {   /* 3D objects */
      var m3p = model3dOf(layer.model3d);
      if (m3p) layer.model3d = m3p; else delete layer.model3d;
    }
    if (layer.type === 'image' && patch.geomap !== undefined) {   /* maps */
      var gmp = geomapOf(layer.geomap);
      if (gmp) layer.geomap = gmp; else delete layer.geomap;
    }
    if (layer.type === 'image' && patch.art !== undefined) {   /* photo to art */
      var arp = artOf(layer.art);
      if (arp) layer.art = arp; else delete layer.art;
    }
    if (layer.type === 'image' && (patch.src != null || patch.crop || patch.adjust || patch.filter || patch.removeBg || patch.cutout !== undefined || patch.model3d !== undefined)) {
      this._scheduleImage(layer.id);
    }
    if (layer.type === 'svg' && (patch.assetId != null || patch.svg != null || patch.color != null || patch.strokeWidth != null || patch.w != null || patch.h != null)) {
      this._scheduleSvg(layer.id);
    }
    if (layer.type === 'text' && (patch.font || patch.weight != null || patch.italic != null)) this._ensureFont(layer);
    if (layer.type === 'shape' && patch.redact !== undefined) { var redact = redactOf(layer.redact); if (redact) layer.redact = redact; else delete layer.redact; }
    if (layer.type === 'shape' && patch.fill && patch.fill.type === 'pattern') layer.fill = patternFillOf(layer.fill);
    if ((layer.type === 'shape' || layer.type === 'text') && patch.fill && patch.fill.type === 'rich') layer.fill = richFillOf(layer.fill);
    if (layer.groupId) this._syncGroup(layer.groupId);
    return layer;
  };
  P.update = function (id, patch, opts) {
    if (this._pend) this._flushInput();
    var key = opts && opts.coalesce ? String(opts.coalesce) : null;
    this._before(key);
    this._patch(id, patch || {});
    this._after();
  };
  /* The page's animation settings (page.anim; null removes them). One undo step, or part of a gesture with opts.coalesce. */
  P.setPageAnim = function (a, opts) {
    var key = opts && opts.coalesce ? String(opts.coalesce) : null;
    if (!opts || opts.history !== false) this._before(key);
    var v = pageAnimOf(a);
    if (v) this._doc.anim = v; else delete this._doc.anim;
    if (!opts || opts.history !== false) this._after(); else this._live(function () {});
  };

  /* Black or white, whichever reads better on what is drawn inside this box under layer index `upTo` (all layers when
     left out). Used for new text with no colour of its own: near-black words on a dark photo cannot be seen. */
  P.inkAt = function (x, y, w, h, upTo) {
    var DARK = '#17131F';
    try {
      var c = document.createElement('canvas'), k, ctx;
      c.width = 48; c.height = 24;
      x = Math.max(0, x); y = Math.max(0, y);
      w = Math.max(8, Math.min(w, this._doc.width - x)); h = Math.max(8, Math.min(h, this._doc.height - y));
      k = Math.max(48 / w, 24 / h);
      ctx = c.getContext('2d', { willReadFrequently: true });
      ctx.setTransform(k, 0, 0, k, -(x + w / 2) * k + 24, -(y + h / 2) * k + 12);
      this._drawDocument(ctx, { preview: true, includeBackground: true, from: 0, to: upTo });
      var d = ctx.getImageData(0, 0, 48, 24).data, sum = 0, n = 0;
      for (var i = 0; i < d.length; i += 4) {
        if (d[i + 3] < 128) continue;
        var l = 0.2126 * Math.pow(d[i] / 255, 2.2) + 0.7152 * Math.pow(d[i + 1] / 255, 2.2) + 0.0722 * Math.pow(d[i + 2] / 255, 2.2);
        sum += l; n++;
      }
      if (!n) return DARK;
      sum /= n;
      return 1.05 / (sum + 0.05) > (sum + 0.05) / 0.058 ? '#FFFFFF' : DARK;
    } catch (e) { return DARK; }
  };
  /* Text that still has its automatic colour, after it moved: chosen again. The caller is inside an undo step already. */
  P._autoInk = function (ids) {
    var self = this, hit = false;
    ids.forEach(function (id) {
      var l = self._find(id);
      if (!l || l.type !== 'text' || !l.autoColor || l.background) return;
      var ink = self.inkAt(l.x, l.y, l.w, l.h, self._index(id));
      if (ink !== l.color) { l.color = ink; hit = true; }
    });
    return hit;
  };

  P._removeIds = function (ids, keepChildren) {
    var drop = {};
    var self = this;
    asIds(ids).forEach(function (id) {
      drop[id] = 1;
      if (!keepChildren) self._descendants(id, []).forEach(function (m) { drop[m.id] = 1; });
    });
    this._doc.layers = this._doc.layers.filter(function (l) { return !drop[l.id]; });
    this._sel = this._sel.filter(function (id) { return !drop[id]; });
    if (this._editing && drop[this._editing]) this._closeEdit();
  };
  P.remove = function (ids) {
    this._before(null);
    this._removeIds(ids);
    this._after();
    this._emitSelect();
  };

  P._spawn = function (list, offset) {
    var map = {};
    list.forEach(function (l) { map[l.id] = uid(); });
    var created = [];
    var self = this;
    list.forEach(function (src) {
      var copy = clone(src);
      copy.id = map[src.id];
      copy.groupId = copy.groupId && map[copy.groupId] ? map[copy.groupId] : null;
      copy.x = num(copy.x, 0) + offset;
      copy.y = num(copy.y, 0) + offset;
      created.push(self._insert(copy));
    });
    return created;
  };
  P._selectionTree = function (ids) {
    var self = this;
    var out = [];
    var seen = {};
    this._roots(asIds(ids)).forEach(function (id) {
      var l = self._find(id);
      if (!l || seen[l.id]) return;
      seen[l.id] = 1;
      out.push(JSON.parse(JSON.stringify(l)));
      if (l.type === 'group') {
        self._descendants(l.id, []).forEach(function (m) {
          if (!seen[m.id]) { seen[m.id] = 1; out.push(JSON.parse(JSON.stringify(m))); }
        });
      }
    });
    /* Keep the document's own order, so a copied group record sits after its children just like the original. */
    var pos = {};
    this._doc.layers.forEach(function (l, i) { pos[l.id] = i; });
    var first = {};
    out.forEach(function (l, i) { first[l.id] = i; });
    out.sort(function (x, y) {
      var px = pos[x.id] != null ? pos[x.id] : 1e9 + first[x.id];
      var py = pos[y.id] != null ? pos[y.id] : 1e9 + first[y.id];
      return px - py;
    });
    return out;
  };
  P.duplicate = function (ids, opts) {
    var list = this._selectionTree(ids && asIds(ids).length ? ids : this._sel);
    if (!list.length) return [];
    this._before(null);
    var created = this._spawn(list, opts && opts.offset != null ? opts.offset : 24);
    this._after();
    var roots = created.filter(function (l) { return !l.groupId; }).map(function (l) { return l.id; });
    this.select(roots);
    return roots;
  };

  P.select = function (ids) {
    if (this._pend) this._flushInput();
    var self = this;
    var next = [];
    asIds(ids).forEach(function (id) {
      if (self._find(id) && next.indexOf(id) < 0) next.push(id);
    });
    this._sel = next;
    this._layout();
    this._emitSelect();
  };
  P.selection = function () { if (this._pend) this._flushInput(); return this._sel.slice(); };
  P._emitSelect = function () {
    this._emit('select', { ids: this._sel.slice(), rect: this._selectionRect() });
  };

  P.order = function (id, how) {
    var i = this._index(id);
    if (i < 0) return;
    this._before(null);
    var arr = this._doc.layers;
    var item = arr.splice(i, 1)[0];
    if (how === 'front') arr.push(item);
    else if (how === 'back') arr.unshift(item);
    else if (how === 'forward') arr.splice(Math.min(arr.length, i + 1), 0, item);
    else if (how === 'backward') arr.splice(Math.max(0, i - 1), 0, item);
    else if (typeof how === 'number') arr.splice(clamp(how, 0, arr.length), 0, item);
    else arr.splice(i, 0, item);
    this._after();
  };

  P._union = function (ids) {
    var minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    var self = this;
    asIds(ids).forEach(function (id) {
      var l = self._find(id);
      if (!l) return;
      var list = l.type === 'group' ? self._descendants(l.id, []) : [l];
      if (!list.length && l.type === 'group') list = [l];
      list.forEach(function (layer) {
        if (layer.type === 'group') return;
        var b = layerAabb(layer);
        minX = Math.min(minX, b.x); minY = Math.min(minY, b.y);
        maxX = Math.max(maxX, b.x + b.w); maxY = Math.max(maxY, b.y + b.h);
      });
    });
    if (!isFinite(minX)) return { x: 0, y: 0, w: 1, h: 1 };
    return { x: minX, y: minY, w: Math.max(1, maxX - minX), h: Math.max(1, maxY - minY) };
  };
  P._syncGroup = function (gid) {
    var g = this._find(gid);
    if (!g || g.type !== 'group') return;
    var kids = this._direct(gid);
    if (!kids.length) return;
    var b = this._union(kids.map(function (k) { return k.id; }));
    g.x = b.x; g.y = b.y; g.w = b.w; g.h = b.h;
    if (g.groupId) this._syncGroup(g.groupId);
  };

  P.align = function (ids, edge, relativeTo) {
    ids = asIds(ids);
    if (!ids.length) ids = this._sel.slice();
    var roots = this._roots(ids);
    if (!roots.length) return;
    var box = relativeTo === 'page' || (relativeTo !== 'selection' && roots.length < 2 && relativeTo !== 'selection')
      ? { x: 0, y: 0, w: this._doc.width, h: this._doc.height }
      : this._union(roots);
    if (relativeTo === 'page') box = { x: 0, y: 0, w: this._doc.width, h: this._doc.height };
    this._before(null);
    var self = this;
    roots.forEach(function (id) {
      var l = self._find(id);
      if (!l) return;
      var b = l.type === 'group' ? { x: l.x, y: l.y, w: l.w, h: l.h } : layerAabb(l);
      var dx = 0, dy = 0;
      if (edge === 'left') dx = box.x - b.x;
      else if (edge === 'center') dx = (box.x + box.w / 2) - (b.x + b.w / 2);
      else if (edge === 'right') dx = (box.x + box.w) - (b.x + b.w);
      else if (edge === 'top') dy = box.y - b.y;
      else if (edge === 'middle') dy = (box.y + box.h / 2) - (b.y + b.h / 2);
      else if (edge === 'bottom') dy = (box.y + box.h) - (b.y + b.h);
      self._shiftTree(l, dx, dy);
    });
    roots.forEach(function (id) {
      var l = self._find(id);
      if (l && l.groupId) self._syncGroup(l.groupId);
    });
    this._after();
  };

  P.distribute = function (ids, axis) {
    ids = asIds(ids);
    if (!ids.length) ids = this._sel.slice();
    var roots = this._roots(ids).map(this._find, this).filter(Boolean);
    if (roots.length < 3) return;
    this._before(null);
    var vertical = axis === 'v';
    roots.sort(function (a, b) { return vertical ? a.y - b.y : a.x - b.x; });
    var first = roots[0], last = roots[roots.length - 1];
    var span = vertical ? (last.y + last.h) - first.y : (last.x + last.w) - first.x;
    var size = 0;
    roots.forEach(function (l) { size += vertical ? l.h : l.w; });
    var gap = (span - size) / (roots.length - 1);
    var cursor = vertical ? first.y : first.x;
    var self = this;
    roots.forEach(function (l, i) {
      if (i === 0) { cursor += (vertical ? l.h : l.w) + gap; return; }
      if (i === roots.length - 1) return;
      var delta = cursor - (vertical ? l.y : l.x);
      self._shiftTree(l, vertical ? 0 : delta, vertical ? delta : 0);
      cursor += (vertical ? l.h : l.w) + gap;
    });
    this._after();
  };

  P.group = function (ids) {
    ids = asIds(ids);
    if (!ids.length) ids = this._sel.slice();
    var roots = this._roots(ids);
    if (roots.length < 2) return null;
    this._before(null);
    var b = this._union(roots);
    var g = this._insert({ type: 'group', name: 'Group', x: b.x, y: b.y, w: b.w, h: b.h });
    var self = this;
    roots.forEach(function (id) {
      var l = self._find(id);
      if (l) l.groupId = g.id;
    });
    this._after();
    this.select([g.id]);
    return g.id;
  };
  P.ungroup = function (id) {
    var g = this._find(id);
    if (!g || g.type !== 'group') {
      var leaf = g;
      if (leaf && leaf.groupId) g = this._find(leaf.groupId);
    }
    if (!g || g.type !== 'group') return;
    this._before(null);
    var parent = g.groupId || null;
    var kids = this._direct(g.id);
    kids.forEach(function (k) { k.groupId = parent; });
    this._removeIds([g.id], true);
    this._after();
    this.select(kids.map(function (k) { return k.id; }));
  };
  P.lock = function (id, locked) {
    var layer = this._find(id);
    if (!layer) return;
    this._before(null);
    layer.locked = !!locked;
    this._after();
  };

  /* opts.coalesce: one undo step per gesture key; opts.history === false: live change with no undo step. */
  P.setBackground = function (bg, opts) {
    var next = clone(bg || { type: 'color', color: '#ffffff' });
    var self = this;
    if (opts && opts.history === false) { this._live(function () { self._doc.background = next; }); return; }
    this._before(opts && opts.coalesce ? String(opts.coalesce) : null);
    this._doc.background = next;
    this._after();
  };
  P.background = function () { return clone(this._doc.background || { type: 'color', color: '#ffffff' }); };
  /* Background edit mode: ghost of the photo outside the page; peek hides the layers while dragging. */
  P.editBackground = function (state) {
    this._bgEdit = state ? { peek: !!(state && state.peek) } : null;
    this._mark();
  };
  P.pageRect = function () { return this._rectToScreen({ x: 0, y: 0, w: this._doc.width, h: this._doc.height }); };
  P.view = function () { if (this._pend) this._flushInput(); return { zoom: this._zoom, panX: this._panX, panY: this._panY }; };
  P.setView = function (zoom, panX, panY) {
    this._zoom = clamp(num(zoom, this._zoom), 0.05, 8);
    this._panX = num(panX, this._panX);
    this._panY = num(panY, this._panY);
    this._mark();
    this._layout();
    this._emit('zoom', { zoom: this._zoom, panX: this._panX, panY: this._panY });
  };
  /* Natural size of the background photo after its crop, and where it sits on the page (document units). */
  P.backgroundInfo = function () {
    var bg = this._doc.background;
    if (!bgPhoto(bg)) return null;
    var node = assetNode(this._assets[bg.src]);
    if (!node) return null;
    var s = bgSpec(bg);
    var iw = node.naturalWidth || node.width, ih = node.naturalHeight || node.height;
    var sw = Math.max(1, iw * s.crop.w), sh = Math.max(1, ih * s.crop.h);
    var p = bgPlace(s, this._doc.width, this._doc.height, sw, sh);
    return { width: iw, height: ih, sw: sw, sh: sh, page: { w: this._doc.width, h: this._doc.height }, spec: s, place: p };
  };
  P.resizePage = function (w, h, opts) {
    w = Math.max(1, num(w, this._doc.width));
    h = Math.max(1, num(h, this._doc.height));
    this._before(null);
    var sx = w / this._doc.width, sy = h / this._doc.height;
    this._doc.width = w;
    this._doc.height = h;
    if (opts && opts.scaleContent) {
      this._doc.layers.forEach(function (l) {
        l.x *= sx; l.y *= sy; l.w *= sx; l.h *= sy;
        if (l.type === 'text') l.size = Math.max(1, l.size * ((Math.abs(sx) + Math.abs(sy)) / 2));
        if (l.type === 'path') {
          l.points.forEach(function (p) { p[0] *= sx; p[1] *= sy; });
          l.width *= (Math.abs(sx) + Math.abs(sy)) / 2;
        }
      });
    }
    this._after();
    this.fit();
  };

  P.setTool = function (tool) {
    tool = tool || 'select';
    if (this._crop && tool !== 'crop') this._applyCrop();
    if (this._editing && tool !== 'text') this._commitEdit(false);
    this._tool = tool;
    var family = tool.indexOf('shape:') === 0 ? 'shape' : tool;
    this.el.setAttribute('data-tool', family);
    this._emit('tool', { tool: tool });
    this._layout();
  };
  P.tool = function () { return this._tool; };

  P.addAsset = function (key, value) {
    var rec = { key: key };
    var self = this;
    if (value && typeof value.getContext === 'function') {
      rec.canvas = value;
      rec.ready = Promise.resolve(rec);
    } else if (value && value.tagName === 'IMG') {
      rec.image = value;
      rec.ready = value.complete ? Promise.resolve(rec) : new Promise(function (res, rej) {
        value.onload = function () { res(rec); };
        value.onerror = function () { rej(new Error('Could not read that image.')); };
      });
    } else if (typeof Blob !== 'undefined' && value instanceof Blob && value.type && !/^image\//.test(value.type)) {
      rec.blob = value;   /* a data asset (LUT text and the like): kept as it is, never decoded as a picture */
      rec.ready = Promise.resolve(rec);
    } else if (typeof Blob !== 'undefined' && value instanceof Blob) {
      rec.url = URL.createObjectURL(value);
      rec.ready = new Promise(function (res, rej) {
        var img = new Image();
        img.onload = function () { rec.image = img; self._mark(); res(rec); };
        img.onerror = function () { rej(new Error('Could not read that image.')); };
        img.src = rec.url;
      });
    } else {
      rec.ready = Promise.resolve(rec);
    }
    if (this._assets[key] && this._assets[key].url) URL.revokeObjectURL(this._assets[key].url);
    this._assets[key] = rec;
    this._mark();
    return key;
  };

  /* Forget a stored picture: its record, its object URL and the drawn copies made from it. For a picture no layer and
     no undo step uses any more (ask historyUses first); a layer that still names it draws as a missing picture. */
  P.removeAsset = function (key) {
    var rec = this._assets[key], self = this, head = JSON.stringify(key);
    if (!rec) return false;
    if (rec.url) { try { URL.revokeObjectURL(rec.url); } catch (e) {} }
    this._dropCanvas(rec._prev);
    rec._prev = rec._prevJob = null;
    delete this._assets[key];
    Object.keys(this._imageCache || {}).forEach(function (id) {
      var c = self._imageCache[id];
      if (c && typeof c.key === 'string' && c.key.indexOf(head) === 1) { self._dropCanvas(c.canvas); delete self._imageCache[id]; }
    });
    this._mark();
    return true;
  };
  /* True when an undo or redo step (or the step being recorded) still names this picture. */
  P.historyUses = function (key) {
    var h = this._hist, q = JSON.stringify(key);
    function has(x) { return typeof x === 'string' ? x.indexOf(q) >= 0 : x != null && JSON.stringify(x).indexOf(q) >= 0; }
    return h.undo.some(has) || h.redo.some(has) || has(h.base);
  };

  P._imageBucket = function (layer) {
    var mul = this._level() === 'high' ? 2 : this._level() === 'mid' ? 1.5 : 1;
    var target = Math.max(64, Math.min(this._previewMax(), Math.ceil(Math.max(layer.w, layer.h) * mul)));
    return Math.ceil(target / 128) * 128;
  };
  P._imageKey = function (layer) {
    return JSON.stringify([layer.src, layer.crop, layer.adjust, layer.filter, layer.removeBg, layer.cutout || null, this._level(), this._imageBucket(layer), LE.fxBoot ? LE.fxBoot.key(layer) : 0, LE.threeBoot ? LE.threeBoot.key(layer) : 0]);
  };
  P._dropCanvas = function (canvas) {
    if (!canvas || typeof canvas.getContext !== 'function') return;
    try { canvas.width = 1; canvas.height = 1; } catch (e) {}
  };
  P._clearBitmaps = function () {
    var self = this;
    Object.keys(this._imageCache || {}).forEach(function (k) {
      if (self._imageCache[k]) self._dropCanvas(self._imageCache[k].canvas);
    });
    this._imageCache = {};
    this._svgCache = {};
    this._textCache = {};
    this._dropBg();
  };
  P._scheduleImage = function (id) {
    var job = this._jobs[id] || (this._jobs[id] = { token: 0, busy: false, again: false, frame: 0 });
    job.token++;
    job.again = true;
    if (job.frame) return;
    var self = this;
    job.frame = requestAnimationFrame(function () {
      job.frame = 0;
      self._pumpImage(id);
    });
  };
  P._pumpImage = function (id) {
    var job = this._jobs[id];
    var layer = this._filled(this._find(id));
    if (!job || !layer || layer.type !== 'image') return;
    if (!job.again || job.busy) return;
    job.again = false;
    job.busy = true;
    var token = job.token;
    var key = this._imageKey(layer);
    var target = Math.max(64, Math.min(this._previewMax(), Math.ceil(Math.max(layer.w, layer.h) * (this._level() === 'high' ? 2 : this._level() === 'mid' ? 1.5 : 1))));
    var self = this;
    this._processImage(layer, target, true).then(function (canvas) {
      job.busy = false;
      if (self._dead || job.token !== token) {
        if (job.token !== token) { job.again = true; self._pumpImage(id); }
        return;
      }
      var prev = self._imageCache[id];
      if (prev && prev.canvas && prev.canvas !== canvas) self._dropCanvas(prev.canvas);
      self._imageCache[id] = { key: key, canvas: canvas };
      self._mark();
      if (job.again) self._pumpImage(id);
    }, function () {
      job.busy = false;
      if (job.token === token) self._imageCache[id] = { key: key, canvas: null };
      if (job.again) self._pumpImage(id);
    });
  };
  P._processImage = function (layer, targetMax, preview) {
    var rec = this._assets[layer.src];
    var self = this;
    if (!rec && !layer.model3d) return Promise.resolve(null);
    /* Expert data: LE.fx makes the bitmap, calling back here with _fxRaw for the legacy part. */
    if (!layer._fxRaw && LE.fxBoot && LE.fxBoot.needs(layer)) return LE.fxBoot.layer(this, layer, targetMax, preview);
    var m3 = layer.model3d && LE.threeBoot ? LE.threeBoot.render(layer, targetMax, preview) : null;   /* 3D objects: the model, drawn to size */
    var cut = layer.cutout && layer.cutout.enabled !== false ? layer.cutout : null;
    var mrec = cut ? this._assets[cut.asset] : null;
    return Promise.all([rec ? rec.ready : null, mrec ? Promise.resolve(mrec.ready).catch(function () { return null; }) : null, m3]).then(function (got) {
      /* Preview of a big original: its one shrink to preview size is done off the main thread (LE.fitAsync), then kept. */
      var src0 = got[2] || (rec && assetCanvas(rec));
      var pm0 = preview && src0 && rec && LE.fit && LE.fitAsync ? self._previewMax() : 0;
      if (!pm0 || !(Math.max(src0.width, src0.height) > targetMax) || !(Math.max(src0.width, src0.height) > pm0 * 1.5 && targetMax <= pm0) || (rec._prev && rec._prevFor === src0)) return got;
      if (!rec._prevJob || rec._prevJobFor !== src0) {
        rec._prevJobFor = src0;
        rec._prevJob = LE.fitAsync(src0, pm0).then(function (c) {
          if (rec._prevJobFor === src0) { rec._prev = c; rec._prevFor = src0; rec._prevJob = null; }
        }, function () { if (rec._prevJobFor === src0) rec._prevJob = null; });
      }
      return rec._prevJob.then(function () { return got; });
    }).then(function (got) {
      var src = got[2] || (rec && assetCanvas(rec));
      if (!src) return null;
      var base = src;
      if (LE.fit && Math.max(src.width, src.height) > targetMax) {
        /* Preview only: shrink a big original once to preview size and reuse it, so a zoom or resize does not re-scale 48 MP each time. */
        var pm = preview ? self._previewMax() : 0;
        if (preview && LE.fit && Math.max(src.width, src.height) > pm * 1.5 && targetMax <= pm) {
          if (!rec._prev || rec._prevFor !== src) { rec._prev = LE.fit(src, pm); rec._prevFor = src; }
          base = Math.max(rec._prev.width, rec._prev.height) > targetMax ? LE.fit(rec._prev, targetMax) : cloneCanvas(rec._prev);
        } else base = LE.fit(src, targetMax);
      }
      var rt = layer._fxRaw && layer.retouch ? assetCanvas(self._assets[layer.retouch.asset]) : null;
      if (rt) { if (base === src) base = cloneCanvas(base); base.getContext('2d').drawImage(rt, 0, 0, base.width, base.height); }   /* retouch overlay */
      /* Cut-out first, so crop, adjust, filters and the outline all see the subject on transparency. */
      if (cut && mrec) base = cutoutApply(base, mrec, cut.feather * base.width * ((layer.crop && layer.crop.w) || 1) / Math.max(1, layer.w));
      function finish(c) { return cut && cut.outline && c ? cutoutOutline(c, cut.outline.width * c.width / Math.max(1, layer.w), cut.outline.color) : c; }
      var steps = imageSteps(layer, preview && self._level() === 'low');
      if (!steps.length || !LE.applySteps) return finish(base === src ? cloneCanvas(base) : base);
      var tier = (LE.device && LE.device.tier) ? LE.device.tier() : 'desktop';
      return LE.applySteps(base, steps, { tier: tier }).then(function (res) { return finish(res.canvas); });
    }, function () { return null; });
  };
  /* The mask asset as a canvas whose alpha is the mask. An opaque greyscale mask (white = keep) is read by luminance. */
  function cutoutAlpha(mrec) {
    var m = assetCanvas(mrec);
    if (!m || !m.width) return null;
    if (mrec._cutOf === m && mrec._cutAlpha) return mrec._cutAlpha;
    var w = m.width, h = m.height, d = m.getContext('2d').getImageData(0, 0, w, h).data, opaque = true, i;
    for (i = 3; i < d.length; i += 4) if (d[i] < 255) { opaque = false; break; }
    var out = m;
    if (opaque) {
      out = document.createElement('canvas');
      out.width = w; out.height = h;
      var oc = out.getContext('2d'), img = oc.createImageData(w, h), o = img.data;
      for (i = 0; i < d.length; i += 4) { o[i] = o[i + 1] = o[i + 2] = 255; o[i + 3] = Math.round(0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]); }
      oc.putImageData(img, 0, 0);
    }
    mrec._cutOf = m;
    mrec._cutAlpha = out;
    return out;
  }
  function cutoutApply(base, mrec, feather) {
    var mask = cutoutAlpha(mrec);
    if (!mask) return base;
    var c = document.createElement('canvas');
    c.width = base.width; c.height = base.height;
    var ctx = c.getContext('2d');
    ctx.drawImage(base, 0, 0);
    ctx.globalCompositeOperation = 'destination-in';
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    if (feather >= 0.5 && filterBlur()) {
      ctx.filter = 'blur(' + (feather / 2).toFixed(2) + 'px)';
      ctx.drawImage(mask, 0, 0, c.width, c.height);
      ctx.filter = 'none';
    } else if (feather >= 0.5) {
      var k = Math.max(1, Math.round(feather)), sm = document.createElement('canvas');
      sm.width = Math.max(1, Math.round(c.width / k)); sm.height = Math.max(1, Math.round(c.height / k));
      sm.getContext('2d').drawImage(mask, 0, 0, sm.width, sm.height);
      ctx.drawImage(sm, 0, 0, c.width, c.height);
    } else ctx.drawImage(mask, 0, 0, c.width, c.height);
    return c;
  }
  /* Sticker outline: a solid band of `width` px around everything at least half opaque (chamfer distance transform). */
  function cutoutOutline(canvas, width, color) {
    if (!(width >= 0.5)) return canvas;
    var w = canvas.width, h = canvas.height, n = w * h, x, y, i;
    var d = canvas.getContext('2d').getImageData(0, 0, w, h).data;
    var dist = new Float32Array(n), BIG = 1e7, D = Math.SQRT2;
    for (i = 0; i < n; i++) dist[i] = d[i * 4 + 3] >= 128 ? 0 : BIG;
    for (y = 0; y < h; y++) for (x = 0; x < w; x++) {
      i = y * w + x;
      var v = dist[i];
      if (!v) continue;
      if (x > 0 && dist[i - 1] + 1 < v) v = dist[i - 1] + 1;
      if (y > 0) {
        if (dist[i - w] + 1 < v) v = dist[i - w] + 1;
        if (x > 0 && dist[i - w - 1] + D < v) v = dist[i - w - 1] + D;
        if (x < w - 1 && dist[i - w + 1] + D < v) v = dist[i - w + 1] + D;
      }
      dist[i] = v;
    }
    for (y = h - 1; y >= 0; y--) for (x = w - 1; x >= 0; x--) {
      i = y * w + x;
      var u = dist[i];
      if (!u) continue;
      if (x < w - 1 && dist[i + 1] + 1 < u) u = dist[i + 1] + 1;
      if (y < h - 1) {
        if (dist[i + w] + 1 < u) u = dist[i + w] + 1;
        if (x < w - 1 && dist[i + w + 1] + D < u) u = dist[i + w + 1] + D;
        if (x > 0 && dist[i + w - 1] + D < u) u = dist[i + w - 1] + D;
      }
      dist[i] = u;
    }
    var out = document.createElement('canvas');
    out.width = w; out.height = h;
    var octx = out.getContext('2d');
    octx.fillStyle = color || '#ffffff';
    octx.fillRect(0, 0, 1, 1);
    var rgb = octx.getImageData(0, 0, 1, 1).data;
    var band = octx.createImageData(w, h), b = band.data;
    for (i = 0; i < n; i++) {
      var a = width + 0.5 - dist[i];
      if (a <= 0) continue;
      var j = i * 4;
      b[j] = rgb[0]; b[j + 1] = rgb[1]; b[j + 2] = rgb[2]; b[j + 3] = a >= 1 ? rgb[3] : Math.round(a * rgb[3]);
    }
    octx.putImageData(band, 0, 0);
    octx.drawImage(canvas, 0, 0);
    return out;
  }

  P._svgMarkup = function (layer) {
    var raw = '';
    var fromAsset = false;
    /* A withicons layer's own markup carries its palette and colour (the asset id alone would draw the style's defaults). */
    if (layer.assetId && LE.assets && typeof LE.assets.svg === 'function' && !(layer.svg && /^withicons:/.test(layer.assetId))) {
      try {
        raw = LE.assets.svg(layer.assetId, { color: layer.color || undefined, strokeWidth: layer.strokeWidth == null ? undefined : layer.strokeWidth }) || '';
        fromAsset = !!raw;
      } catch (e) { raw = ''; }
    }
    if (!raw) raw = layer.svg || '';
    if (!fromAsset && layer.color) raw = tintSvg(raw, layer.color);
    return sanitizeSvg(raw);
  };
  P._scheduleSvg = function (id) {
    var self = this;
    var job = this._jobs['svg:' + id] || (this._jobs['svg:' + id] = { token: 0 });
    job.token++;
    var token = job.token;
    requestAnimationFrame(function () {
      if (job.token !== token || self._dead) return;
      var layer = self._filled(self._find(id));
      if (!layer) return;
      self._rasterSvg(layer, 2).then(function (img) {
        if (job.token !== token || self._dead) return;
        self._svgCache[id] = { key: self._svgKey(layer, 2), image: img };
        self._mark();
      });
    });
  };
  P._svgKey = function (layer, mul) {
    var edge = Math.max(layer.w, layer.h);
    var bucket = Math.max(64, Math.min(2048, Math.ceil(edge * mul / 64) * 64));
    return [layer.assetId, layer.color, layer.strokeWidth, hash32(layer.svg || ''), bucket, Math.round(layer.w), Math.round(layer.h)].join('|');
  };
  P._rasterSvg = function (layer, mul) {
    var edge = Math.max(layer.w, layer.h, 1);
    var size = Math.max(64, Math.min(2048, Math.ceil(edge * mul / 64) * 64));
    var rw = Math.max(1, Math.round(layer.w / edge * size));
    var rh = Math.max(1, Math.round(layer.h / edge * size));
    var markup = prepSvg(this._svgMarkup(layer), rw, rh);
    if (!markup) return Promise.resolve(null);
    return new Promise(function (resolve) {
      var blob = new Blob([markup], { type: 'image/svg+xml;charset=utf-8' });
      var url = URL.createObjectURL(blob);
      var img = new Image();
      img.onload = function () { URL.revokeObjectURL(url); resolve(img); };
      img.onerror = function () { URL.revokeObjectURL(url); resolve(null); };
      img.src = url;
    });
  };

  P._prepareFonts = function () {
    var jobs = [];
    this._doc.layers.forEach(function (l) {
      if (l.type === 'text' && LE.fonts && LE.fonts.load) {
        try { jobs.push(Promise.resolve(LE.fonts.load(l.font, l.weight, !!l.italic))['catch'](function () {})); }
        catch (e) { /* ignore */ }
      }
    });
    return Promise.all(jobs);
  };
  P._prepareBitmaps = function (scale) {
    var self = this;
    var bitmaps = {};
    var jobs = this._doc.layers.map(function (layer) {
      layer = self._filled(layer);   /* template fields: the filled-in copy (le-variables.js) */
      if (!layer) return null;
      if (layer.type === 'image') {
        var rec = self._assets[layer.src];
        return Promise.resolve(rec && rec.ready).then(function () {
          var canvas = rec && assetCanvas(rec);
          var edge = canvas ? Math.max(canvas.width, canvas.height) : 256;
          var need = Math.ceil(Math.max(layer.w, layer.h) * scale);
          var target = Math.min(8192, Math.max(need, Math.min(edge, 8192)));
          return self._processImage(layer, target, false).then(function (bmp) { bitmaps[layer.id] = bmp; });
        }, function () { bitmaps[layer.id] = null; });
      }
      if (layer.type === 'svg') {
        return self._rasterSvg(layer, Math.max(2, scale)).then(function (img) { bitmaps[layer.id] = img; });
      }
      return null;
    });
    jobs.push(this._prepareBg(scale).then(function (pic) { if (pic) bitmaps[BG_KEY] = pic; }));
    if (LE.fxBoot) jobs.push(LE.fxBoot.prepare(this));
    jobs.push(LE.motifBoot.prepare(this));
    var gd = this._doc, gj = JSON.stringify(gd);
    if (/"mode":"(blur|pixelate)"/.test(gj)) jobs.push(redactLoad().catch(function () {}));
    if (/"curve":-?[1-9]/.test(gj)) jobs.push(part('le-text-arc.js', 0, LE.paintArc).catch(function () {}));
    if (/"tfx":\{|"curve":-?[1-9]/.test(gj)) jobs.push(part('le-text-fx.js', 0, LE.paintTextFx).catch(function () {}));
    if (/"shape":"pathline"|"mode":"(pencil|calligraphy)"/.test(gj)) jobs.push(part('le-lines.js', 0, LE.lines).catch(function () {}));
    if (/"kind":"rich"/.test(gj)) jobs.push(LE.gradBoot.load().then(function (G) { return G.prepareDoc(gd, scale); }, function () {}));
    return Promise.all(jobs).then(function () { return bitmaps; });
  };

  /* The layer as drawn: with the page's values filled in when it has template fields (docs/VARIABLES.md). */
  P._filled = function (layer) {
    var vals = this._varPreview || this._doc.values;
    if (!layer || !vals || !varTouch(layer)) return layer;
    if (LE.variables && LE.variables.fillLayer) return LE.variables.fillLayer(this, layer, vals);
    LE.varBoot.ready(this);
    return null;   /* drawn as soon as the filler arrives, so a {{field}} never flashes */
  };
  P.render = function (scale, opts) {
    if (this._pend) this._flushInput();
    opts = opts || {};
    scale = num(scale, 1);
    if (!(scale > 0)) scale = 1;
    var w = Math.max(1, Math.round(this._doc.width * scale));
    var h = Math.max(1, Math.round(this._doc.height * scale));
    var maxEdge = 16384;
    var tierNow = (LE.device && LE.device.tier) ? LE.device.tier() : 'desktop';
    var maxArea = tierNow === 'desktop' ? 120000000 : tierNow === 'modern' ? 48000000 : 17000000;
    if (w > maxEdge || h > maxEdge || w * h > maxArea) {
      var fit = Math.min(maxEdge / w, maxEdge / h, Math.sqrt(maxArea / (w * h)));
      w = Math.max(1, Math.round(w * fit));
      h = Math.max(1, Math.round(h * fit));
      scale *= fit;
    }
    var self = this;
    var fill = LE.varBoot.needs(this._doc) ? LE.varBoot.ready(this).then(function (V) { return V && V.prepare ? V.prepare(self) : null; }, function () {}) : null;
    return Promise.resolve(fill).then(function () { return self._prepareFonts(); }).then(function () {
      return self._prepareBitmaps(scale);
    }).then(function (bitmaps) {
      var c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      var ctx = c.getContext('2d');
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
      self._drawDocument(ctx, {
        preview: false,
        includeBackground: opts.includeBackground !== false,
        bitmaps: bitmaps
      });
      return c;
    });
  };

  P.exportLayer = function (id, scale) {
    var layer = this._find(id);
    scale = num(scale, 1);
    if (!(scale > 0)) scale = 1;
    if (!layer || layer.type === 'group') return Promise.resolve(null);
    var self = this;
    return this._prepareFonts().then(function () {
      return self._prepareBitmaps(scale);
    }).then(function (bitmaps) {
      var lw = Math.max(1, Math.round(layer.w * scale));
      var lh = Math.max(1, Math.round(layer.h * scale));
      if (lw > 8192 || lh > 8192 || lw * lh > 16000000) {
        var fitL = Math.min(8192 / lw, 8192 / lh, Math.sqrt(16000000 / (lw * lh)));
        lw = Math.max(1, Math.round(lw * fitL));
        lh = Math.max(1, Math.round(lh * fitL));
        scale *= fitL;
      }
      var c = document.createElement('canvas');
      c.width = lw;
      c.height = lh;
      var ctx = c.getContext('2d');
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
      var lo = { preview: false, bitmaps: bitmaps, local: true };
      if (!(LE.fxBoot && LE.fxBoot.local(self, ctx, layer, lo))) self._drawLayer(ctx, layer, lo);   /* draw-time effects of a non-photo layer */
      return c;
    });
  };

  /* While holdTo is moving the held frame, the scene's view is already the one of release (reads and pointer input agree
     with it), but the frame and the handles are still those of the view that was drawn, under a transform: they are drawn
     and placed with that view. */
  P._asDrawn = function (fn) {
    var h = this._held, f = h && h.from;
    if (!f || h.swap) return fn.call(this);
    var z = this._zoom, x = this._panX, y = this._panY;
    h.swap = true;
    this._zoom = f.zoom; this._panX = f.panX; this._panY = f.panY;
    try { return fn.call(this); } finally {
      h.swap = false;
      /* a view set from inside (none is, today) would be kept */
      if (this._zoom === f.zoom && this._panX === f.panX && this._panY === f.panY) { this._zoom = z; this._panX = x; this._panY = y; }
    }
  };
  P._draw = function () { return this._asDrawn(this._drawFrame); };
  P._drawFrame = function () {
    if (!this._held && (this._vw == null || !this._ro)) this._measure();
    var cssW = this._vw, cssH = this._vh;
    if (!(cssW >= 2) || !(cssH >= 2)) return;
    var dpr = Math.min(global.devicePixelRatio || 1, this._dprCap());
    var bw = cssW * dpr, bh = cssH * dpr;
    var maxEdge = Math.max(bw, bh);
    var cap = this._previewMax();
    if (maxEdge > cap) {
      var s = cap / maxEdge;
      bw *= s; bh *= s; dpr *= s;
    }
    var canvas = this._canvas;
    var pw = Math.max(1, Math.round(bw)), ph = Math.max(1, Math.round(bh));
    var level = this._level();
    /* This frame is the view as it is now: a zoom or pan preview (CSS transform on the canvas) ends here. What the preview
       showed is kept over the new frame for a moment and fades out (_fadeFrom), so the sharp frame arrives without a pop. */
    if (this._pv) {
      if (!this._fadeFrom(pw, ph, dpr, level)) this._fadeEnd();
      this._pv = false; canvas.style.transform = ''; canvas.style.willChange = '';
      var bk = this._bk;
      if (bk && bk.on) { bk.on = false; bk.c.style.visibility = 'hidden'; }
      if (bk && level === 'low' && !this._viewOn) this._pvDrop();
    }
    if (this._bk && this._bk.hole) this._bkMend();   /* while the canvas still holds the frame that is being replaced */
    if (canvas.width !== pw || canvas.height !== ph) {
      canvas.width = pw;
      canvas.height = ph;
    }
    /* The stylesheet sizes the canvas to its box (100%, important). The size is written here, important, at the moment the
       frame for that size is drawn: between a change of the host's size and this draw the last frame keeps its own size, so
       it is never stretched or squashed. */
    if (!this._held && this._cssKey !== cssW + 'x' + cssH) {
      this._cssKey = cssW + 'x' + cssH;
      canvas.style.setProperty('width', cssW + 'px', 'important');
      canvas.style.setProperty('height', cssH + 'px', 'important');
    }
    this._dpr = dpr;
    this._seq = (this._seq || 0) + 1;
    var ctx = this._ctx;
    this._dz = this._zoom; this._dpx = this._panX; this._dpy = this._panY;
    /* Plain smoothing while the view is moving (the frame is at the view's full resolution all the same); the frame at
       rest is drawn at the tier's quality. */
    this._drewLow = !!this._viewOn && level !== 'low';
    var q = this._viewOn || level === 'low' ? 'low' : level === 'mid' ? 'medium' : 'high';
    if (this._viewOn) this._viewTimed();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = q;
    var span = this._gcSpan();
    if (span && this._drawSplit(ctx, span, level, q)) return;
    this._drawUnder(ctx, level);
    this._drawDocument(ctx, { preview: true, includeBackground: true });
    this._drawOver(ctx);
  };

  /* Layer caches for a move, resize or rotate. The layers under the moving ones (with the workspace, the page shadow and the
     background) are drawn once into one bitmap, the layers over them (with the page outline) into another; a frame is then
     bitmap, moving layers, bitmap. A layer over the moving ones that reads what is under it (a blend mode, a blur or
     pixelate redaction, an Expert effect, a clip) is drawn with the moving ones, every frame. Anything else that marks
     the scene makes the caches stale. The frame after the gesture is a whole redraw. */
  P._gcSpan = function () {
    var g = this._gesture;
    if (!g || !(g.type === 'move' || g.type === 'resize' || g.type === 'rotate' || g.type === 'objpinch')) return null;
    if (this._crop || this._bgEdit || this._viewOn || (this._gc && this._gc.off === g)) return null;
    var layers = this._doc.layers, moving = {}, self = this, i, n = layers.length;
    this._sel.forEach(function (id) {
      moving[id] = 1;
      var l = self._find(id);
      if (l && l.type === 'group') self._descendants(id, []).forEach(function (m) { moving[m.id] = 1; });
    });
    var a = -1, b = -1;
    for (i = 0; i < n; i++) if (moving[layers[i].id] && layers[i].type !== 'group') { if (a < 0) a = i; b = i; }
    if (a < 0) return null;
    for (i = n - 1; i > b; i--) {
      var l = layers[i];
      if (blendOf(l.blend) !== 'source-over' || l.redact || l.clip || l.type === 'adjust' || (LE.fxBoot && LE.fxBoot.needs(l))) { b = i; break; }
    }
    return { a: a, b: b, n: n };
  };
  P._drawSplit = function (ctx, span, level, q) {
    var canvas = this._canvas, g = this._gesture, d = this._dpr;
    var gc = this._gc || (this._gc = {});
    if (gc.g !== g) { gc.g = g; gc.builds = 0; gc.frames = 0; }
    gc.frames++;
    var key = [canvas.width, canvas.height, d, this._zoom, this._panX, this._panY, level, q, span.a, span.b, span.n, this._workspace, this._fontEpoch, this._doc.width, this._doc.height].join('|');
    var top = span.b < span.n - 1;
    if (gc.key !== key || this._gcStale || !gc.below) {
      /* The caches pay only if they last: when something keeps redrawing the rest (a paint that marks the scene, a zoom
         during the drag), this gesture goes back to whole redraws. Two builds are free, then one in eight frames. */
      if (gc.builds >= 2 && gc.builds * 8 > gc.frames) { gc.off = g; return false; }
      gc.builds++;
      this._gcStale = false;
      if (this._gcT) { clearTimeout(this._gcT); this._gcT = 0; }
      var B = gc.below || (gc.below = this._gcCanvas(gc));
      if (B.width !== canvas.width || B.height !== canvas.height) { B.width = canvas.width; B.height = canvas.height; }
      var bx = B.getContext('2d');
      bx.imageSmoothingEnabled = true;
      bx.imageSmoothingQuality = q;
      this._drawUnder(bx, level);
      this._drawDocument(bx, { preview: true, includeBackground: true, from: 0, to: span.a });
      if (top) {
        var A = gc.above || (gc.above = this._gcCanvas(gc));
        if (A.width !== canvas.width || A.height !== canvas.height) { A.width = canvas.width; A.height = canvas.height; }
        var ax = A.getContext('2d');
        ax.setTransform(1, 0, 0, 1, 0, 0);
        ax.clearRect(0, 0, A.width, A.height);
        ax.imageSmoothingEnabled = true;
        ax.imageSmoothingQuality = q;
        ax.setTransform(d * this._zoom, 0, 0, d * this._zoom, this._panX * d, this._panY * d);
        this._drawDocument(ax, { preview: true, includeBackground: false, from: span.b + 1 });
        this._drawOver(ax);
      }
      gc.key = key;
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);   /* a cleared canvas: the copy below is exact, and nothing older is kept */
    ctx.drawImage(gc.below, 0, 0);
    ctx.setTransform(d * this._zoom, 0, 0, d * this._zoom, this._panX * d, this._panY * d);
    this._drawDocument(ctx, { preview: true, includeBackground: false, from: span.a, to: span.b + 1 });
    if (top) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(gc.above, 0, 0);
    } else this._drawOver(ctx);
    gc.used = true;
    return true;
  };
  /* A cache canvas sits in the scene element, not shown: canvas text takes its letter spacing and text rendering from the
     element's CSS, and a canvas outside the document would set words a little differently from the view. */
  P._gcCanvas = function (gc) {
    if (!gc.box) {
      gc.box = document.createElement('div');
      gc.box.className = 'le-gc';
      gc.box.setAttribute('aria-hidden', 'true');
      gc.box.style.display = 'none';
      this.el.appendChild(gc.box);
    }
    return gc.box.appendChild(document.createElement('canvas'));
  };
  /* The caches are two bitmaps the size of the view: given back at once on the low tier, a little later elsewhere. */
  P._gcDrop = function () {
    if (this._gcT) { clearTimeout(this._gcT); this._gcT = 0; }
    var gc = this._gc;
    if (!gc) return;
    this._gc = null;
    [gc.below, gc.above].forEach(function (c) { if (c) { try { c.width = 0; c.height = 0; } catch (e) { /* ignore */ } } });
    if (gc.box && gc.box.parentNode) gc.box.parentNode.removeChild(gc.box);
  };
  P._gcRest = function () {
    var gc = this._gc, self = this;
    if (!gc) return;
    if (gc.used) { gc.used = false; this._mark(); }
    gc.off = gc.g = null;
    if (this._level() === 'low') { this._gcDrop(); return; }
    if (this._gcT) clearTimeout(this._gcT);
    this._gcT = setTimeout(function () { self._gcT = 0; if (!self._gesture) self._gcDrop(); }, 8000);
  };

  /* Zoom and pan by wheel, pinch or drag: the last frame is moved and scaled by a CSS transform on the canvas (no drawing),
     the page is drawn again when the gesture rests for 120 ms, and about every 150 ms while it goes on (less often when a
     draw is slow). Two more canvases, both moved by transform and opacity only:
     - canvas.le-back, under the view: a small picture of the whole page, shown where the last frame does not reach, so
       zooming out or panning shows the page at once and not only the part that was on screen (_bkBuild);
     - canvas.le-fade, over the view: what the preview showed, fading out over the sharp frame that replaces it (_fadeFrom).
     Both are given back like the gesture caches (_pvDrop). */
  P._viewMoved = function () {
    var self = this, now = global.performance && performance.now ? performance.now() : Date.now();
    if (this._dz == null || this._paused || this._dirty || this._held) { this._markView(); return; }
    if (!this._viewOn) { this._viewOn = true; this._viewAt = now; if (this._pvT) { clearTimeout(this._pvT); this._pvT = 0; } }
    if (this._viewT) clearTimeout(this._viewT);
    this._viewT = setTimeout(function () { self._viewT = 0; self._viewRest(); }, 120);
    var k = this._zoom / this._dz, x = this._panX - k * this._dpx, y = this._panY - k * this._dpy;
    var st = this._canvas.style, t = 'translate(' + x + 'px,' + y + 'px) scale(' + k + ')';
    if (!this._pv) { this._pv = true; st.transformOrigin = '0 0'; st.willChange = 'transform'; }
    st.transform = t;
    if (this._fd && this._fd.a) this._fd.c.style.transform = t;   /* a fade still running is in the frame's own space: it goes with it */
    this._bkShow();
    /* Time for a sharp frame. The preview above is set first all the same: a redraw asked for from inside a frame comes a
       frame later, and the handles and the working overlay (pin) are already at the new view. */
    if (now - this._viewAt > Math.max(150, 8 * (this._viewCost || 0))) { this._viewAt = now; this._markView(); }
  };
  P._viewRest = function () {
    var self = this;
    if (this._viewT) { clearTimeout(this._viewT); this._viewT = 0; }
    if (!this._viewOn) return;
    this._viewOn = false;
    if (this._pv || this._drewLow) this._markView();
    if (this._pvT) clearTimeout(this._pvT);
    this._pvT = setTimeout(function () { self._pvT = 0; if (!self._viewOn) self._pvDrop(); }, 8000);
  };
  /* Is a part of the page outside the frame that is on screen? Only then is there anything the frame cannot show. */
  P._bkNeed = function () {
    var z = this._dz, d = this._doc;
    return this._dpx < -0.5 || this._dpy < -0.5 || this._dpx + d.width * z > this._vw + 0.5 || this._dpy + d.height * z > this._vh + 0.5;
  };
  /* The whole page with some workspace around it (48 px or more, for its shadow), drawn small: never more pixels than the
     view has, and at most 1.2 MP (0.8 on the middle tier, 0.4 on the low one). Drawn when a zoom or pan first needs it and
     kept until the document changes; one draw of the page, at a fraction of the view's resolution. */
  P._bkBuild = function () {
    var d = this._doc, level = this._level(), bk = this._bk || (this._bk = {}), c = bk.c;
    var z = this._dz, m = Math.max(48, Math.round(Math.max(d.width, d.height) * z * 0.04)), cw = d.width * z + m * 2, ch = d.height * z + m * 2;
    var cap = Math.min(this._canvas.width * this._canvas.height, level === 'low' ? 4e5 : level === 'mid' ? 8e5 : 12e5);
    var r = Math.min(this._dpr, Math.sqrt(cap / (cw * ch)));
    if (!c) {
      c = bk.c = document.createElement('canvas');
      c.className = 'le-back';
      c.setAttribute('aria-hidden', 'true');
      this.el.insertBefore(c, this._canvas);   /* under the view; in the scene, so its text is set like the view's */
    }
    var w = Math.max(1, Math.round(cw * r)), h = Math.max(1, Math.round(ch * r));
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    c.style.width = cw + 'px'; c.style.height = ch + 'px';
    var x = c.getContext('2d'), keep = [this._dpr, this._zoom, this._panX, this._panY];
    x.imageSmoothingEnabled = true;
    x.imageSmoothingQuality = 'low';
    this._bkStale = false;   /* before the draw: a draw that marks the scene (a picture still loading) leaves it stale */
    bk.seq = this._seq; bk.z = z; bk.m = m; bk.r = r; bk.hole = null; bk.dead = false; bk.on = false;
    /* The page lands at m, m at z * r bitmap pixels a unit. The page's shadow is set in bitmap pixels over the zoom
       (_drawUnder), so zoom and pixel ratio are shared out to make it as wide, on screen, as the frame's own. */
    var dp = keep[0] || 1;
    this._zoom = z * dp / r; this._dpr = r * r / dp; this._panX = m * dp / r; this._panY = m * dp / r;
    try {
      this._drawUnder(x, level);
      this._drawDocument(x, { preview: true, includeBackground: true });
      this._drawOver(x);
    } finally { this._dpr = keep[0]; this._zoom = keep[1]; this._panX = keep[2]; this._panY = keep[3]; }
    c.style.visibility = 'hidden';
  };
  P._bkShow = function () {
    var bk = this._bk;
    if (!this._bkNeed()) { if (bk && bk.on) { bk.on = false; bk.c.style.visibility = 'hidden'; } return; }
    /* stale and a frame was drawn since: the document changed. (Stale with no frame since is a page that marks itself.) */
    if (!bk || !bk.c || bk.dead || (this._bkStale && bk.seq !== this._seq)) { this._bkBuild(); bk = this._bk; }
    var st = bk.c.style, k = this._zoom / bk.z;
    if (!bk.hole) this._bkCut();
    st.transform = 'translate(' + (this._panX - k * bk.m) + 'px,' + (this._panY - k * bk.m) + 'px) scale(' + k + ')';
    if (!bk.on) { bk.on = true; st.visibility = 'visible'; }
  };
  /* The frame's box is cut out of the picture, in the picture's own bitmap (whole pixels, one frame pixel inside the box so
     no seam shows): under the frame nothing translucent, the page's shadow, is seen twice, and the compositor has no clip
     to apply. When that frame is replaced the cut is mended from it (_bkMend), so the picture stays whole for the next. */
  P._bkCut = function () {
    var bk = this._bk, c = bk.c, f = bk.z / this._dz * bk.r, d = this._dpr;
    var ax = (bk.m - this._dpx * bk.z / this._dz) * bk.r, ay = (bk.m - this._dpy * bk.z / this._dz) * bk.r;
    var x0 = Math.max(0, Math.ceil(ax + f)), y0 = Math.max(0, Math.ceil(ay + f));
    var x1 = Math.min(c.width, Math.floor(ax + (this._vw - 1) * f)), y1 = Math.min(c.height, Math.floor(ay + (this._vh - 1) * f));
    var x = c.getContext('2d');
    x.setTransform(1, 0, 0, 1, 0, 0);
    if (!(x1 > x0) || !(y1 > y0)) { bk.hole = [0, 0, 0, 0]; return; }
    x.clearRect(x0, y0, x1 - x0, y1 - y0);
    /* the same box in the frame's bitmap, for mending */
    bk.hole = [x0, y0, x1 - x0, y1 - y0, (x0 - ax) / f * d, (y0 - ay) / f * d, (x1 - x0) / f * d, (y1 - y0) / f * d];
  };
  P._bkMend = function () {
    var bk = this._bk, o = bk.hole;
    bk.hole = null;
    if (this._bkStale) { bk.dead = true; return; }   /* the document changed: the picture is drawn again when next needed */
    if (!o[2]) return;
    var x = bk.c.getContext('2d');
    x.setTransform(1, 0, 0, 1, 0, 0);
    x.imageSmoothingEnabled = true;
    x.imageSmoothingQuality = 'low';
    try { x.drawImage(this._canvas, o[4], o[5], o[6], o[7], o[0], o[1], o[2], o[3]); } catch (e) { bk.dead = true; }
  };
  /* The page as the preview shows it now (the last frame under its transform, the small picture around it), copied into
     canvas.le-fade in the new frame's own pixels and faded out over the new frame in 120 ms. Only the page is copied: it
     is opaque on these tiers (white under the document), so the fade never shows anything twice. Not on the low tier, not
     under reduced motion, not for a pan that showed nothing scaled, and not for the redraws while the view is still moving
     (they come about every 150 ms, so each replaces a picture that is hardly scaled, and a copy and a fade at each would
     cost frames): the fade is for the frame at rest. Returns whether a fade began. */
  var CALM = global.matchMedia ? global.matchMedia('(prefers-reduced-motion: reduce)') : null;
  P._fadeFrom = function (pw, ph, dpr, level) {
    var canvas = this._canvas, bk = this._bk, d = this._doc, self = this;
    var k = this._zoom / this._dz, back = !!(bk && bk.on);
    if (level === 'low' || this._paused || this._held || !canvas.animate || (CALM && CALM.matches) || document.hidden) return false;
    if (Math.abs(k - 1) < 0.004 && !back) return false;
    if (this._viewOn) return false;
    if (!canvas.width || !this._vw) return false;
    var fd = this._fd || (this._fd = {}), c = fd.c;
    if (!c) {
      c = fd.c = document.createElement('canvas');
      c.className = 'le-fade';
      c.setAttribute('aria-hidden', 'true');
      this.el.insertBefore(c, this._overlay);   /* over the view, under the handles */
    }
    if (fd.a) { fd.a.onfinish = null; try { fd.a.cancel(); } catch (e) { /* gone */ } }
    if (c.width !== pw || c.height !== ph) { c.width = pw; c.height = ph; }
    var x = c.getContext('2d');
    x.setTransform(1, 0, 0, 1, 0, 0);
    x.clearRect(0, 0, pw, ph);
    x.save();
    x.beginPath();
    x.rect(this._panX * dpr, this._panY * dpr, d.width * this._zoom * dpr, d.height * this._zoom * dpr);
    x.clip();
    x.imageSmoothingEnabled = true;
    x.imageSmoothingQuality = 'low';
    if (back) {
      var kb = this._zoom / bk.z, bw = parseFloat(bk.c.style.width), bh = parseFloat(bk.c.style.height);
      x.drawImage(bk.c, (this._panX - kb * bk.m) * dpr, (this._panY - kb * bk.m) * dpr, bw * kb * dpr, bh * kb * dpr);
    }
    x.drawImage(canvas, (this._panX - k * this._dpx) * dpr, (this._panY - k * this._dpy) * dpr, this._vw * k * dpr, this._vh * k * dpr);
    x.restore();
    var st = c.style;
    st.width = this._vw + 'px'; st.height = this._vh + 'px';
    st.transform = '';
    st.display = 'block';
    try { fd.a = c.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 120, easing: 'linear' }); } catch (e2) { fd.a = null; }
    if (!fd.a) { st.display = ''; return false; }
    fd.a.onfinish = function () { if (self._fd === fd) self._fadeEnd(); };
    return true;
  };
  P._fadeEnd = function () {
    var fd = this._fd;
    if (!fd || !fd.c) return;
    if (fd.a) { fd.a.onfinish = null; try { fd.a.cancel(); } catch (e) { /* gone */ } fd.a = null; }
    fd.c.style.display = '';
    fd.c.style.transform = '';
  };
  /* The preview's two bitmaps are given back: at once on the low tier, 8 s after the view rests elsewhere, when the tab is
     hidden, when the scene is paused or destroyed. */
  P._pvDrop = function () {
    var bk = this._bk, fd = this._fd;
    this._bk = this._fd = null;
    if (fd && fd.a) { fd.a.onfinish = null; try { fd.a.cancel(); } catch (e) { /* gone */ } }
    [bk && bk.c, fd && fd.c].forEach(function (c) {
      if (!c) return;
      try { c.width = 0; c.height = 0; } catch (e) { /* ignore */ }
      if (c.parentNode) c.parentNode.removeChild(c);
    });
  };
  /* What a redraw costs while the view moves (to the next frame, so the browser's own part counts): slow pages redraw less often. */
  P._viewTimed = function () {
    var self = this, t0 = performance.now();
    requestAnimationFrame(function (t) { self._viewCost = Math.max(0, t - t0 - 17); });
  };
  /* A view change from the wheel: applied to the screen once per frame (the first at once), listeners told then. */
  P._viewSoon = function (sel) {
    if (sel) this._viewSel = true;
    if (this._viewRaf) { this._viewPend = true; return; }
    var self = this;
    this._viewRaf = requestAnimationFrame(function () {
      self._viewRaf = 0;
      if (self._viewPend && !self._dead) self._viewSoon();
    });
    this._viewApply();
  };
  P._viewApply = function () {
    var sel = this._viewSel;
    this._viewSel = this._viewPend = false;
    this._viewMoved();
    this._layout();
    this._emit('zoom', { zoom: this._zoom, panX: this._panX, panY: this._panY });
    if (sel && this._sel.length) this._emitSelect();
  };

  /* Under the page: the workspace, the ghosts of background and crop editing, the page's shadow. */
  P._drawUnder = function (ctx, level) {
    var canvas = ctx.canvas, dpr = this._dpr;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = this._workspace;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(dpr * this._zoom, 0, 0, dpr * this._zoom, this._panX * dpr, this._panY * dpr);
    if (this._bgEdit) this._drawBgGhost(ctx);
    /* Cropping: the whole photo, faint, also where it runs past the page (the page covers it, and it is drawn again in order inside). */
    var cropping = this._crop && this._find(this._crop.id);
    if (cropping) this._drawCropGhost(ctx, cropping);
    if (level !== 'low') {
      ctx.save();
      ctx.shadowColor = 'rgba(23,19,31,.20)';
      ctx.shadowBlur = 28 / this._zoom;
      ctx.shadowOffsetY = 12 / this._zoom;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, this._doc.width, this._doc.height);
      ctx.restore();
    }
  };
  /* Over the page: its outline, carousel slide lines, the background editing frame. */
  P._drawOver = function (ctx) {
    ctx.save();
    ctx.shadowColor = 'transparent';
    ctx.strokeStyle = 'rgba(23,19,31,.16)';
    ctx.lineWidth = 1 / this._zoom;
    ctx.strokeRect(0, 0, this._doc.width, this._doc.height);
    var car = this._doc.carousel;
    if (car && car.slides > 1) {
      ctx.strokeStyle = 'rgba(88,132,248,.9)';
      ctx.lineWidth = 1.5 / this._zoom;
      ctx.setLineDash([6 / this._zoom, 5 / this._zoom]);
      for (var si = 1; si < car.slides; si++) {
        ctx.beginPath(); ctx.moveTo(car.slideWidth * si, 0); ctx.lineTo(car.slideWidth * si, this._doc.height); ctx.stroke();
      }
    }
    ctx.restore();
    if (this._bgEdit) this._drawBgFrame(ctx);
  };

  P._drawDocument = function (ctx, opts) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, this._doc.width, this._doc.height);
    ctx.clip();
    if (opts.includeBackground !== false) this._drawBackground(ctx, opts);
    var self = this;
    var from = opts.from || 0, to = opts.to == null ? this._doc.layers.length : opts.to;   /* a part of the stack, for the gesture caches */
    this._doc.layers.forEach(function (layer, li) {
      if (li < from || li >= to) return;
      if (opts.preview && self._bgEdit && self._bgEdit.peek) return;
      if (opts.preview && self._crop && self._crop.id === layer.id) self._drawCropGhost(ctx, layer);
      layer = self._filled(layer);   /* template fields: the filled-in copy, or null while hidden (le-variables.js) */
      if (!layer) return;
      if (LE.fxBoot && LE.fxBoot.draw(self, ctx, layer, opts)) return;   /* expert layers drawn by LE.fx */
      self._drawLayer(ctx, layer, opts);
    });
    ctx.restore();
  };

  P._drawBackground = function (ctx, opts) {
    var bg = this._doc.background || { type: 'color', color: '#ffffff' };
    var w = this._doc.width, h = this._doc.height;
    if (bg.spec && bg.spec.kind === 'rich') {
      if (LE.grad) { LE.grad.paint(ctx, bg.spec, w, h, { scene: this, slot: 'page' }); return; }
      LE.gradBoot.load(this);
    }
    if (bg.type === 'gradient') {
      ctx.fillStyle = makeFill(ctx, {
        type: bg.kind === 'radial' ? 'radial' : 'linear',
        colors: bg.colors || ['#ffffff', '#E7E5EB'],
        angle: bg.angle || 0,
        color: bg.color
      }, w, h) || '#ffffff';
      ctx.fillRect(0, 0, w, h);
      return;
    }
    if (bg.type === 'image') {
      ctx.fillStyle = bg.color || '#ffffff';
      ctx.fillRect(0, 0, w, h);
      this._paintBgPhoto(ctx, bg, opts || {});
      return;
    }
    this._dropBg();
    var none = /^(transparent|rgba\(\s*0\s*,\s*0\s*,\s*0\s*,\s*0\s*\))$/.test(String(bg.color || ''));
    if (opts && opts.preview && (none || (this.seeThrough && this.seeThrough()))) {   /* on screen only: a file never holds the checkerboard */
      var z = Math.max(0.02, this._zoom || 1), q = document.createElement('canvas'), qx;
      q.width = q.height = 20; qx = q.getContext('2d');
      qx.fillStyle = '#fff'; qx.fillRect(0, 0, 20, 20); qx.fillStyle = '#E4E4EA'; qx.fillRect(0, 0, 10, 10); qx.fillRect(10, 10, 10, 10);
      ctx.save(); ctx.fillStyle = ctx.createPattern(q, 'repeat'); ctx.scale(1 / z, 1 / z); ctx.fillRect(0, 0, w * z, h * z); ctx.restore();
      return;
    }
    ctx.fillStyle = bg.color || '#ffffff';
    ctx.fillRect(0, 0, w, h);
    if (bg.spec && bg.spec.kind === 'motif') LE.motifBoot.paint(this, ctx, bg.spec, w, h, { export: !!(opts && opts.bitmaps), noBg: !bg.spec.bg2 });
  };

  /* ---------- Photo backgrounds ----------
     doc.background = { type:'image', src, color, fit:'cover'|'contain'|'fill'|'tile', crop:{x,y,w,h}, x, y, scale,
     rotation, flipX, flipY, opacity, blur, dim:{color,amount}, adjust:{...}, filter:{name,intensity}, tile:{size,gap} }.
     crop/adjust/filter go through the same pipeline as image layers; every other field is applied when drawing. */
  var BG_KEY = '\u0000background';
  var BG_FITS = { cover: 1, contain: 1, fill: 1, tile: 1 };
  function bgPhoto(bg) { return !!(bg && bg.type === 'image' && bg.src); }
  function bgSpec(bg) {
    bg = bg || {};
    var crop = bg.crop || {};
    var dim = bg.dim && typeof bg.dim === 'object' ? bg.dim : null;
    var tile = bg.tile && typeof bg.tile === 'object' ? bg.tile : {};
    var cx = clamp(num(crop.x, 0), 0, 0.999), cy = clamp(num(crop.y, 0), 0, 0.999);
    return {
      fit: BG_FITS[bg.fit] ? bg.fit : 'cover',
      crop: { x: cx, y: cy, w: clamp(num(crop.w, 1), 0.001, 1 - cx), h: clamp(num(crop.h, 1), 0.001, 1 - cy) },
      x: clamp(num(bg.x, 0), -10, 10),
      y: clamp(num(bg.y, 0), -10, 10),
      scale: clamp(num(bg.scale, 1), 0.05, 50),
      rotation: num(bg.rotation, 0),
      flipX: !!bg.flipX,
      flipY: !!bg.flipY,
      opacity: clamp(num(bg.opacity, 1), 0, 1),
      blur: clamp(num(bg.blur, 0), 0, 250),
      dim: dim ? { color: safePaint(dim.color) || '#000000', amount: clamp(num(dim.amount, 0), 0, 1) } : null,
      tile: { size: clamp(num(tile.size, 0.25), 0.02, 4), gap: clamp(num(tile.gap, 0), 0, 1) }
    };
  }
  function bgLook(bg, s) {
    return { src: bg.src, crop: s.crop, adjust: bg.adjust || {}, filter: bg.filter && bg.filter.name ? bg.filter : null, removeBg: null };
  }
  /* Where the photo (sw × sh after crop) lands on a W × H page: centre, page-axis scale, rotation. */
  function bgPlace(s, W, H, sw, sh) {
    var rad = (s.rotation || 0) * Math.PI / 180;
    var c = Math.abs(Math.cos(rad)), n = Math.abs(Math.sin(rad));
    if (c < 1e-9) c = 0;
    if (n < 1e-9) n = 0;
    var ew = sw * c + sh * n, eh = sw * n + sh * c;
    var kx, ky;
    if (s.fit === 'fill') { kx = W / ew; ky = H / eh; }
    else if (s.fit === 'tile') { kx = ky = s.tile.size * W / ew; }
    else if (s.fit === 'contain') { kx = ky = Math.min(W / ew, H / eh); }
    else { kx = ky = Math.max((W * c + H * n) / sw, (W * n + H * c) / sh); }
    if (s.fit !== 'tile') { kx *= s.scale; ky *= s.scale; }
    return { cx: W / 2 + s.x * W, cy: H / 2 + s.y * H, kx: kx, ky: ky, rad: rad, dw: ew * kx, dh: eh * ky };
  }
  function bgDrawOne(ctx, pic, s, p) {
    ctx.save();
    ctx.translate(p.cx, p.cy);
    ctx.scale(p.kx, p.ky);
    ctx.rotate(p.rad);
    if (s.flipX || s.flipY) ctx.scale(s.flipX ? -1 : 1, s.flipY ? -1 : 1);
    ctx.drawImage(pic.img, pic.sx, pic.sy, pic.sw, pic.sh, -pic.nw / 2, -pic.nh / 2, pic.nw, pic.nh);
    ctx.restore();
  }
  function bgTileCanvas(pic, s, p, W, res) {
    var gap = s.tile.gap * W;
    var cw = p.dw + gap, ch = p.dh + gap;
    var k = Math.max(0.05, res);
    if (Math.max(cw, ch) * k > 4096) k = 4096 / Math.max(cw, ch);
    var t = document.createElement('canvas');
    t.width = Math.max(1, Math.round(cw * k));
    t.height = Math.max(1, Math.round(ch * k));
    var x = t.getContext('2d');
    x.imageSmoothingEnabled = true;
    x.imageSmoothingQuality = 'high';
    x.scale(t.width / cw, t.height / ch);
    bgDrawOne(x, pic, s, { cx: cw / 2, cy: ch / 2, kx: p.kx, ky: p.ky, rad: p.rad });
    return { canvas: t, cw: cw, ch: ch };
  }
  function bgDrawTiles(ctx, tile, p, W, H) {
    var ox = p.cx - tile.cw / 2, oy = p.cy - tile.ch / 2;
    var pat = ctx.createPattern(tile.canvas, 'repeat');
    if (pat && typeof pat.setTransform === 'function' && typeof DOMMatrix === 'function') {
      pat.setTransform(new DOMMatrix([tile.cw / tile.canvas.width, 0, 0, tile.ch / tile.canvas.height, ox, oy]));
      ctx.fillStyle = pat;
      ctx.fillRect(0, 0, W, H);
      return;
    }
    var x0 = ox - Math.ceil(ox / tile.cw) * tile.cw, y0 = oy - Math.ceil(oy / tile.ch) * tile.ch;
    for (var y = y0; y < H; y += tile.ch) for (var x = x0; x < W; x += tile.cw) ctx.drawImage(tile.canvas, x, y, tile.cw, tile.ch);
  }
  var canFilter = null;
  function filterBlur() {
    if (canFilter == null) {
      try { var t = document.createElement('canvas').getContext('2d'); t.filter = 'blur(2px)'; canFilter = t.filter === 'blur(2px)'; }
      catch (e) { canFilter = false; }
    }
    return canFilter;
  }
  function ctxScale(ctx) {
    try { var m = ctx.getTransform(); return Math.hypot(m.a, m.b) || 1; } catch (e) { return 1; }
  }
  function blank2d(w, h) {
    var c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w));
    c.height = Math.max(1, Math.round(h));
    return c;
  }

  P._dropBg = function () {
    var c = this._bgc;
    if (!c) return;
    var self = this;
    ['src', 'blur', 'tile'].forEach(function (k) { if (c[k] && c[k].canvas) self._dropCanvas(c[k].canvas); });
    this._bgc = {};
  };
  P._dropBgPart = function (k) {
    var c = this._bgc;
    if (!c || !c[k]) return;
    if (c[k].canvas) this._dropCanvas(c[k].canvas);
    c[k] = null;
  };
  P._bgRaw = function (bg, s) {
    var node = assetNode(this._assets[bg.src]);
    if (!node) return null;
    var iw = node.naturalWidth || node.width, ih = node.naturalHeight || node.height;
    if (!iw || !ih) return null;
    var sw = Math.max(1, iw * s.crop.w), sh = Math.max(1, ih * s.crop.h);
    return { img: node, sx: iw * s.crop.x, sy: ih * s.crop.y, sw: sw, sh: sh, nw: sw, nh: sh, id: 'raw|' + bg.src + '|' + JSON.stringify(s.crop) };
  };
  function bgProcessed(canvas, raw, id) {
    return { img: canvas, sx: 0, sy: 0, sw: canvas.width, sh: canvas.height, nw: raw ? raw.nw : canvas.width, nh: raw ? raw.nh : canvas.height, id: id };
  }
  /* The photo to draw: the raw asset when there is nothing to process, else the processed bitmap (cached, made off-frame). */
  P._bgPic = function (bg, s, opts) {
    if (opts && opts.bitmaps && opts.bitmaps[BG_KEY]) return opts.bitmaps[BG_KEY];
    var raw = this._bgRaw(bg, s);
    if (!raw) return null;
    var look = bgLook(bg, s);
    if (!imageSteps(look, false).length) { this._dropBgPart('src'); return raw; }
    var mul = this._level() === 'high' ? 2 : this._level() === 'mid' ? 1.5 : 1;
    var p = bgPlace(s, this._doc.width, this._doc.height, raw.sw, raw.sh);
    var need = Math.max(64, Math.min(this._previewMax(), Math.ceil(Math.max(p.dw, p.dh) * mul)));
    var target = Math.ceil(need / 128) * 128;
    var key = JSON.stringify([bg.src, s.crop, look.adjust, look.filter, this._level(), target]);
    var c = this._bgc || (this._bgc = {});
    if (!c.src || c.src.key !== key) this._scheduleBg(key, look, target);
    if (c.src && c.src.canvas) return bgProcessed(c.src.canvas, raw, 'p|' + c.src.key);
    return raw;
  };
  P._scheduleBg = function (key, look, target) {
    var job = this._bgJob || (this._bgJob = { busy: null, want: null });
    if (job.busy === key || (job.want && job.want.key === key)) return;
    job.want = { key: key, look: look, target: target };
    if (!job.busy) this._pumpBg();
  };
  P._pumpBg = function () {
    var job = this._bgJob;
    var want = job && job.want;
    if (!want) return;
    job.want = null;
    job.busy = want.key;
    var self = this;
    function next() { job.busy = null; if (job.want && !self._dead) self._pumpBg(); }
    this._processImage(want.look, want.target, true).then(function (canvas) {
      if (self._dead) return;
      var c = self._bgc || (self._bgc = {});
      if (c.src && c.src.canvas && c.src.canvas !== canvas) self._dropCanvas(c.src.canvas);
      c.src = { key: want.key, canvas: canvas };
      self._mark();
      next();
    }, function () {
      var c = self._bgc || (self._bgc = {});
      c.src = { key: want.key, canvas: null };
      next();
    });
  };
  /* Export: process the photo at output resolution. */
  P._prepareBg = function (scale) {
    var bg = this._doc.background;
    if (!bgPhoto(bg)) return Promise.resolve(null);
    var rec = this._assets[bg.src];
    var self = this;
    return Promise.resolve(rec && rec.ready).then(function () {
      var s = bgSpec(bg);
      var raw = self._bgRaw(bg, s);
      if (!raw) return null;
      var look = bgLook(bg, s);
      if (!imageSteps(look, false).length) return raw;
      var p = bgPlace(s, self._doc.width, self._doc.height, raw.sw, raw.sh);
      var need = Math.ceil(Math.max(p.dw, p.dh) * scale);
      var target = Math.min(8192, Math.max(need, Math.min(Math.max(raw.sw, raw.sh), 8192)));
      return self._processImage(look, target, false).then(function (canvas) {
        return canvas ? bgProcessed(canvas, raw, 'export') : raw;
      });
    }, function () { return null; });
  };
  /* Sharp photo at full opacity: one placed image, or a tiled fill. */
  P._bgSharp = function (ctx, pic, s, W, H, res, cache) {
    var p = bgPlace(s, W, H, pic.nw, pic.nh);
    if (s.fit !== 'tile') { bgDrawOne(ctx, pic, s, p); return; }
    var tile;
    if (cache) {
      var bucket = Math.pow(2, clamp(Math.round(Math.log(Math.max(res, 0.01)) / Math.LN2 * 2) / 2, -3, 1.5));
      var key = JSON.stringify([pic.id, s.tile, s.rotation, s.flipX, s.flipY, W, bucket]);
      if (!cache.tile || cache.tile.key !== key) {
        if (cache.tile && cache.tile.canvas) this._dropCanvas(cache.tile.canvas);
        var made = bgTileCanvas(pic, s, p, W, bucket);
        cache.tile = { key: key, canvas: made.canvas, cw: made.cw, ch: made.ch };
      }
      tile = cache.tile;
    } else tile = bgTileCanvas(pic, s, p, W, res);
    bgDrawTiles(ctx, tile, p, W, H);
    if (!cache) this._dropCanvas(tile.canvas);
  };
  /* Blurred photo as a page-sized bitmap at r pixels per document unit. */
  P._bgBlurred = function (pic, s, W, H, r, cache) {
    var cw = Math.max(1, Math.round(W * r)), ch = Math.max(1, Math.round(H * r));
    var br = s.blur * r;
    var pad = Math.ceil(br * 2.5);
    var sharp = blank2d(cw + pad * 2, ch + pad * 2);
    var x = sharp.getContext('2d');
    x.imageSmoothingEnabled = true;
    x.imageSmoothingQuality = 'high';
    x.translate(pad, pad);
    x.scale(r, r);
    if (s.fit === 'cover') {
      x.save();
      x.translate(W / 2, H / 2);
      x.scale((W + pad * 2 / r) / W, (H + pad * 2 / r) / H);
      x.translate(-W / 2, -H / 2);
      this._bgSharp(x, pic, s, W, H, r, null);
      x.restore();
    }
    this._bgSharp(x, pic, s, W, H, r, cache);
    var out = blank2d(cw, ch);
    var o = out.getContext('2d');
    o.imageSmoothingEnabled = true;
    o.imageSmoothingQuality = 'high';
    if (filterBlur()) {
      o.filter = 'blur(' + br + 'px)';
      o.drawImage(sharp, -pad, -pad);
      o.filter = 'none';
    } else {
      var f = Math.max(1, br / 2);
      var small = blank2d(sharp.width / f, sharp.height / f);
      var sx = small.getContext('2d');
      sx.imageSmoothingEnabled = true;
      sx.drawImage(sharp, 0, 0, small.width, small.height);
      o.drawImage(small, pad / f, pad / f, cw / f, ch / f, 0, 0, cw, ch);
      this._dropCanvas(small);
    }
    this._dropCanvas(sharp);
    return out;
  };
  P._paintBgPhoto = function (ctx, bg, opts) {
    var s = bgSpec(bg);
    var pic = this._bgPic(bg, s, opts);
    if (!pic) return;
    var W = this._doc.width, H = this._doc.height;
    var preview = !opts.bitmaps;
    var cache = preview ? (this._bgc || (this._bgc = {})) : null;
    var res = ctxScale(ctx);
    if (preview && !s.blur) this._dropBgPart('blur');
    if (preview && s.fit !== 'tile') this._dropBgPart('tile');
    ctx.save();
    ctx.globalAlpha = ctx.globalAlpha * s.opacity;
    if (s.blur > 0) {
      var comp;
      if (preview) {
        var r = Math.min(1, Math.min(this._previewMax(), 1600) / Math.max(W, H));
        var key = JSON.stringify([pic.id, s, W, H, r]);
        if (!cache.blur || cache.blur.key !== key) {
          if (cache.blur && cache.blur.canvas) this._dropCanvas(cache.blur.canvas);
          cache.blur = { key: key, canvas: this._bgBlurred(pic, s, W, H, r, cache) };
        }
        comp = cache.blur.canvas;
      } else comp = this._bgBlurred(pic, s, W, H, Math.min(res, 16384 / Math.max(W, H)), null);
      ctx.drawImage(comp, 0, 0, W, H);
      if (!preview) this._dropCanvas(comp);
    } else {
      this._bgSharp(ctx, pic, s, W, H, res, cache);
    }
    ctx.restore();
    if (s.dim && s.dim.amount > 0) {
      ctx.save();
      ctx.globalAlpha = s.dim.amount;
      ctx.fillStyle = s.dim.color;
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }
  };
  /* Edit-background mode: the part of the photo outside the page, faded. */
  P._drawBgGhost = function (ctx) {
    var bg = this._doc.background;
    if (!bgPhoto(bg)) return;
    var s = bgSpec(bg);
    if (s.fit === 'tile') return;
    var pic = this._bgPic(bg, s, {});
    if (!pic) return;
    ctx.save();
    ctx.globalAlpha = 0.34;
    bgDrawOne(ctx, pic, s, bgPlace(s, this._doc.width, this._doc.height, pic.nw, pic.nh));
    ctx.restore();
  };
  P._drawBgFrame = function (ctx) {
    var bg = this._doc.background;
    if (!bgPhoto(bg)) return;
    var s = bgSpec(bg);
    var raw = this._bgRaw(bg, s);
    ctx.save();
    ctx.lineWidth = 2 / this._zoom;
    ctx.strokeStyle = '#5884F8';
    ctx.strokeRect(0, 0, this._doc.width, this._doc.height);
    if (raw && s.fit !== 'tile') {
      var p = bgPlace(s, this._doc.width, this._doc.height, raw.nw, raw.nh);
      ctx.translate(p.cx, p.cy);
      ctx.rotate(p.rad);
      var hw = raw.nw * p.kx / 2, hh = raw.nh * p.ky / 2;
      if (Math.abs(Math.sin(p.rad)) > 0.5) { hw = raw.nw * p.ky / 2; hh = raw.nh * p.kx / 2; }
      ctx.setLineDash([6 / this._zoom, 5 / this._zoom]);
      ctx.lineWidth = 1.5 / this._zoom;
      ctx.strokeStyle = 'rgba(88,132,248,.9)';
      ctx.strokeRect(-hw, -hh, hw * 2, hh * 2);
    }
    ctx.restore();
  };

  P._drawLayer = function (ctx, layer, opts) {
    if (!layer || layer.type === 'group' || layer.visible === false) return;
    if (this._hidden(layer)) return;
    if (opts.preview && this._editing === layer.id) return;
    if (layer.type === 'shape' && layer.redact) { this._paintRedact(ctx, layer, opts); return; }
    var alpha = this._opacity(layer);
    if (alpha <= 0) return;
    ctx.save();
    /* Page-to-pixel transform before the layer's own rotation and flip: canvas shadows are in pixels and ignore the
       transform, so the document's shadow is scaled by it (preview zoom and pixel ratio, export scale). */
    var pm = layer.shadow && typeof ctx.getTransform === 'function' ? ctx.getTransform() : null;
    ctx.globalAlpha = alpha;
    ctx.globalCompositeOperation = blendOf(layer.blend);
    if (opts.local) {
      ctx.translate(layer.w / 2, layer.h / 2);
      if (layer.flipX || layer.flipY) ctx.scale(layer.flipX ? -1 : 1, layer.flipY ? -1 : 1);
      ctx.translate(-layer.w / 2, -layer.h / 2);
    } else {
      ctx.translate(layer.x + layer.w / 2, layer.y + layer.h / 2);
      ctx.rotate((layer.rotation || 0) * Math.PI / 180);
      if (layer.flipX || layer.flipY) ctx.scale(layer.flipX ? -1 : 1, layer.flipY ? -1 : 1);
      ctx.translate(-layer.w / 2, -layer.h / 2);
    }
    var skipShadow = opts.preview && this._level() === 'low';
    if (layer.shadow && !skipShadow) {
      var sx = num(layer.shadow.x, 0), sy = num(layer.shadow.y, 8), sk = 1;
      if (pm) {
        sk = Math.sqrt(Math.abs(pm.a * pm.d - pm.b * pm.c)) || 1;
        var dx = pm.a * sx + pm.c * sy, dy = pm.b * sx + pm.d * sy;
        sx = dx; sy = dy;
      }
      ctx.shadowColor = layer.shadow.color || 'rgba(23,19,31,.35)';
      ctx.shadowBlur = num(layer.shadow.blur, 16) * sk;
      ctx.shadowOffsetX = sx;
      ctx.shadowOffsetY = sy;
    }
    try {
      if (layer.type === 'image') this._paintImage(ctx, layer, opts);
      else if (layer.type === 'text') this._paintText(ctx, layer);
      else if (layer.type === 'shape') this._paintShape(ctx, layer, opts);
      else if (layer.type === 'svg') this._paintSvg(ctx, layer, opts);
      else if (layer.type === 'path') this._paintPath(ctx, layer);
    } catch (paintErr) { /* a broken layer should not stop the frame */ }
    ctx.restore();
  };

  function paintPlaceholder(ctx, layer) {
    var w = Math.max(1, layer.w), h = Math.max(1, layer.h);
    ctx.save();
    ctx.shadowColor = 'transparent';
    ctx.fillStyle = placeholderFill();
    ctx.fillRect(0, 0, w, h);
    var arm = Math.max(7, Math.min(18, Math.min(w, h) * 0.12));
    var cx = w / 2, cy = h / 2;
    ctx.beginPath();
    ctx.lineWidth = 1.5;
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(23,19,31,.55)';
    ctx.moveTo(cx - arm, cy);
    ctx.lineTo(cx + arm, cy);
    ctx.moveTo(cx, cy - arm);
    ctx.lineTo(cx, cy + arm);
    ctx.stroke();
    ctx.restore();
  }

  P._imageClip = function (layer) {
    var maskPath = sanitizeMaskPath(layer.maskPath);
    if (maskPath) {
      try { return new Path2D(maskPath); } catch (e) { /* fall through to the shape mask */ }
    }
    if (layer.mask && layer.mask !== 'none') {
      var spec = findShape(layer.mask);
      var params = { radius: layer.radius, cells: layer.maskCells };
      var d = 'M0 0H' + layer.w + 'V' + layer.h + 'H0Z';
      try { if (spec.path) d = spec.path(layer.w, layer.h, params); } catch (e) { d = roundedPath(layer.w, layer.h, 0); }
      if (typeof d === 'string') return new Path2D(d);
      return d;
    }
    if (layer.radius > 0) {
      var p = new Path2D();
      var r = Math.min(layer.radius, layer.w / 2, layer.h / 2);
      p.moveTo(r, 0);
      p.arcTo(layer.w, 0, layer.w, layer.h, r);
      p.arcTo(layer.w, layer.h, 0, layer.h, r);
      p.arcTo(0, layer.h, 0, 0, r);
      p.arcTo(0, 0, layer.w, 0, r);
      p.closePath();
      return p;
    }
    return null;
  };

  P._paintImage = function (ctx, layer, opts) {
    var bitmap = opts.bitmaps ? opts.bitmaps[layer.id] : null;
    if (!opts.bitmaps) {
      var cached = this._imageCache[layer.id];
      var key = this._imageKey(layer);
      if (cached && cached.canvas) bitmap = cached.canvas;
      /* While fingers change its size the bitmap it has is drawn larger or smaller; the one for the new size is made once,
         when they lift (_finish). Made on the way, each one cost a decode, a cut-out pass and fresh gesture caches. */
      var g = this._gesture, sizing = bitmap && g && (g.type === 'resize' || g.type === 'objpinch');
      if ((!cached || cached.key !== key) && !sizing && (layer.src || layer.model3d)) this._scheduleImage(layer.id);
    }
    var node = null;
    var cutPending = !bitmap && layer.cutout && layer.cutout.enabled !== false;
    if (!bitmap && !cutPending) node = assetNode(this._assets[layer.src]);
    if (cutPending) return;
    var clip = this._imageClip(layer);
    var empty = !bitmap && !node;
    /* A photo still on its way (a template's pictures, a reopened design): a calm neutral box, not the empty frame's plus and
       dashed outline, which read as a broken picture until the photo arrives and the scene repaints. */
    var loading = empty && !!layer.src && !opts.bitmaps;
    var fxb = bitmap && bitmap._fx && !bitmap._fx.fallback ? bitmap._fx : null;
    ctx.save();
    if (clip && !fxb) ctx.clip(clip);
    if (fxb) ctx.drawImage(bitmap, -fxb.padX, -fxb.padY, layer.w + 2 * fxb.padX, layer.h + 2 * fxb.padY);
    else if (bitmap) ctx.drawImage(bitmap, 0, 0, layer.w, layer.h);
    else if (node) {
      var crop = layer.crop || { x: 0, y: 0, w: 1, h: 1 };
      var iw = node.naturalWidth || node.width, ih = node.naturalHeight || node.height;
      ctx.drawImage(node, crop.x * iw, crop.y * ih, Math.max(1, crop.w * iw), Math.max(1, crop.h * ih), 0, 0, layer.w, layer.h);
    } else if (loading) {
      ctx.shadowColor = 'transparent';
      ctx.fillStyle = placeholderFill();
      ctx.fillRect(0, 0, Math.max(1, layer.w), Math.max(1, layer.h));
    } else {
      paintPlaceholder(ctx, layer);
    }
    ctx.restore();
    if (empty && !loading) {
      ctx.save();
      ctx.shadowColor = 'transparent';
      ctx.setLineDash([6, 4]);
      ctx.lineWidth = 1.5;
      ctx.lineJoin = 'round';
      ctx.strokeStyle = 'rgba(23,19,31,.45)';
      if (clip) ctx.stroke(clip);
      else ctx.strokeRect(0.75, 0.75, Math.max(0, layer.w - 1.5), Math.max(0, layer.h - 1.5));
      ctx.restore();
    }
    if (layer.border && layer.border.width > 0) {
      ctx.save();
      ctx.shadowColor = 'transparent';
      ctx.lineWidth = layer.border.width;
      ctx.strokeStyle = layer.border.color || '#17131F';
      if (clip) ctx.stroke(clip);
      else ctx.strokeRect(0, 0, layer.w, layer.h);
      ctx.restore();
    }
  };

  P._drawCropGhost = function (ctx, layer) {
    var session = this._crop;
    if (!session) return;
    var rec = this._assets[layer.src];
    var node = assetNode(rec);
    if (!node) return;
    ctx.save();
    ctx.translate(session.cx, session.cy);
    ctx.rotate((session.rot || 0) * Math.PI / 180);
    if (session.flipX || session.flipY) ctx.scale(session.flipX ? -1 : 1, session.flipY ? -1 : 1);
    ctx.globalAlpha *= 0.45;
    ctx.drawImage(node, -session.fw / 2, -session.fh / 2, session.fw, session.fh);
    ctx.restore();
  };

  P._paintText = function (ctx, layer) {
    var text = String(layer.text || '');
    if (layer.uppercase) text = text.toUpperCase();
    var size = layer.size || 32;
    ctx.font = (layer.italic ? 'italic ' : 'normal ') + (layer.weight || 400) + ' ' + size + 'px ' + fontFamily(layer.font);
    ctx.textBaseline = 'middle';
    var fill = layer.fill ? makeFill(ctx, layer.fill, layer.w, layer.h, { scene: this, slot: layer.id }) : (layer.color || '#17131F');
    var spacing = layer.letterSpacing || 0;
    /* Poster type, and a curve with a highlight, go through le-text-fx.js so the effects stack (a curve bends the poster
       type and the highlight with it). A plain curve keeps the light arc drawer. */
    var viaFx = layer.tfx || (layer.curve && layer.background);
    if (viaFx && LE.paintTextFx) { LE.paintTextFx(this, ctx, layer, text, fill, spacing, fontFamily(layer.font)); return; }
    if (viaFx) part('le-text-fx.js', this);   /* drawn plain until the effect code arrives */
    else if (layer.curve) {
      this._paintArc(ctx, layer, text, fill, spacing);
      return;
    }
    var para = layer.paraSpacing || 0;
    var cacheKey = [text, layer.font, layer.weight, layer.italic, size, layer.w, spacing, layer.lineHeight, para, this._fontEpoch].join('\u0001');
    var cached = this._textCache[layer.id];
    var lines, gaps = null;
    if (cached && cached.key === cacheKey) { lines = cached.lines; gaps = cached.gaps; }
    else {
      if (para > 0) {
        /* Wrapped paragraph by paragraph, so the extra space lands after each one. */
        lines = []; gaps = [];
        String(text).split('\n').forEach(function (p, pi) { var ls = wrapText(ctx, p, Math.max(1, layer.w), spacing); if (!ls.length) ls = ['']; ls.forEach(function (l) { lines.push(l); gaps.push(pi * para); }); });
      } else lines = wrapText(ctx, text, Math.max(1, layer.w), spacing);
      this._textCache[layer.id] = { key: cacheKey, lines: lines, gaps: gaps };
    }
    var lh = (layer.lineHeight || 1.2) * size;
    var gapAt = function (i) { return gaps ? gaps[i] || 0 : 0; };
    if (layer.background) {
      paintTextBg(ctx, layer, lines.map(function (line, i) {
        var tw = line ? measureText(ctx, line, spacing) : 0;
        return { x: alignX(layer.align, layer.w, tw), y: i * lh + gapAt(i) + lh / 2, w: tw, size: size };
      }));
    }
    lines.forEach(function (line, i) {
      var tw = measureText(ctx, line, spacing);
      var x = alignX(layer.align, layer.w, tw);
      var y = i * lh + gapAt(i) + lh / 2;
      paintLine(ctx, line, x, y, spacing, fill, layer.stroke);
      if ((layer.underline || layer.strike) && line) {
        ctx.save();
        ctx.shadowColor = 'transparent';
        ctx.beginPath();
        ctx.strokeStyle = layer.color || '#17131F';
        ctx.lineWidth = Math.max(1, size / 16);
        var uy = layer.strike ? y : y + size * 0.32;
        ctx.moveTo(x, uy);
        ctx.lineTo(x + tw, uy);
        ctx.stroke();
        ctx.restore();
      }
    });
  };

  P._paintArc = function (ctx, layer, text, fill, spacing) {   /* le-text-arc.js */
    if (LE.paintArc) LE.paintArc(ctx, layer, text, fill, spacing); else part('le-text-arc.js', this);
  };

  /* Redaction (privacy): layer.redact { mode: solid | pixelate | blur, amount, color } hides what is painted beneath; see le-redact.js. */
  function redactOf(r) {
    if (!r || typeof r !== 'object' || Array.isArray(r)) return null;
    var mode = r.mode === 'blur' || r.mode === 'pixelate' ? r.mode : 'solid';
    var color = typeof r.color === 'string' && /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(r.color) ? r.color : '#17131F';
    return { mode: mode, amount: clamp(Math.round(num(r.amount, 0)), 0, 500), color: color };
  }
  function redactLoad(sc) { return part('le-redact.js', sc, LE.redactFx); }
  function redactPath(layer) {
    var spec = findShape(layer.shape);
    var params = clone(layer.params) || {};
    if (params.radius == null && layer.radius) params.radius = layer.radius;
    var d = 'M0 0H' + layer.w + 'V' + layer.h + 'H0Z';
    try { if (spec && spec.path && !spec.strokeOnly) d = spec.path(layer.w, layer.h, params) || d; } catch (e) { /* plain box */ }
    return typeof d === 'string' ? new Path2D(d) : d;
  }
  /* Paints a redaction with the context set to document units. Also used to bake a redaction into a photo. */
  function paintRedact(ctx, layer, opts) {
    opts = opts || {};
    var r = redactOf(layer.redact);
    if (!r) return;
    ctx.save();
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.shadowColor = 'transparent';
    var base = ctx.getTransform();
    ctx.translate(layer.x + layer.w / 2, layer.y + layer.h / 2);
    ctx.rotate((layer.rotation || 0) * Math.PI / 180);
    if (layer.flipX || layer.flipY) ctx.scale(layer.flipX ? -1 : 1, layer.flipY ? -1 : 1);
    ctx.translate(-layer.w / 2, -layer.h / 2);
    var path = redactPath(layer);
    if (r.mode === 'solid' || opts.local || !LE.redactFx) {   /* blur, pixelate: le-redact.js; until it is here, a solid cover */
      if (!LE.redactFx && !opts.local && r.mode !== 'solid') redactLoad(opts.scene);
      ctx.fillStyle = r.color;
      ctx.fill(path);
      ctx.restore();
      return;
    }
    LE.redactFx(ctx, layer, r, path, base, opts);
    ctx.restore();
  }
  P._paintRedact = function (ctx, layer, opts) {
    var preview = !!opts.preview;
    try {
      paintRedact(ctx, layer, {
        local: !!opts.local, pageW: this._doc.width, pageH: this._doc.height, scene: this,
        pool: preview ? (this._rdx || (this._rdx = [])) : null, fast: preview && this._level() === 'low'
      });
    } catch (e) { /* a broken redaction should not stop the frame */ }
  };

  P._paintShape = function (ctx, layer, opts) {
    var pat = layer.fill && layer.fill.type === 'pattern' && layer.fill.pattern;
    var mo = { export: !!(opts && opts.bitmaps) };
    if (layer.shape === 'glyph') {   /* a letter or number: le-motif.js draws it (any fill) */
      if (LE.motif) LE.motif.glyph(ctx, layer, pat ? null : makeFill(ctx, layer.fill, layer.w, layer.h, { scene: this, slot: layer.id }), Object.assign({ scene: this }, mo));
      else LE.motifBoot.load(this);
      return;
    }
    if (layer.shape === 'pathline') { if (LE.lines) LE.lines.paint(ctx, layer); else part('le-lines.js', this); return; }   /* lines and arrows (le-lines.js) */
    var spec = findShape(layer.shape);
    var params = clone(layer.params) || {};
    if (params.radius == null && layer.radius) params.radius = layer.radius;
    var d = 'M0 0H' + layer.w + 'V' + layer.h + 'H0Z';
    try {
      if (spec && spec.path) {
        var next = spec.path(layer.w, layer.h, params);
        if (next) d = next;
      }
    } catch (e) { d = 'M0 0H' + layer.w + 'V' + layer.h + 'H0Z'; }
    var path = typeof d === 'string' ? new Path2D(d) : d;
    var strokeOnly = !!(spec && spec.strokeOnly) || layer.shape === 'line' || !!(layer.shape === 'vector' && params.open);
    var rule = spec && spec.fillRule === 'evenodd' ? 'evenodd' : 'nonzero';   /* a ring keeps its hole */
    var fill = pat ? null : makeFill(ctx, layer.fill, layer.w, layer.h, { scene: this, slot: layer.id });
    if (pat && !strokeOnly) {   /* the shape casts its shadow once, then the motifs are drawn inside it */
      ctx.fillStyle = pat.bg;
      ctx.fill(path, rule);
      ctx.save();
      ctx.shadowColor = 'transparent';
      ctx.clip(path, rule);
      LE.motifBoot.paint(this, ctx, pat, layer.w, layer.h, Object.assign({ noBg: true }, mo));
      ctx.restore();
      fill = pat.bg;
    }
    if (!strokeOnly && fill && !pat) {
      ctx.fillStyle = fill;
      ctx.fill(path, rule);
    }
    var stroke = layer.stroke;
    if ((stroke && stroke.width) || strokeOnly) {
      ctx.shadowColor = fill ? 'transparent' : ctx.shadowColor;
      ctx.strokeStyle = (stroke && stroke.color) || (typeof layer.fill === 'string' ? layer.fill : '#17131F');
      ctx.lineWidth = (stroke && stroke.width) || 4;
      ctx.lineCap = (stroke && stroke.cap) || 'round';
      ctx.lineJoin = (stroke && stroke.join) || 'round';
      ctx.setLineDash(stroke && stroke.dash ? stroke.dash : []);
      ctx.stroke(path);
    }
  };

  P._paintSvg = function (ctx, layer, opts) {
    var img = opts.bitmaps ? opts.bitmaps[layer.id] : null;
    if (!opts.bitmaps) {
      var cached = this._svgCache[layer.id];
      var key = this._svgKey(layer, 2);
      if (cached && cached.image) img = cached.image;
      if (!cached || cached.key !== key) this._scheduleSvg(layer.id);
    }
    if (!img) {
      ctx.fillStyle = 'rgba(88,132,248,.12)';
      ctx.fillRect(0, 0, layer.w, layer.h);
      return;
    }
    ctx.drawImage(img, 0, 0, layer.w, layer.h);
  };

  P._paintPath = function (ctx, layer) {
    var pts = layer.points || [];
    if (!pts.length) return;
    if (layer.mode === 'pencil' || layer.mode === 'calligraphy') { if (LE.lines) LE.lines.paintInk(ctx, layer); else part('le-lines.js', this); return; }
    var width = layer.width || 4;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = layer.color || '#17131F';
    ctx.fillStyle = ctx.strokeStyle;
    if (pts.length === 1) {
      ctx.beginPath();
      ctx.arc(pts[0][0], pts[0][1], width / 2, 0, Math.PI * 2);
      ctx.fill();
      return;
    }
    if ((layer.mode || 'pen') === 'pen') {
      var samples = smoothSamples(pts, layer.smoothing == null ? 0.55 : layer.smoothing);
      for (var i = 1; i < samples.length; i++) {
        var pr = ((samples[i - 1][2] == null ? 0.5 : samples[i - 1][2]) + (samples[i][2] == null ? 0.5 : samples[i][2])) / 2;
        ctx.lineWidth = Math.max(0.5, width * (0.3 + 0.7 * clamp(pr, 0, 1)));
        ctx.beginPath();
        ctx.moveTo(samples[i - 1][0], samples[i - 1][1]);
        ctx.lineTo(samples[i][0], samples[i][1]);
        ctx.stroke();
      }
      return;
    }
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    if ((layer.smoothing || 0) > 0.05 && pts.length > 2) {
      for (var q = 1; q < pts.length - 1; q++) {
        var mx = (pts[q][0] + pts[q + 1][0]) / 2;
        var my = (pts[q][1] + pts[q + 1][1]) / 2;
        ctx.quadraticCurveTo(pts[q][0], pts[q][1], mx, my);
      }
      ctx.lineTo(pts[pts.length - 1][0], pts[pts.length - 1][1]);
    } else {
      for (var j = 1; j < pts.length; j++) ctx.lineTo(pts[j][0], pts[j][1]);
    }
    ctx.stroke();
  };

  /* The layer under a point. Words win over a large decoration on top of them (a graphic, sticker or shape covering
     35% of the page or more, not a photo frame): a click on the words picks the words. `raw` gives the topmost layer
     whatever it is (Alt+click, and a second click on the words, reach the decoration that way; see _down). */
  P.hitTest = function (x, y, raw) {
    var layers = this._doc.layers;
    for (var i = layers.length - 1; i >= 0; i--) {
      var layer = layers[i];
      if (layer.type === 'group' || layer.type === 'adjust' || layer.visible === false || this._hidden(layer) || this._locked(layer)) continue;
      if (this._hits(layer, x, y)) {
        if (!raw && this._bigDecor(layer)) {
          for (var j = i - 1; j >= 0; j--) {
            var t = layers[j];
            if (t.type !== 'text' || t.visible === false || this._hidden(t) || this._locked(t)) continue;
            if (this._hits(t, x, y)) return t.id;
          }
        }
        return layer.id;
      }
    }
    for (var g = layers.length - 1; g >= 0; g--) {
      var group = layers[g];
      if (group.type !== 'group' || group.visible === false || group.locked) continue;
      if (x >= group.x && y >= group.y && x <= group.x + group.w && y <= group.y + group.h) return group.id;
    }
    return null;
  };
  /* A decoration large enough to sit over words by accident: a graphic, shape or drawing covering 35% of the page or
     more. Photos, photo frames and shapes filled with a photo are not (people click those to change the photo). */
  P._bigDecor = function (layer) {
    if (!layer || (layer.type !== 'svg' && layer.type !== 'shape' && layer.type !== 'path') || layer.frame) return false;
    if (layer.fill && typeof layer.fill === 'object' && (layer.fill.assetId || layer.fill.type === 'image')) return false;
    var page = (this._doc.width || 1) * (this._doc.height || 1);
    return Math.abs((layer.w || 0) * (layer.h || 0)) >= 0.35 * page;
  };
  /* What a finger means (a mouse points exactly: hitTest). Top to bottom, a thing is under the finger when its box holds
     the point, or, for a thing smaller than a fingertip, when the 44 px target about it does. Of those the first that is
     seen there wins: a cut-out's empty part lets the finger through to what shows behind it (and takes the tap itself
     when nothing does). With nothing under the finger, the nearest thing within 12 px. */
  P._pick = function (x, y) {
    var layers = this._doc.layers, z = this._zoom || 1, hits = [], best = null, bd = Infinity;
    for (var i = layers.length - 1; i >= 0; i--) {
      var l = layers[i];
      if (l.type === 'group' || l.type === 'adjust' || l.visible === false || this._hidden(l) || this._locked(l)) continue;
      if (this._hits(l, x, y)) { hits.push(l); continue; }
      if (l.type === 'path' || !(l.w > 0) || !(l.h > 0)) continue;
      var o = worldToLocal(l, x, y);
      var dx = Math.max(-o.x, 0, o.x - l.w), dy = Math.max(-o.y, 0, o.y - l.h);
      var small = Math.min(l.w, l.h) * z < 44;
      if (small && dx <= Math.max(0, (44 / z - l.w) / 2) && dy <= Math.max(0, (44 / z - l.h) / 2)) { hits.push(l); continue; }
      var d = Math.hypot(dx, dy);
      if (!hits.length && d <= 12 / z && d < bd) { bd = d; best = l; }
    }
    if (!hits.length) {
      if (best) return best.id;
      return this.hitTest(x, y);   /* a group's own box */
    }
    var first = hits[0];
    for (var h = 0; h < hits.length && h < 12; h++) {
      var t = hits[h];
      if (this._clearAt(t, x, y)) continue;
      /* words under a large decoration: the words (as hitTest) */
      if (this._bigDecor(t)) {
        for (var j = h + 1; j < hits.length; j++) if (hits[j].type === 'text' && this._hits(hits[j], x, y)) return hits[j].id;
      }
      return t.id;
    }
    return first.id;
  };
  /* Is this spot of a cut-out photo empty (cut away)? Read from a small map of the mask, made once per mask. */
  P._clearAt = function (layer, x, y) {
    var cut = layer.type === 'image' && layer.cutout && layer.cutout.enabled !== false ? layer.cutout : null;
    var mrec = cut ? this._assets[cut.asset] : null;
    if (!mrec) return false;
    try {
      var m = cutoutAlpha(mrec);
      if (!m || !m.width) return false;
      if (mrec._hitOf !== m) {
        var N = 96, c = document.createElement('canvas');
        c.width = N; c.height = N;
        var cx = c.getContext('2d');
        cx.drawImage(m, 0, 0, N, N);
        var d = cx.getImageData(0, 0, N, N).data, map = new Uint8Array(N * N);
        for (var i = 0; i < map.length; i++) map[i] = d[i * 4 + 3];
        mrec._hitOf = m; mrec._hitMap = map;
      }
      var o = worldToLocal(layer, x, y), cr = layer.crop || { x: 0, y: 0, w: 1, h: 1 };
      var u = cr.x + clamp(o.x / layer.w, 0, 1) * cr.w, v = cr.y + clamp(o.y / layer.h, 0, 1) * cr.h;
      if (!(u >= 0 && u <= 1 && v >= 0 && v <= 1)) return true;
      var px = Math.min(95, Math.floor(u * 96)), py = Math.min(95, Math.floor(v * 96));
      /* the cell and its neighbours: a finger is wider than a pixel of the map */
      for (var yy = Math.max(0, py - 1); yy <= Math.min(95, py + 1); yy++) for (var xx = Math.max(0, px - 1); xx <= Math.min(95, px + 1); xx++) if (mrec._hitMap[yy * 96 + xx] > 24) return false;
      return true;
    } catch (e) { return false; }
  };
  P._hits = function (layer, x, y) {
    if (layer.type === 'path') return this._hitPath(layer, x, y);
    var local = worldToLocal(layer, x, y);
    if (layer.type === 'shape' && layer.shape === 'pathline' && LE.lines) return LE.lines.hit(layer, local.x, local.y, 8 / (this._zoom || 1));
    var slop = (layer.type === 'shape' && (layer.shape === 'line' || layer.shape === 'arrow')) ? 10 : 0;
    return local.x >= -slop && local.y >= -slop && local.x <= layer.w + slop && local.y <= layer.h + slop;
  };
  P._hitPath = function (layer, x, y) {
    var local = worldToLocal(layer, x, y);
    var pts = layer.points || [];
    var reach = (layer.width || 4) / 2 + 8;
    if (pts.length === 1) {
      var dx = local.x - pts[0][0], dy = local.y - pts[0][1];
      return dx * dx + dy * dy <= reach * reach;
    }
    for (var i = 1; i < pts.length; i++) {
      if (distToSeg(local.x, local.y, pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1]) <= reach) return true;
    }
    return false;
  };

  function distToSeg(px, py, x1, y1, x2, y2) {
    var dx = x2 - x1, dy = y2 - y1;
    var len = dx * dx + dy * dy || 1;
    var t = clamp(((px - x1) * dx + (py - y1) * dy) / len, 0, 1);
    var x = x1 + t * dx, y = y1 + t * dy;
    return Math.hypot(px - x, py - y);
  }

  P._docToCss = function (x, y) {
    return { x: x * this._zoom + this._panX, y: y * this._zoom + this._panY };
  };
  P._cssToDoc = function (x, y) {
    return { x: (x - this._panX) / this._zoom, y: (y - this._panY) / this._zoom };
  };
  /* From the window to the view: the one place a pointer's position is read against the host's box as it is now. */
  P._clientToLocal = function (x, y) {
    var r = this._rect();
    return { x: x - r.left, y: y - r.top };
  };
  P._localFromEvent = function (e) { return this._clientToLocal(e.clientX, e.clientY); };
  P._rectToScreen = function (box) {
    if (!box) return null;
    var r = this._rect(!this._gesture);   /* hosts ask right after their own layout changes: measured, except in a gesture */
    var p = this._docToCss(box.x, box.y);
    var q = this._docToCss(box.x + box.w, box.y + box.h);
    return {
      x: r.left + p.x,
      y: r.top + p.y,
      left: r.left + p.x,
      top: r.top + p.y,
      width: q.x - p.x,
      height: q.y - p.y,
      right: r.left + q.x,
      bottom: r.top + q.y
    };
  };
  P.screenRect = function (id) {
    if (this._pend) this._flushInput();
    var layer = this._find(id);
    if (!layer) return null;
    if (layer.type === 'group') return this._rectToScreen({ x: layer.x, y: layer.y, w: layer.w, h: layer.h });
    return this._rectToScreen(layerAabb(layer));
  };
  P._selectionRect = function () {
    if (!this._sel.length) return null;
    if (this._sel.length === 1) return this.screenRect(this._sel[0]);
    return this._rectToScreen(this._union(this._sel));
  };

  P.zoom = function () { if (this._pend) this._flushInput(); return this._zoom; };
  P._zoomAt = function (z, cssX, cssY, wheel) {
    z = clamp(z, 0.05, 8);
    var doc = this._cssToDoc(cssX, cssY);
    this._zoom = z;
    this._panX = cssX - doc.x * z;
    this._panY = cssY - doc.y * z;
    if (wheel) { this._viewSoon(true); return; }
    this._mark();
    this._layout();
    this._emit('zoom', { zoom: this._zoom, panX: this._panX, panY: this._panY });
    if (this._sel.length) this._emitSelect();
  };
  P.zoomTo = function (z) {
    var cw = this.el.clientWidth, ch = this.el.clientHeight;
    if (!this._held) { this._vw = cw; this._vh = ch; }
    this._zoomAt(z, cw / 2, ch / 2);
  };
  /* Zoom so the selection fills the view (the whole page when nothing is selected). */
  P.zoomToSelection = function () {
    var roots = this._roots(this._sel);
    if (!roots.length) { this.fit(); return; }
    var b = this._union(roots);
    var cw = this.el.clientWidth, ch = this.el.clientHeight;
    if (!this._held) { this._vw = cw; this._vh = ch; }
    if (cw < 8 || ch < 8 || !(b.w > 0) || !(b.h > 0)) return;
    var pad = Math.max(24, Math.min(64, cw * 0.06));
    this._zoom = clamp(Math.min((cw - pad * 2) / b.w, (ch - pad * 2) / b.h), 0.05, 8);
    this._panX = cw / 2 - (b.x + b.w / 2) * this._zoom;
    this._panY = ch / 2 - (b.y + b.h / 2) * this._zoom;
    this._mark();
    this._layout();
    this._emit('zoom', { zoom: this._zoom, panX: this._panX, panY: this._panY });
    this._emitSelect();
  };
  P.fit = function () {
    var cw = this.el.clientWidth, ch = this.el.clientHeight;
    if (!this._held) { this._vw = cw; this._vh = ch; }
    if (cw < 8 || ch < 8) return;
    var pad = Math.max(16, Math.min(48, cw * 0.04));
    var z = Math.min((cw - pad * 2) / this._doc.width, (ch - pad * 2) / this._doc.height);
    z = clamp(z, 0.05, 8);
    this._zoom = z;
    this._panX = (cw - this._doc.width * z) / 2;
    this._panY = (ch - this._doc.height * z) / 2;
    this._mark();
    this._layout();
    this._emit('zoom', { zoom: this._zoom, panX: this._panX, panY: this._panY });
  };

  P._place = function (el, layer) {
    var c = this._docToCss(layer.x + layer.w / 2, layer.y + layer.h / 2);
    var w = layer.w * this._zoom, h = layer.h * this._zoom;
    this._box(el, c.x - w / 2, c.y - h / 2, w, h, layer.rotation || 0);
  };
  P._placeRect = function (el, box) {
    var p = this._docToCss(box.x, box.y);
    this._box(el, p.x, p.y, box.w * this._zoom, box.h * this._zoom, 0);
  };
  /* Selection, hover, crop and marquee boxes sit at 0,0 and are moved by transform, so following a drag costs no layout;
     the size is written only when it changes. Whole device pixels, as the layout engine snapped left and top. */
  P._box = function (el, x, y, w, h, rot) {
    var b = el._leBox || (el._leBox = {});
    var r = global.devicePixelRatio || 1;
    b.x = x; b.y = y; b.r = rot || 0;
    if (b.w !== w) { b.w = w; el.style.width = w + 'px'; }
    if (b.h !== h) { b.h = h; el.style.height = h + 'px'; }
    var t = 'translate(' + (Math.round(x * r) / r) + 'px,' + (Math.round(y * r) / r) + 'px)' + (rot ? ' rotate(' + rot + 'deg)' : '');
    if (b.t !== t) { b.t = t; el.style.transform = t; }
  };
  /* The text editor keeps left and top: it is placed once per edit, and its width is adjusted after. */
  P._placeAbs = function (el, layer) {
    var c = this._docToCss(layer.x + layer.w / 2, layer.y + layer.h / 2);
    var w = layer.w * this._zoom, h = layer.h * this._zoom;
    el.style.width = w + 'px';
    el.style.height = h + 'px';
    el.style.left = (c.x - w / 2) + 'px';
    el.style.top = (c.y - h / 2) + 'px';
    el.style.transform = 'rotate(' + (layer.rotation || 0) + 'deg)';
  };
  P._layout = function () { return this._asDrawn(this._layoutNow); };
  P._layoutNow = function () {
    if (this._dead) return;
    var showSel = this._tool === 'select' && this._sel.length && !this._crop;
    this._selEl.classList.toggle('is-on', !!showSel);
    if (showSel) {
      if (this._sel.length === 1) {
        var only = this._find(this._sel[0]);
        if (only && only.type !== 'group') this._place(this._selEl, only);
        else if (only) this._placeRect(this._selEl, { x: only.x, y: only.y, w: only.w, h: only.h });
      } else this._placeRect(this._selEl, this._union(this._sel));
      this._cursors();
      this._fitHandles();
    }
    var hover = this._hover && this._find(this._hover);
    var showHover = hover && this._sel.indexOf(this._hover) < 0 && this._sel.indexOf(this._topGroup(this._hover)) < 0;
    this._hoverEl.classList.toggle('is-on', !!showHover);
    if (showHover) {
      if (hover.type === 'group') this._placeRect(this._hoverEl, { x: hover.x, y: hover.y, w: hover.w, h: hover.h });
      else this._place(this._hoverEl, hover);
    }
    this._cropEl.classList.toggle('is-on', !!this._crop);
    if (this._crop) {
      var target = this._find(this._crop.id);
      if (target) this._place(this._cropEl, target);
    }
    if (this._editing) this._placeEditor();
    this._paintGuides();
    if (this._pins && this._pins.length) this._placePins();
  };
  /* pin(el, id): el lies in the scene's own layer of handles, exactly over layer id (its size, turn, corners and mask, cut
     off at the page's edge as the canvas cuts it), or over the page when id is null. It moves with the view, the layer
     and a sheet that holds the frame, in the same frame as the canvas: no measuring, no loop. Under the handles; it takes
     no touches. Removing el ends the pin; so does the function it returns. Used by the working overlay (docs/FEEDBACK.md). */
  P.pin = function (el, id) {
    if (!el || this._dead) return function () {};
    var pins = this._pins || (this._pins = []), p = { el: el, id: id == null ? null : id };
    var pg = this._pinPage;
    if (!pg) {
      pg = this._pinPage = document.createElement('div');
      pg.className = 'le-pins';
      pg.setAttribute('aria-hidden', 'true');
      pg.style.cssText = 'position:absolute;left:0;top:0;overflow:hidden;pointer-events:none;z-index:0;transform-origin:0 0';
    }
    if (pg.parentNode !== this._overlay) this._overlay.insertBefore(pg, this._overlay.firstChild);
    el.style.position = 'absolute';
    el.style.left = '0';
    el.style.top = '0';
    el.style.pointerEvents = 'none';
    el.style.overflow = 'hidden';
    el.style.transformOrigin = '50% 50%';
    pg.appendChild(el);
    pins.push(p);
    this._asDrawn(this._placePins);
    return function () { var i = pins.indexOf(p); if (i >= 0) pins.splice(i, 1); if (p.svg) p.svg.remove(); if (el.parentNode === pg) el.remove(); };
  };
  P._placePins = function () {
    var pins = this._pins, z = this._zoom, pg = this._pinPage, d = this._doc, dpr = global.devicePixelRatio || 1;
    var R = function (v) { return Math.round(v * dpr) / dpr; };
    /* the page, in whole device pixels; a layer's place is rounded on its own and then made relative, so the two
       roundings never add up */
    var o = this._docToCss(0, 0), ox = R(o.x), oy = R(o.y);
    this._box(pg, ox, oy, d.width * z, d.height * z, 0);
    for (var i = pins.length - 1; i >= 0; i--) {
      var p = pins[i], el = p.el, layer = p.id == null ? null : this._find(p.id);
      if (el.parentNode !== pg) { pins.splice(i, 1); if (p.svg) p.svg.remove(); continue; }
      if (p.id != null && !layer) { if (el.style.display !== 'none') el.style.display = 'none'; continue; }
      if (el.style.display === 'none') el.style.display = '';
      var box = layer || { x: 0, y: 0, w: d.width, h: d.height };
      /* _box turns about the centre: the transform's origin is the box's middle */
      var c = this._docToCss(box.x + box.w / 2, box.y + box.h / 2), w = box.w * z, h = box.h * z;
      this._box(el, R(c.x - w / 2) - ox, R(c.y - h / 2) - oy, w, h, layer && layer.type !== 'group' ? layer.rotation || 0 : 0);
      this._pinShape(p, layer, z);
    }
    if (!pins.length) pg.remove();
  };
  /* The layer's corners as a radius; a mask shape or a drawn mask as a clip in the box's own fractions (so a zoom only
     scales it). */
  P._pinShape = function (p, layer, z) {
    var el = p.el, d = '', rad = '';
    if (layer && layer.type === 'image') {
      d = sanitizeMaskPath(layer.maskPath) || '';
      if (!d && layer.mask && layer.mask !== 'none') {
        var spec = findShape(layer.mask);
        try { d = spec && spec.path ? spec.path(layer.w, layer.h, { radius: layer.radius, cells: layer.maskCells }) : ''; } catch (e) { d = ''; }
        if (typeof d !== 'string') d = '';
      }
      if (!d && layer.radius > 0) rad = Math.min(layer.radius, layer.w / 2, layer.h / 2) * z + 'px';
    }
    if (el.style.borderRadius !== rad) el.style.borderRadius = rad;
    var key = d ? d + '|' + layer.w + '|' + layer.h + (layer.flipX ? '|x' : '') + (layer.flipY ? '|y' : '') : '';
    if (p.key === key) return;
    p.key = key;
    if (!d) { el.style.clipPath = el.style.webkitClipPath = ''; if (p.svg) { p.svg.remove(); p.svg = null; } return; }
    var NS = 'http://www.w3.org/2000/svg', id = p.cid || (p.cid = 'le-pin-' + (++pinSeq));
    if (!p.svg) {
      p.svg = document.createElementNS(NS, 'svg');
      p.svg.setAttribute('width', '0'); p.svg.setAttribute('height', '0'); p.svg.setAttribute('aria-hidden', 'true');
      p.svg.style.position = 'absolute';
      p.svg.innerHTML = '<clipPath id="' + id + '" clipPathUnits="objectBoundingBox"><path/></clipPath>';
      this._overlay.appendChild(p.svg);
    }
    var sx = 1 / layer.w, sy = 1 / layer.h;
    var t = 'scale(' + (layer.flipX ? -sx : sx) + ' ' + (layer.flipY ? -sy : sy) + ')' + (layer.flipX || layer.flipY ? ' translate(' + (layer.flipX ? -layer.w : 0) + ' ' + (layer.flipY ? -layer.h : 0) + ')' : '');
    var path = p.svg.querySelector('path');
    path.setAttribute('d', d);
    path.setAttribute('transform', t);
    el.style.clipPath = el.style.webkitClipPath = 'url(#' + id + ')';
  };
  /* Handles fit the object: edge handles only where there is room (so the middle of a small heading stays draggable), corner
     hit areas move outward on tiny objects, and the rotate knob flips below (or inside) when the top of the view would clip it.
     For fingers (_fitTouch) every handle is also kept on screen. */
  P._fitHandles = function () {
    var el = this._selEl;
    var bx = el._leBox || {};
    var w = bx.w || el.offsetWidth, hh = bx.h || el.offsetHeight;
    var mq = this._coarseMq || (this._coarseMq = window.matchMedia ? window.matchMedia('(pointer: coarse)') : { matches: false });
    var touch = !!mq.matches;
    var room = touch ? 104 : 44;
    var noNS = hh < room || w < room * 0.75, noEW = w < room || hh < room * 0.4;
    el.classList.toggle('no-ns', noNS);
    el.classList.toggle('no-ew', noEW);
    var tiny = w < (touch ? 64 : 24) || hh < (touch ? 64 : 24);
    el.classList.toggle('is-tiny', tiny);
    if (touch !== !!this._hTouch) {
      this._hTouch = touch;
      el.classList.toggle('is-touch', touch);
      if (!touch) for (var k in this._handleEls) { this._handleEls[k].style.transform = ''; this._handleEls[k]._t = ''; this._handleEls[k].style.visibility = ''; this._handleEls[k]._v = ''; }
    }
    if (touch) { el.classList.remove('rot-below'); el.classList.remove('rot-inside'); this._fitTouch(w, hh, bx, tiny, !noNS, !noEW); return; }
    var top = bx.y || 0, vh = this._vh || (this._vh = this.el.clientHeight);
    var need = 44;
    el.classList.toggle('rot-below', top < need && top + hh + need <= vh);
    el.classList.toggle('rot-inside', top < need && top + hh + need > vh);
  };
  /* Fingers: where each handle goes, by arithmetic alone (no layout is read, and a style is written only when it changes).
     A handle has a place on the box (a corner, the middle of a side, 40 px above for Turn, 40 px below for Move). That
     place is turned into the view with the box's own rotation; when it falls outside the part of the view a finger can
     reach (the view, less a margin for the 44 px target) it is brought to the nearest point inside, so a page-sized thing,
     or one dragged half off the screen, never loses its handles under a toolbar or a sheet. Turn and Move first try the
     other side of the box, then come inside. The offset is written as a transform in the box's turned frame. */
  P._fitTouch = function (w, h, bx, tiny, ns, ew) {
    var H = this._handleEls, vw = this._vw || 0, vh = this._vh || 0;
    if (!H || !H.move || vw < 60 || vh < 60) return;
    var rot = (bx.r || 0) * Math.PI / 180, c = Math.cos(rot), s = Math.sin(rot);
    var cx = (bx.x || 0) + w / 2, cy = (bx.y || 0) + h / 2;
    var M = 22, x0 = M, y0 = M, x1 = vw - M, y1 = vh - M;
    function toView(u, v) { var dx = u - w / 2, dy = v - h / 2; return { x: cx + dx * c - dy * s, y: cy + dx * s + dy * c }; }
    /* what the host has laid over the view (keepClear): a handle's 44 px target stays out of it */
    var keep = (this._keepClear || []).map(function (k) {
      var kx = k.right != null ? vw - k.right - k.w : k.x, ky = k.bottom != null ? vh - k.bottom - k.h : k.y;
      return { l: kx - M, t: ky - M, r: kx + k.w + M, b: ky + k.h + M };
    });
    function free(p) { for (var i = 0; i < keep.length; i++) if (p.x > keep[i].l && p.x < keep[i].r && p.y > keep[i].t && p.y < keep[i].b) return keep[i]; return null; }
    function inside(p) { return p.x >= x0 && p.x <= x1 && p.y >= y0 && p.y <= y1 && !free(p); }
    function clampTo(p) {
      var q = { x: Math.min(x1, Math.max(x0, p.x)), y: Math.min(y1, Math.max(y0, p.y)) }, k = free(q);
      if (!k) return q;
      /* out of it by the shortest way that stays in the view */
      var out = [{ x: k.l, y: q.y }, { x: k.r, y: q.y }, { x: q.x, y: k.t }, { x: q.x, y: k.b }].filter(function (o) { return o.x >= x0 && o.x <= x1 && o.y >= y0 && o.y <= y1; });
      out.sort(function (a, b) { return Math.hypot(a.x - q.x, a.y - q.y) - Math.hypot(b.x - q.x, b.y - q.y); });
      for (var i = 0; i < out.length; i++) if (!free(out[i])) return out[i];
      return out[0] || q;
    }
    function put(name, u, v, p, q) {
      var n = H[name], dx = q.x - p.x, dy = q.y - p.y, t = '';
      /* back into the box's frame, from the handle's own place (CSS left/top) */
      var ox = dx * c + dy * s, oy = -dx * s + dy * c;
      var base = BASE[name], bu = base[0] * w + base[2], bv = base[1] * h + base[3];
      ox += u - bu; oy += v - bv;
      if (Math.abs(ox) > 0.25 || Math.abs(oy) > 0.25) t = 'translate(' + (Math.round(ox * 2) / 2) + 'px,' + (Math.round(oy * 2) / 2) + 'px)';
      if (n._t !== t) { n._t = t; n.style.transform = t; }
      return q;
    }
    var o = tiny ? 12 : 0, placed = {}, moved = {};
    /* (a small thing, a line of words: every handle stands 12 px off it, so none lies on what is being looked at) */
    var spots = { nw: [-o, -o], n: [w / 2, -o], ne: [w + o, -o], e: [w + o, h / 2], se: [w + o, h + o], s: [w / 2, h + o], sw: [-o, h + o], w: [-o, h / 2] };
    Object.keys(spots).forEach(function (k) { var p = toView(spots[k][0], spots[k][1]), q = clampTo(p); moved[k] = Math.hypot(q.x - p.x, q.y - p.y) > 14; placed[k] = put(k, spots[k][0], spots[k][1], p, q); });
    /* Turn above, Move below; each takes the other side, then a side, when its own is off the view; then it comes inside. */
    var gap = 40, cand = { above: [w / 2, -gap], below: [w / 2, h + gap], right: [w + gap, h / 2], left: [-gap, h / 2] };
    function choose(order, taken) {
      for (var i = 0; i < order.length; i++) {
        var p = toView(cand[order[i]][0], cand[order[i]][1]);
        if (inside(p) && !(taken && Math.hypot(p.x - taken.x, p.y - taken.y) < 48)) return { u: cand[order[i]][0], v: cand[order[i]][1], p: p, q: p };
      }
      var first = toView(cand[order[0]][0], cand[order[0]][1]), q = clampTo(first);
      /* inside, and clear of the other knob and of the corners (a side handle it covers steps aside, below: the knob stays
         at the edge, not on the middle of what is being looked at) */
      var others = (taken ? [taken] : []).concat([placed.nw, placed.ne, placed.se, placed.sw]);
      for (var tries = 0; tries < 6; tries++) {
        var hit = null;
        for (var j = 0; j < others.length; j++) if (Math.hypot(q.x - others[j].x, q.y - others[j].y) < 46) { hit = others[j]; break; }
        if (!hit) break;
        /* step toward the middle of the view, along the longer way to it */
        var mx = (x0 + x1) / 2 - q.x, my = (y0 + y1) / 2 - q.y;
        if (Math.abs(mx) >= Math.abs(my)) q = clampTo({ x: q.x + (mx >= 0 ? 48 : -48), y: q.y }); else q = clampTo({ x: q.x, y: q.y + (my >= 0 ? 48 : -48) });
      }
      return { u: cand[order[0]][0], v: cand[order[0]][1], p: first, q: q };
    }
    var r = choose(['above', 'below', 'right', 'left'], null);
    var turn = put('rotate', r.u, r.v, r.p, r.q);
    var m = choose(['below', 'above', 'right', 'left'], turn);
    var carry = put('move', m.u, m.v, m.p, m.q);
    /* A side handle away from its side, on the place of a corner, or under Turn or Move, steps aside: the corners do its
       work and more. */
    ['n', 'e', 's', 'w'].forEach(function (k) {
      var q = placed[k], v = moved[k] || [[placed.nw, 30], [placed.ne, 30], [placed.se, 30], [placed.sw, 30], [turn, 42], [carry, 42]].some(function (o) { return Math.hypot(q.x - o[0].x, q.y - o[0].y) < o[1]; }) ? 'hidden' : '';
      if (H[k]._v !== v) { H[k]._v = v; H[k].style.visibility = v; }
    });
    /* the icons stay upright */
    var deg = bx.r || 0, it = deg ? 'rotate(' + (-deg) + 'deg)' : '';
    if (this._hIcon !== it) {
      this._hIcon = it;
      var a = H.rotate.firstChild, b = H.move.firstChild;
      if (a) a.style.transform = it;
      if (b) b.style.transform = it;
    }
  };
  /* For the host: boxes it has laid over the view (a Fit chip, a page pill), which the handles keep out of. Each is
     { x, y, w, h } in the view's own pixels, or anchored to its far edges with { right, bottom, w, h }. `who` names
     the caller, so that one caller's boxes replace only its own. */
  P.keepClear = function (who, list) {
    var all = this._keeps = this._keeps || {}, out = [];
    list = (list || []).filter(function (k) { return k && k.w > 0 && k.h > 0; });
    if (JSON.stringify(all[who] || []) === JSON.stringify(list)) return;
    all[who] = list;
    Object.keys(all).forEach(function (k) { out = out.concat(all[k]); });
    this._keepClear = out;
    this._layout();
  };
  /* Each handle's own place in the stylesheet: [share of width, share of height, px, px]. */
  var BASE = { nw: [0, 0, 0, 0], n: [0.5, 0, 0, 0], ne: [1, 0, 0, 0], e: [1, 0.5, 0, 0], se: [1, 1, 0, 0], s: [0.5, 1, 0, 0], sw: [0, 1, 0, 0], w: [0, 0.5, 0, 0],
    rotate: [0.5, 0, 0, -40], move: [0.5, 1, 0, 40] };
  P._cursors = function () {
    var rot = 0;
    if (this._sel.length === 1) {
      var l = this._find(this._sel[0]);
      if (l && l.type !== 'group') rot = l.rotation || 0;
    }
    if (this._curRot === rot) return;
    this._curRot = rot;
    var nodes = this._selEl.querySelectorAll('.le-h');
    for (var i = 0; i < nodes.length; i++) {
      var h = nodes[i].getAttribute('data-h');
      nodes[i].style.cursor = cursorFor(h, rot);
    }
  };
  function cursorFor(handle, rot) {
    if (handle === 'rotate') return 'grab';
    var base = { n: 0, ne: 45, e: 90, se: 135, s: 0, sw: 45, w: 90, nw: 135 }[handle];
    if (base == null) return 'default';
    var a = ((base + rot) % 180 + 180) % 180;
    var options = [{ c: 'ns-resize', a: 0 }, { c: 'nesw-resize', a: 45 }, { c: 'ew-resize', a: 90 }, { c: 'nwse-resize', a: 135 }];
    var best = options[0], bd = 999;
    options.forEach(function (o) {
      var d = Math.min(Math.abs(o.a - a), 180 - Math.abs(o.a - a));
      if (d < bd) { bd = d; best = o; }
    });
    return best.c;
  }
  P._paintGuides = function () {
    var svg = this._guidesEl;
    var key = this._guides.length ? JSON.stringify(this._guides) + '@' + this._zoom + ',' + this._panX + ',' + this._panY : '';
    if (key === (this._guidesKey || '')) return;
    this._guidesKey = key;
    while (svg.firstChild) svg.removeChild(svg.firstChild);
    var self = this;
    this._guides.forEach(function (ln) {
      var a = self._docToCss(ln.x1, ln.y1);
      var b = self._docToCss(ln.x2, ln.y2);
      var line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
      line.setAttribute('x1', a.x);
      line.setAttribute('y1', a.y);
      line.setAttribute('x2', b.x);
      line.setAttribute('y2', b.y);
      svg.appendChild(line);
    });
  };
  P._setHover = function (id) {
    if (this._hover === id) return;
    this._hover = id;
    this._layout();
    this._emit('hover', { id: id, rect: id ? this.screenRect(id) : null });
  };

  P._handle = function (node) {
    while (node && node !== this.el) {
      if (node.getAttribute && node.getAttribute('data-h')) return node.getAttribute('data-h');
      node = node.parentNode;
    }
    return '';
  };

  /* ================================================================ Pointers and gestures
     One state machine. `_gesture` is the state (null is idle); `_pointers` is every finger, pen or mouse button that is down
     on the canvas, by pointer id. The states:

       idle       no finger                      pending    one finger down on a thing, not yet moved past the slop
       longpress  held still for LONG_MS         move       dragging the selection (or the move handle)
       resize     a corner or side handle        rotate     the turn handle
       objpinch   two fingers on the selection   pinch      two fingers on the view (zoom and pan)
       pan        the hand, Space, or one finger on empty canvas          marquee   a box of selection (mouse, pen)
       crop / croppan / croppinch                path / erase / shape     drawing
       cropout    one finger beside the photo being cropped: a tap finishes the crop, a drag moves the view
       rest       fingers left over after a two-finger change: they do nothing until they lift
       noop       a drag of something locked

     Every way out goes through _finish(), which always ends in idle: pointerup, pointercancel, a lift the browser never
     reported (see below), the window losing focus, the tab being hidden, the page going away, and an exception in any
     handler (_safely).

     A lift can go missing: iOS drops it when a sheet slides under the finger, an alert or the app switcher opens, or a
     system gesture takes over. A pointer that is still counted then turned every later touch into a pinch, for good.
     So the count is checked against the truth at every chance:
       - a pointerdown that is `isPrimary` is the only finger on the glass: every other one counted is gone;
       - the same pointer id pressed again, or a pointer that lost its capture and has been silent since, is gone;
       - a touchstart or touchend lists the fingers really down (`touches`): more counted than listed are gone;
       - a finger that has rested without moving (a palm, the thumb of the hand holding the phone), or has been silent
         for STALE_MS, does not turn the next finger into a pinch: the new finger works alone.
     Fingers found gone are treated as lifted where they were last seen. */
  var SLOP = { touch: 10, pen: 6, mouse: 3 };
  var LONG_MS = 400, REST_MS = 1200, STALE_MS = 15000, TAP_MS = 320, EDGE = 40;
  var STILL = { pending: 1, longpress: 1 };
  function evOf(e) {
    return { pointerId: e.pointerId, pointerType: e.pointerType, clientX: e.clientX, clientY: e.clientY, target: e.target, detail: e.detail, pressure: e.pressure,
      shiftKey: !!e.shiftKey, ctrlKey: !!e.ctrlKey, metaKey: !!e.metaKey, altKey: !!e.altKey, isPrimary: e.isPrimary };
  }
  function finite(v) { return typeof v === 'number' && isFinite(v); }

  /* The fingers that count, first down first. `off`: a palm, a third finger, a hand resting beside a pen. */
  P._ptrIds = function () {
    var p = this._pointers;
    return Object.keys(p).filter(function (k) { return !p[k].off; }).sort(function (a, b) { return (p[a].n || 0) - (p[b].n || 0); });
  };
  /* For hosts and tests: { state, pointers, counted }. */
  P.inputState = function () {
    return { state: this._gesture ? this._gesture.type : 'idle', pointers: this._ptrIds().length, counted: Object.keys(this._pointers).length };
  };
  /* Every finger is taken as lifted and the gesture ends as it stands. */
  P.cancelInput = function () {
    var self = this;
    this._safely(function () { self._flushInput(); self._inputReset(); });
    this._gestureSync();
  };
  P._inputReset = function () {
    this._pend = null;
    this._pointers = {};
    try { this._finish(false); } finally {
      this._gesture = null;
      this._vr = null;
      if (this._longTimer) { clearTimeout(this._longTimer); this._longTimer = 0; }
      if (this.el) this.el.classList.remove('is-panning');
    }
  };
  /* A handler that throws leaves no state behind: back to idle, and the error is still reported. */
  P._safely = function (fn) {
    try { return fn(); } catch (err) {
      try { this._inputReset(); } catch (e2) { this._gesture = null; this._pointers = {}; }
      setTimeout(function () { throw err; }, 0);
    }
  };

  P._down = function (e) {
    var self = this;
    this._safely(function () {
      self._flushInput();
      self._vr = null;
      self._downNow(e);
    });
    this._gestureSync();
  };
  P._downNow = function (e) {
    if (this._dead) return;
    if (e.button != null && e.button !== 0) return;
    if (this._editor && this._editing && (e.target === this._editor || this._editor.contains(e.target))) return;
    if (e.preventDefault) e.preventDefault();
    this.el.focus({ preventScroll: true });
    var type = e.pointerType || 'mouse', now = Date.now();
    this._ptrHeal(e, type);
    try { this.el.setPointerCapture(e.pointerId); } catch (err) { /* synthetic events */ }
    var p = this._pointers[e.pointerId] = { x: e.clientX, y: e.clientY, t0: now, t: now, n: (this._ptrN = (this._ptrN || 0) + 1), type: type, ev: evOf(e) };
    var ids = this._ptrIds();
    if (ids.length >= 3) { p.off = true; return; }   /* a third finger does nothing */
    if (ids.length === 2) { this._second(p, this._pointers[ids[0]], now); return; }
    this._first(p.ev);
  };
  /* Before a new finger is counted: the ones that cannot be on the glass any more go (see the note at the top). */
  P._ptrHeal = function (e, type) {
    var p = this._pointers, ids = Object.keys(p);
    if (!ids.length) { if (this._gesture) this._finish(false); return; }
    var gone = 0;
    ids.forEach(function (k) {
      var q = p[k];
      if (String(e.pointerId) === k || type === 'mouse' || q.type === 'mouse' || q.loose || (e.isPrimary === true && q.type === type)) { delete p[k]; gone++; }
      else if (type === 'pen' && q.type === 'touch') q.off = true;   /* a pen is down: the hand resting beside it is not a finger */
    });
    if (this._gesture && !this._ptrIds().length) this._finish(false);
  };
  /* A second finger. */
  P._second = function (p, first, now) {
    var g = this._gesture, t = g && g.type;
    /* The first has rested where it came down (a palm, the thumb of the hand that holds the phone) or has been silent
       too long: this one works alone. */
    if ((!first.far && first.type === 'touch' && now - first.t0 > REST_MS) || now - first.t > STALE_MS) {
      first.off = true;
      this._finish(false);
      this._first(p.ev);
      return;
    }
    if (first.type === 'pen' && p.type === 'touch') { p.off = true; return; }
    /* A handle or the crop window is being dragged: that goes on, the second finger does nothing. */
    if (t === 'resize' || t === 'rotate' || t === 'crop') { p.off = true; return; }
    /* A stroke ends where it is; two fingers then move the view. */
    if (t === 'path' || t === 'shape' || t === 'erase') this._finish(false);
    this._beginPinch();
  };
  /* A lone finger, pen or mouse button goes down. */
  P._first = function (e) {
    var local = this._localFromEvent(e);
    var doc = this._cssToDoc(local.x, local.y);
    var type = e.pointerType || 'mouse', touch = type === 'touch';
    if (this._space || this._tool === 'hand') {
      this._gesture = { type: 'pan', x: local.x, y: local.y, panX: this._panX, panY: this._panY };
      this.el.classList.add('is-panning');
      return;
    }
    if (this._crop) {
      var ch = this._handle(e.target);
      var cl = this._find(this._crop.id);
      if (ch && ch !== 'rotate' && ch !== 'move' && this._crop.frame) {
        /* A handle: move that side of the crop window (and the frame with it), out to the whole photo and beyond. */
        var sc = this._crop;
        this._gesture = { type: 'crop', handle: ownHandle(ch, sc), start: this._cropLocal(), anchor: this._toFullLocal(doc.x, doc.y),
          s0: { cx: sc.cx, cy: sc.cy, fw: sc.fw, fh: sc.fh, rot: sc.rot, flipX: sc.flipX, flipY: sc.flipY } };
        return;
      }
      /* Inside the window the photo slides under it. */
      var over = touch ? this._pick(doc.x, doc.y) : this.hitTest(doc.x, doc.y);
      if (cl && this._hits(cl, doc.x, doc.y)) {
        this._gesture = { type: 'croppan', last: doc, local: local, doc: doc, pointerType: type, pick: over && this._index(over) > this._index(cl.id) ? over : null };
        return;
      }
      /* Beside it, or on a thing lying over it: a tap finishes the crop (and picks what is there), a drag moves the view. Cropping can start by accident
         (a double tap), and with no way out but its Done button the canvas looked dead: nothing could be picked or moved. */
      this._gesture = { type: 'cropout', local: local, doc: doc, pointerType: type, pick: over };
      return;
    }
    var selecting = this._tool === 'select';
    var handle = selecting && this._sel.length ? this._handle(e.target) : '';
    /* The move handle: the selection goes with the finger from the first pixel. */
    if (handle === 'move') {
      this._beginMove(doc, false);
      if (this._gesture && this._gesture.type === 'move') this._selEl.classList.add('is-drag');
      return;
    }
    /* A finger picks the thing seen under it (_pick); a mouse or pen points exactly. */
    var leaf = this._find(touch && selecting && !handle ? this._pick(doc.x, doc.y) : this.hitTest(doc.x, doc.y));
    /* Words under a large decoration (hitTest): Alt+click picks the decoration itself; otherwise it is `under`, which
       a second click on the selected words picks (and a drag that starts on it while it is selected moves it). */
    var top = leaf ? this._find(this.hitTest(doc.x, doc.y, true)) : null, under = null;
    if (top && top !== leaf) { if (e.altKey && selecting) leaf = top; else under = top; }
    var now = Date.now(), lt = this._lastTap;
    var tapped = lt && leaf && lt.id === leaf.id && now - lt.t < TAP_MS && Math.abs(local.x - lt.x) < 28 && Math.abs(local.y - lt.y) < 28;
    /* A mouse click is noted here; a finger's tap when it lifts without having moved (_finish), so a drag followed at once
       by another touch is never a double tap. */
    if (type === 'mouse') this._lastTap = { t: now, x: local.x, y: local.y, id: leaf ? leaf.id : null };
    else if (tapped) this._lastTap = null;
    if ((e.detail >= 2 || tapped) && leaf && selecting && !handle) {
      if (leaf.type === 'text') { this.select([leaf.id]); this._startEdit(leaf); return; }
      if (leaf.model3d) { this.select([leaf.id]); this._emit('model3d', { id: leaf.id }); return; }   /* 3D objects: turn it, not crop it */
      if (leaf.type === 'image') { this.select([leaf.id]); this._beginCrop(leaf); return; }
    }
    if (this._tool === 'pen' || this._tool === 'marker' || this._tool === 'highlighter') {
      this._beginPath(doc, e);
      return;
    }
    if (this._tool === 'eraser') {
      this._before('pointer');
      this._gesture = { type: 'erase', last: doc, ids: {} };
      this._gestureSync();
      this._erase(doc, doc);
      return;
    }
    if (this._tool.indexOf('shape:') === 0) {
      this._beginShape(doc, this._tool.slice(6));
      return;
    }
    if (this._tool === 'text') {
      this._placeText(doc);
      return;
    }
    if (handle) {
      this._beginTransform(handle, doc);
      if (this._gesture && touch) this._selEl.classList.add('is-drag');
      return;
    }
    var additive = e.shiftKey || e.ctrlKey || e.metaKey;
    var sid = leaf ? this._topGroup(leaf.id) : null;
    var self = this;
    var coarse = touch || (window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
    if (!sid) {
      this._gesture = {
        type: 'marquee',
        x0: doc.x, y0: doc.y, x1: doc.x, y1: doc.y,
        additive: additive,
        base: additive ? this._sel.slice() : [],
        fine: !touch, local: local, doc: doc, client: { x: e.clientX, y: e.clientY }
      };
      /* A finger held on empty canvas: the page's menu when it lifts. */
      if (touch && selecting) this._longTimer = setTimeout(function () {
        self._longTimer = 0;
        var g = self._gesture;
        if (g && g.type === 'marquee' && !g.moved) { g.long = true; self._buzz(); }
      }, LONG_MS);
      return;
    }
    var clickSid = sid;
    if (under && !additive) {
      var usid = this._topGroup(under.id);
      if (this._sel.indexOf(usid) >= 0) sid = usid;
      else if (this._sel.length === 1 && this._sel[0] === sid && e.detail < 2) clickSid = usid;
    }
    /* A finger on the selected thing drags it, also where something else is seen there (a tap picks what is seen): a
       photo behind it, or a bigger thing lying over it. Only a smaller thing lying on the selection is dragged itself. */
    if (touch && !additive && this._sel.length && this._sel.indexOf(sid) < 0) {
      var own = this._selUnder(doc.x, doc.y);
      if (own) {
        var a1 = this._find(sid), a2 = this._find(own.sid);
        var onTop = this._index(leaf.id) > own.index && a1 && a2 && Math.abs(a1.w * a1.h) < Math.abs(a2.w * a2.h) * 0.9;
        if (!onTop) { clickSid = sid; sid = own.sid; }
      }
    }
    this._gesture = {
      type: 'pending',
      sid: sid,
      clickSid: clickSid,
      leaf: leaf.id,
      additive: additive,
      pointerType: type,
      startSel: this._sel.slice(),
      doc: doc,
      local: local,
      client: { x: e.clientX, y: e.clientY },
      moved: false
    };
    if (coarse) {
      this._pressOn(local);
      this._longTimer = setTimeout(function () {
        self._longTimer = 0;
        var g = self._gesture;
        if (!g || g.type !== 'pending' || g.moved) return;
        /* the pressed thing alone, unless it is already part of what is selected */
        var set = g.startSel.indexOf(g.sid) >= 0 ? g.startSel.slice() : [g.sid];
        g.type = 'longpress';
        g.long = true;
        self.select(set);
        self._pressDone();
        self._buzz();
        self._gestureSync();
      }, LONG_MS);
    }
  };
  /* The selected, unlocked thing whose box holds the point (the topmost, where several do). */
  P._selUnder = function (x, y) {
    var layers = this._doc.layers, sel = this._sel;
    for (var i = layers.length - 1; i >= 0; i--) {
      var l = layers[i];
      if (l.type === 'group' || l.type === 'adjust' || l.visible === false || this._hidden(l) || this._locked(l)) continue;
      var sid = this._topGroup(l.id);
      if (sel.indexOf(sid) < 0 && sel.indexOf(l.id) < 0) continue;
      if (this._hits(l, x, y)) return { sid: sel.indexOf(sid) >= 0 ? sid : l.id, index: i };
    }
    return null;
  };
  /* A short buzz where the device has one (iOS Safari has none). */
  P._buzz = function () { try { if (navigator.vibrate) navigator.vibrate(8); } catch (e) { /* not allowed */ } };
  /* The ring that grows under a held finger, and the lift of the selection box when the hold is long enough. */
  P._pressOn = function (local) {
    var n = this._pressEl;
    if (!n) return;
    n.style.transform = 'translate(' + Math.round(local.x) + 'px,' + Math.round(local.y) + 'px)';
    n.classList.remove('is-done');
    n.classList.add('is-on');
  };
  P._pressDone = function () {
    var n = this._pressEl, s = this._selEl;
    if (n) { n.classList.remove('is-on'); n.classList.add('is-done'); }
    if (s) { s.classList.remove('is-lift'); void s.offsetWidth; s.classList.add('is-lift'); }
  };
  P._pressOff = function () {
    var n = this._pressEl;
    if (n && n._on !== false && (n.classList.contains('is-on') || n.classList.contains('is-done'))) { n.classList.remove('is-on'); n.classList.remove('is-done'); }
  };

  /* Moves that need only the latest position are applied once per frame: the first at once, the rest at the next frame.
     Strokes (pen, eraser, new shape) and crop keep every event. */
  var PACED = { hover: 1, pending: 1, longpress: 1, move: 1, resize: 1, rotate: 1, pan: 1, marquee: 1, pinch: 1, objpinch: 1, rest: 1, noop: 1 };
  P._move = function (e) {
    if (this._dead) return;
    var p = this._pointers[e.pointerId];
    if (p) {
      p.x = e.clientX; p.y = e.clientY; p.t = Date.now(); p.loose = false;
      if (!p.far && Math.hypot(p.x - p.ev.clientX, p.y - p.ev.clientY) >= SLOP.touch) p.far = true;
    }
    if (PACED[this._gesture ? this._gesture.type : 'hover']) {
      if (this._paceRaf) { this._pend = e; return; }
      this._paceArm();
    } else this._flushInput();
    var self = this;
    this._safely(function () { self._moveNow(e); });
    this._gestureSync();
  };
  P._paceArm = function () {
    var self = this;
    this._paceRaf = requestAnimationFrame(function (t) {
      self._paceRaf = 0;
      var e = self._pend;
      if (!e || self._dead) return;
      self._pend = null;
      self._paceArm();
      self._safely(function () { self._moveNow(e); });
      self._gestureSync();
      /* drawn in this frame, not the next */
      if (self._dirty && !self._paused) {
        if (self._raf) cancelAnimationFrame(self._raf);
        self._loop(t);
      }
    });
  };
  /* The move that is waiting for its frame, applied now: before a pointer goes up or down, a key, and any read of the scene. */
  P._flushInput = function () {
    var e = this._pend;
    if (!e) return;
    this._pend = null;
    var self = this;
    this._safely(function () { self._moveNow(e); });
    this._gestureSync();
  };
  P._moveNow = function (e) {
    if (this._dead) return;
    var p = this._pointers[e.pointerId];
    if (p) { p.x = e.clientX; p.y = e.clientY; }
    var g = this._gesture;
    if (p && p.off) return;
    /* The mouse button came up where the page could not see it (outside the window, over a dialog): the drag ends here. */
    if (p && g && p.type === 'mouse' && e.isTrusted && e.buttons === 0) { this._upNow(e, false); return; }
    var n = this._ptrIds().length;
    if (g && g.type === 'pinch') { if (n >= 2) this._applyPinch(); return; }
    if (g && g.type === 'croppinch') { if (n >= 2) this._applyCropPinch(); return; }
    if (g && g.type === 'objpinch') { this._applyObjPinch(); return; }
    if (g && g.type === 'rest') return;
    if (g && !p && n) return;   /* not a finger of this gesture */
    var local = this._localFromEvent(e);
    var doc = this._cssToDoc(local.x, local.y);
    if (!g) {
      if (this._tool === 'select' && !this._crop && e.pointerType !== 'touch') this._setHover(this.hitTest(doc.x, doc.y));
      return;
    }
    if (STILL[g.type]) {
      var dist = Math.hypot(local.x - g.local.x, local.y - g.local.y);
      if (dist < (SLOP[g.pointerType] || SLOP.mouse)) return;
      g.moved = true;
      if (this._longTimer) { clearTimeout(this._longTimer); this._longTimer = 0; }
      this._pressOff();
      if (!g.long && !g.additive && this._sel.indexOf(g.sid) < 0) this.select([g.sid]);
      else if (g.additive && this._sel.indexOf(g.sid) < 0) this.select(this._sel.concat([g.sid]));
      this._beginMove(g.doc, !!e.altKey && !g.long);
      g = this._gesture;
      if (g.type === 'move' && e.pointerType === 'touch') this._selEl.classList.add('is-drag');
    }
    if (g.type === 'cropout') {
      if (Math.hypot(local.x - g.local.x, local.y - g.local.y) < (SLOP[g.pointerType] || SLOP.mouse)) return;
      g = this._gesture = { type: 'pan', x: local.x, y: local.y, panX: this._panX, panY: this._panY };
      this.el.classList.add('is-panning');
    }
    if (g.type === 'croppan' && !g.moved) {
      if (Math.hypot(local.x - g.local.x, local.y - g.local.y) < (g.pointerType === 'touch' ? 4 : 1)) return;
      g.moved = true;
    }
    this._gestureSync();   /* hosts hear the start before the first change */
    if (g.type === 'pan') {
      this._panX = g.panX + (local.x - g.x);
      this._panY = g.panY + (local.y - g.y);
      this._viewApply();
      return;
    }
    if (g.type === 'marquee') {
      if (!g.fine) {
        if (Math.hypot(local.x - g.local.x, local.y - g.local.y) < SLOP.touch) return;
        if (this._longTimer) { clearTimeout(this._longTimer); this._longTimer = 0; }
        this._gesture = { type: 'pan', x: local.x, y: local.y, panX: this._panX, panY: this._panY };
        this.el.classList.add('is-panning');
        return;
      }
      g.x1 = doc.x; g.y1 = doc.y;
      var box = normBox(g.x0, g.y0, g.x1, g.y1);
      this._placeRect(this._marqueeEl, box);
      this._marqueeEl.classList.add('is-on');
      var hits = this._marqueeHits(box);
      var next = g.base.slice();
      hits.forEach(function (id) { if (next.indexOf(id) < 0) next.push(id); });
      this.select(next);
      return;
    }
    if (g.type === 'move') {
      g.at = local;
      g.keys = { shiftKey: !!e.shiftKey, ctrlKey: !!e.ctrlKey, metaKey: !!e.metaKey, altKey: !!e.altKey };
      this._applyMove(doc, e);
      this._edgePan(local, e.pointerType === 'touch');
    }
    else if (g.type === 'resize') this._applyResize(doc, e);
    else if (g.type === 'rotate') this._applyRotate(doc, e);
    else if (g.type === 'path') this._extendPath(doc, e);
    else if (g.type === 'erase') { this._erase(g.last, doc); g.last = doc; }
    else if (g.type === 'shape') this._updateShape(doc);
    else if (g.type === 'crop') this._applyCropDrag(doc, e);
    else if (g.type === 'croppan') this._applyCropPan(doc);
  };
  /* A finger dragging the selection near an edge of the view, with more of the page beyond that edge: the view follows,
     faster the nearer the edge, and the selection stays under the finger. */
  P._edgePan = function (local, on) {
    var g = this._gesture;
    if (!g || g.type !== 'move') return;
    var vw = this._vw || 0, vh = this._vh || 0, d = this._doc, z = this._zoom, vx = 0, vy = 0;
    if (on && !this._held && vw > EDGE * 3 && vh > EDGE * 3) {
      if (local.x < EDGE && this._panX < -0.5) vx = Math.min(1.5, (EDGE - local.x) / EDGE);
      else if (local.x > vw - EDGE && this._panX + d.width * z > vw + 0.5) vx = -Math.min(1.5, (local.x - (vw - EDGE)) / EDGE);
      if (local.y < EDGE && this._panY < -0.5) vy = Math.min(1.5, (EDGE - local.y) / EDGE);
      else if (local.y > vh - EDGE && this._panY + d.height * z > vh + 0.5) vy = -Math.min(1.5, (local.y - (vh - EDGE)) / EDGE);
    }
    g.pan = vx || vy ? { x: vx, y: vy } : null;
    if (g.pan && !this._panRaf) this._edgeStep();
  };
  P._edgeStep = function () {
    var self = this;
    this._panRaf = requestAnimationFrame(function () {
      self._panRaf = 0;
      var g = self._gesture;
      if (self._dead || !g || g.type !== 'move' || !g.pan || !g.at) return;
      self._safely(function () {
        var d = self._doc, z = self._zoom, vw = self._vw, vh = self._vh, x = self._panX, y = self._panY;
        if (g.pan.x > 0) x = Math.min(0, x + g.pan.x * 10); else if (g.pan.x < 0) x = Math.max(vw - d.width * z, x + g.pan.x * 10);
        if (g.pan.y > 0) y = Math.min(0, y + g.pan.y * 10); else if (g.pan.y < 0) y = Math.max(vh - d.height * z, y + g.pan.y * 10);
        if (x === self._panX && y === self._panY) { g.pan = null; return; }
        self._panX = x; self._panY = y;
        self._viewApply();
        self._applyMove(self._cssToDoc(g.at.x, g.at.y), g.keys);
        self._edgePan(g.at, true);
      });
      if (self._gesture === g && g.pan && !self._panRaf) self._edgeStep();
    });
  };

  P._up = function (e) {
    var self = this, cancelled = !!e && e.type === 'pointercancel';
    this._safely(function () {
      self._flushInput();
      self._upNow(e, cancelled);
    });
    if (!this._gesture) this._vr = null;
    this._gestureSync();
  };
  P._upNow = function (e, cancelled) {
    var p = this._pointers[e.pointerId];
    if (p) delete this._pointers[e.pointerId];
    if (p && p.off) return;                                    /* a palm or a third finger lifts: nothing */
    var left = this._ptrIds().length;
    if (!p && left) return;                                    /* not one of this gesture's fingers */
    var g = this._gesture;
    if (!g) { if (this._longTimer) { clearTimeout(this._longTimer); this._longTimer = 0; } this._pressOff(); return; }
    if (left >= 1 && (g.type === 'pinch' || g.type === 'rest')) return;
    /* One finger of a two-finger change lifts: the change is done (one undo); the finger left behind does nothing. */
    if (left >= 1 && g.type === 'objpinch') {
      this._tidySelection();
      this._endHist(); this._lastSnap = this._snapshot(); this._gesture = { type: 'rest' }; this._selEl.classList.remove('is-drag'); this._gcRest(); this._mark(); this._layout(); this._emitSelect();
      return;
    }
    this._finish(!cancelled);
  };
  /* The one way out of every state. `tap`: the finger really lifted (a tap may select, type, or open the menu); false when
     the gesture was taken away (cancelled, healed, the window went). What has been changed so far is kept, as one undo step. */
  P._finish = function (tap) {
    var g = this._gesture;
    if (this._longTimer) { clearTimeout(this._longTimer); this._longTimer = 0; }
    this._pressOff();
    if (!g) return;
    var typeIn = null, menu = null, type = g.type;
    try {
      /* Touch: a tap on words that were already selected (on their own) starts typing, as in the big mobile editors; waiting
         for a double tap made people tap again and again. A tap that picks a decoration under the words (clickSid) does not. */
      if (STILL[type] && !g.moved && tap) {
        if (g.long) menu = { x: g.client.x, y: g.client.y, doc: g.doc };
        else if (g.additive) {
          var set = this._sel.slice();
          var i = set.indexOf(g.sid);
          if (i >= 0) set.splice(i, 1); else set.push(g.sid);
          this.select(set);
        } else {
          var tl = g.pointerType === 'touch' && this._tool === 'select' && g.leaf === g.sid && (g.clickSid || g.sid) === g.sid &&
            g.startSel.length === 1 && g.startSel[0] === g.sid ? this._find(g.sid) : null;
          if (tl && tl.type === 'text' && !this._locked(tl)) typeIn = tl;
          this.select([g.clickSid || g.sid]);
        }
        if (g.pointerType !== 'mouse' && !g.long) this._lastTap = { t: Date.now(), x: g.local.x, y: g.local.y, id: g.leaf };
      }
      if (type === 'marquee') {
        this._marqueeEl.classList.remove('is-on');
        var box = normBox(g.x0, g.y0, g.x1, g.y1);
        if (tap && box.w < 3 && box.h < 3 && !g.additive) this.select(g.base);
        if (tap && g.long) menu = { x: g.client.x, y: g.client.y, doc: g.doc };
      }
      if (type === 'path') this._finishPath();
      if (type === 'shape') this._finishShape();
      if (type === 'erase') this._finishErase();
      if (type === 'move' && g.swap) this._finishSlotSwap(g);
      this._guides = [];
      this._tidySelection();
      if (type === 'move' && this._hist.pushed && this._autoInk(this._sel)) this._after();
    } finally {
      this._endHist();
      this._gesture = null;
      this._guides = [];
      this.el.classList.remove('is-panning');
      this._selEl.classList.remove('is-drag');
      this._marqueeEl.classList.remove('is-on');
    }
    this._lastSnap = this._snapshot();
    if (type === 'pan' || type === 'pinch') this._viewRest();
    this._gcRest();
    if (type === 'resize' || type === 'objpinch') this._mark();   /* photos at their new size */
    this._layout();
    if (type === 'move' || type === 'resize' || type === 'rotate' || type === 'objpinch') this._emitSelect();
    if (typeIn && this._sel.length === 1 && this._sel[0] === typeIn.id) this._startEdit(typeIn);
    if (tap && this._crop && (type === 'cropout' || (type === 'croppan' && !g.moved && g.pick))) {
      var was = this._crop.id, top = g.pick && g.pick !== was ? this._topGroup(g.pick) : null;
      this._applyCrop();
      if (top && this._find(top)) this.select([top]);
    }
    if (menu) { menu.ids = this._sel.slice(); menu.pointerType = 'touch'; this._emit('menu', menu); }
  };

  /* What the touch events say is on the glass (see the note at the top). Pointer events come first, so a lift is given
     80 ms to arrive by itself before a finger is taken as gone. */
  P._touchTruth = function (e) {
    if (this._dead || !e || !e.touches) return;
    var p = this._pointers, self = this, n = e.touches.length, at = Date.now();
    var mine = Object.keys(p).filter(function (k) { return p[k].type === 'touch'; });
    if (mine.length <= n) return;
    if (e.type === 'touchstart') { this._ptrDrop(mine, mine.length - n, null, false); this._gestureSync(); return; }
    var ch = e.changedTouches && e.changedTouches[0] ? { x: e.changedTouches[0].clientX, y: e.changedTouches[0].clientY } : null;
    if (this._truthT) clearTimeout(this._truthT);
    this._truthT = setTimeout(function () {
      self._truthT = 0;
      if (self._dead) return;
      var q = self._pointers, old = Object.keys(q).filter(function (k) { return q[k].type === 'touch' && q[k].t0 <= at; });
      if (old.length > n) { self._ptrDrop(old, old.length - n, ch, true); self._gestureSync(); }
    }, 80);
  };
  /* `count` of these fingers are gone: the ones nearest to where a finger was reported lifting, else the longest silent. */
  P._ptrDrop = function (ids, count, near, lift) {
    var p = this._pointers, self = this;
    ids = ids.slice().sort(function (a, b) {
      if (near) return Math.hypot(p[a].x - near.x, p[a].y - near.y) - Math.hypot(p[b].x - near.x, p[b].y - near.y);
      return p[a].t - p[b].t;
    }).slice(0, count);
    this._safely(function () {
      self._flushInput();
      if (lift) {
        ids.forEach(function (k) { var q = p[k]; if (q) self._upNow({ pointerId: q.ev.pointerId, clientX: q.x, clientY: q.y, pointerType: 'touch' }, false); });
        return;
      }
      /* at a touchstart: the new finger was counted as a second one a moment ago; it is the only one */
      ids.forEach(function (k) { delete p[k]; });
      var left = self._ptrIds(), g = self._gesture;
      if (g && (g.type === 'objpinch' || g.type === 'pinch' || g.type === 'croppinch')) {
        self._gesture = null;
        self._endHist();
        self._selEl.classList.remove('is-drag');
        if (left.length === 1) self._first(p[left[0]].ev);
      } else if (!left.length) self._finish(false);
    });
    if (!this._gesture) this._vr = null;
  };

  P._double = function (e) {
    this._flushInput();
    /* Double-click while cropping applies it (not the double-click that opened crop a moment ago). */
    if (this._crop) { if (Date.now() - (this._crop.t || 0) > 450) this._applyCrop(); return; }
    if (this._tool !== 'select') return;
    var local = this._localFromEvent(e);
    var doc = this._cssToDoc(local.x, local.y);
    var leaf = this._find(this.hitTest(doc.x, doc.y));
    if (!leaf) return;
    if (leaf.type === 'text') { this.select([leaf.id]); this._startEdit(leaf); }
    else if (leaf.model3d) { this.select([leaf.id]); this._emit('model3d', { id: leaf.id }); }   /* 3D objects */
    else if (leaf.type === 'image') { this.select([leaf.id]); this._beginCrop(leaf); }
  };

  /* Two fingers. On or around the selection they scale, turn and carry it (objpinch); anywhere else, and with nothing
     selected, they zoom and pan the view (pinch). In a photo slot being cropped they zoom the photo. */
  P._twoFingers = function () {
    var ids = this._ptrIds();
    if (ids.length < 2) return null;
    var a = this._pointers[ids[0]], b = this._pointers[ids[1]];
    var la = this._clientToLocal(a.x, a.y), lb = this._clientToLocal(b.x, b.y);
    var dist = Math.hypot(a.x - b.x, a.y - b.y);
    return { a: la, b: lb, mid: { x: (la.x + lb.x) / 2, y: (la.y + lb.y) / 2 }, dist: dist > 1 ? dist : 1, angle: Math.atan2(b.y - a.y, b.x - a.x) };
  };
  P._beginPinch = function () {
    var two = this._twoFingers();
    if (!two) return;
    if (this._longTimer) { clearTimeout(this._longTimer); this._longTimer = 0; }
    this._pressOff();
    /* Both fingers have now done something: a thumb that stays still through a long pinch is not a resting palm, so the
       other finger lifting and landing again is a second pinch, not a drag. */
    this._ptrIds().forEach(function (k) { this._pointers[k].far = true; }, this);
    var mid = this._cssToDoc(two.mid.x, two.mid.y), self = this;
    var held = this._crop && this._crop.pan ? this._find(this._crop.id) : null;
    if (held) {
      this._gesture = { type: 'croppinch', dist: two.dist, crop: clone(held.crop), at: mid };
      return;
    }
    var roots = this._pinchRoots(two);
    if (roots) {
      var starts = {}, all = [], small = Infinity, big = 0;
      roots.forEach(function (l) { all.push(l); if (l.type === 'group') self._descendants(l.id, all); });
      this._before('pointer');
      all.forEach(function (l) {
        starts[l.id] = { x: l.x, y: l.y, w: l.w, h: l.h, rotation: l.rotation || 0, size: l.size, letterSpacing: l.letterSpacing, width: l.width, points: l.points ? clone(l.points) : null };
        if (l.type !== 'group') { small = Math.min(small, Math.abs(l.w), Math.abs(l.h)); big = Math.max(big, Math.abs(l.w), Math.abs(l.h)); }
      });
      var one = roots.length === 1 && roots[0].type !== 'group' ? roots[0] : null;
      this._gesture = { type: 'objpinch', id: one ? one.id : null, starts: starts, dist: two.dist, angle: two.angle, mid: mid,
        min: 8 / Math.max(1, isFinite(small) ? small : 1), max: Math.max(1, Math.min(40, 60000 / Math.max(1, big))) };
      this._selEl.classList.add('is-drag');
      return;
    }
    this._selEl.classList.remove('is-drag');
    this._gesture = { type: 'pinch', dist: two.dist, zoom: this._zoom, doc: mid };
  };
  /* The selection, when the two fingers are for it: the first finger landed on it (or is dragging it), or a finger or the
     point between them is on it or within a finger's width of it. */
  P._pinchRoots = function (two) {
    if (this._tool !== 'select' || this._editing || this._crop || !this._sel.length) return null;
    var self = this, g0 = this._gesture;
    var roots = this._roots(this._sel).map(function (id) { return self._find(id); }).filter(function (l) { return l && !self._locked(l) && l.w && l.h; });
    if (!roots.length) return null;
    if (g0 && (g0.type === 'move' || (STILL[g0.type] && !g0.additive && this._sel.indexOf(g0.sid) >= 0))) return roots;
    var pad = 28 / (this._zoom || 1);
    var pts = [two.a, two.b, two.mid].map(function (q) { return self._cssToDoc(q.x, q.y); });
    var near = pts.some(function (q) {
      return roots.some(function (l) {
        if (l.type === 'group') return q.x >= l.x - pad && q.y >= l.y - pad && q.x <= l.x + l.w + pad && q.y <= l.y + l.h + pad;
        var o = worldToLocal(l, q.x, q.y);
        return o.x >= -pad && o.y >= -pad && o.x <= l.w + pad && o.y <= l.h + pad;
      });
    });
    return near ? roots : null;
  };
  P._applyPinch = function () {
    var two = this._twoFingers(), g = this._gesture;
    if (!two || !g) return;
    var z = clamp(g.zoom * (two.dist / g.dist), 0.05, 8);
    var x = two.mid.x - g.doc.x * z, y = two.mid.y - g.doc.y * z;
    if (!finite(z) || !finite(x) || !finite(y)) return;
    this._zoom = z;
    this._panX = x;
    this._panY = y;
    this._viewApply();
  };

  P._wheel = function (e) {
    if (this._dead) return;
    e.preventDefault();
    this._flushInput();
    this._wheelNote();
    var local = this._localFromEvent(e);
    var dy = e.deltaY, dx = e.deltaX;
    if (e.deltaMode === 1) { dx *= 16; dy *= 16; }
    if (e.deltaMode === 2) { dx *= this.el.clientWidth; dy *= this.el.clientHeight; }
    if (this._crop && this._crop.pan) {
      var held = this._find(this._crop.id);
      if (held) this._zoomSlotCrop(held, held.crop, Math.exp(-dy * 0.002), this._cssToDoc(local.x, local.y));
      return;
    }
    if (e.ctrlKey || e.metaKey) this._zoomAt(this._zoom * Math.exp(-dy * 0.0015), local.x, local.y, true);
    else {
      if (e.shiftKey && !dx) { dx = dy; dy = 0; }
      this._panX -= dx;
      this._panY -= dy;
      this._viewSoon(false);
    }
  };

  P._beginMove = function (anchor, dup) {
    var roots = this._roots(this._sel).map(this._find, this).filter(function (l) { return l && !l.locked; });
    if (!roots.length) { this._gesture = { type: 'noop' }; return; }
    if (dup) {
      /* Alt + drag: leave the originals where they are and drag copies, all in the one undo step of this drag. */
      this._before('pointer');
      var made = this._spawn(this._selectionTree(roots.map(function (l) { return l.id; })), 0);
      var top = made.filter(function (l) { return !l.groupId; });
      this._sel = top.map(function (l) { return l.id; });
      roots = top;
      this._emitSelect();
    }
    var starts = {};
    var self = this;
    roots.forEach(function (l) { starts[l.id] = { x: l.x, y: l.y }; });
    this._gesture = {
      type: 'move',
      anchor: anchor,
      starts: starts,
      bounds: this._union(Object.keys(starts)),
      roots: Object.keys(starts)
    };
    this._before('pointer');
  };
  P._applyMove = function (doc, e) {
    var g = this._gesture;
    var dx = doc.x - g.anchor.x;
    var dy = doc.y - g.anchor.y;
    /* Shift: keep to one axis, the one dragged furthest. Ctrl or Cmd: no snapping while held. */
    if (e && e.shiftKey) { if (Math.abs(dx) >= Math.abs(dy)) dy = 0; else dx = 0; }
    var proposed = { x: g.bounds.x + dx, y: g.bounds.y + dy, w: g.bounds.w, h: g.bounds.h };
    var snapped = e && (e.ctrlKey || e.metaKey) ? { x: proposed.x, y: proposed.y, guides: [] } : this._snapRect(proposed, g.roots);
    var sdx = snapped.x - g.bounds.x;
    var sdy = snapped.y - g.bounds.y;
    var self = this;
    g.roots.forEach(function (id) {
      var l = self._find(id);
      var s = g.starts[id];
      if (!l || !s) return;
      var ddx = (s.x + sdx) - l.x;
      var ddy = (s.y + sdy) - l.y;
      self._shiftTree(l, ddx, ddy);
    });
    this._guides = snapped.guides;
    this._gcOwn = true;
    this._after();
    this._slotDropCheck(doc);
  };

  P._snapRect = function (box, ignore) {
    var skip = {};
    var self = this;
    (ignore || []).forEach(function (id) {
      skip[id] = 1;
      var l = self._find(id);
      if (l && l.type === 'group') self._descendants(id, []).forEach(function (m) { skip[m.id] = 1; });
    });
    var thresh = 6 / this._zoom;
    var bestX = thresh, bestY = thresh, dx = 0, dy = 0;
    var gx = [], gy = [];
    function takeX(delta, guide) {
      var a = Math.abs(delta);
      if (a <= bestX + 0.01) {
        if (a < bestX - 0.01) { bestX = a; dx = delta; gx = [guide]; }
        else gx.push(guide);
      }
    }
    function takeY(delta, guide) {
      var a = Math.abs(delta);
      if (a <= bestY + 0.01) {
        if (a < bestY - 0.01) { bestY = a; dy = delta; gy = [guide]; }
        else gy.push(guide);
      }
    }
    var page = [
      { x: 0 }, { x: this._doc.width / 2, center: true }, { x: this._doc.width },
      { y: 0 }, { y: this._doc.height / 2, center: true }, { y: this._doc.height }
    ];
    takeX(0 - box.x, { x: 0 });
    takeX(this._doc.width - (box.x + box.w), { x: this._doc.width });
    takeX(this._doc.width / 2 - (box.x + box.w / 2), { x: this._doc.width / 2 });
    takeY(0 - box.y, { y: 0 });
    takeY(this._doc.height - (box.y + box.h), { y: this._doc.height });
    takeY(this._doc.height / 2 - (box.y + box.h / 2), { y: this._doc.height / 2 });
    var others = [];
    this._doc.layers.forEach(function (l) {
      if (skip[l.id] || l.type === 'group' || l.visible === false) return;
      var b = layerAabb(l);
      others.push(b);
      takeX(b.x - box.x, { x: b.x });
      takeX((b.x + b.w) - (box.x + box.w), { x: b.x + b.w });
      takeX((b.x + b.w / 2) - (box.x + box.w / 2), { x: b.x + b.w / 2 });
      takeX(b.x - (box.x + box.w), { x: b.x });
      takeX((b.x + b.w) - box.x, { x: b.x + b.w });
      takeY(b.y - box.y, { y: b.y });
      takeY((b.y + b.h) - (box.y + box.h), { y: b.y + b.h });
      takeY((b.y + b.h / 2) - (box.y + box.h / 2), { y: b.y + b.h / 2 });
      takeY(b.y - (box.y + box.h), { y: b.y });
      takeY((b.y + b.h) - box.y, { y: b.y + b.h });
    });
    var moved = { x: box.x + dx, y: box.y + dy, w: box.w, h: box.h };
    if (bestX >= thresh - 0.001) this._snapSpacing(moved, others, 'x', thresh, takeX);
    if (bestY >= thresh - 0.001) this._snapSpacing(moved, others, 'y', thresh, takeY);
    var guides = [];
    gx.forEach(function (g) {
      guides.push({ x1: g.x, y1: 0, x2: g.x, y2: self._doc.height });
    });
    gy.forEach(function (g) {
      guides.push({ x1: 0, y1: g.y, x2: self._doc.width, y2: g.y });
    });
    return { x: box.x + dx, y: box.y + dy, guides: guides };
  };
  P._snapSpacing = function (box, others, axis, thresh, take) {
    var horiz = axis === 'x';
    var list = others.slice().sort(function (a, b) { return horiz ? a.x - b.x : a.y - b.y; });
    var before = list.filter(function (o) {
      return horiz ? (o.x + o.w) <= box.x + thresh : (o.y + o.h) <= box.y + thresh;
    });
    var after = list.filter(function (o) {
      return horiz ? o.x >= box.x + box.w - thresh : o.y >= box.y + box.h - thresh;
    });
    if (!before.length || !after.length) return;
    var L = before[before.length - 1], R = after[0];
    var target = horiz
      ? ((L.x + L.w) + R.x - box.w) / 2
      : ((L.y + L.h) + R.y - box.h) / 2;
    var delta = target - (horiz ? box.x : box.y);
    if (Math.abs(delta) > thresh) return;
    take(delta, horiz ? { x: L.x + L.w } : { y: L.y + L.h });
  };

  P._beginTransform = function (handle, doc) {
    var self = this;
    var roots = this._roots(this._sel).map(function (id) { return self._find(id); }).filter(function (l) { return l && !l.locked; });
    if (!roots.length) return;
    var single = roots.length === 1 && roots[0].type !== 'group' ? roots[0] : null;
    if (handle === 'rotate') {
      var b = single ? { x: single.x, y: single.y, w: single.w, h: single.h } : this._union(roots.map(function (l) { return l.id; }));
      var cx = b.x + b.w / 2, cy = b.y + b.h / 2;
      var angle = Math.atan2(doc.y - cy, doc.x - cx);
      var starts = {};
      var affected = [];
      roots.forEach(function (l) {
        affected.push(l);
        if (l.type === 'group') self._descendants(l.id, affected);
      });
      affected.forEach(function (l) {
        starts[l.id] = { x: l.x, y: l.y, w: l.w, h: l.h, rotation: l.rotation || 0 };
      });
      this._gesture = { type: 'rotate', cx: cx, cy: cy, angle: angle, starts: starts, single: single && single.id };
      this._before('pointer');
      return;
    }
    if (single) {
      this._gesture = {
        type: 'resize',
        mode: 'local',
        handle: ownHandle(handle, single),
        anchor: doc,
        id: single.id,
        start: JSON.parse(JSON.stringify(single))
      };
    } else {
      var box = this._union(roots.map(function (l) { return l.id; }));
      var starts2 = {};
      var all = [];
      roots.forEach(function (l) {
        all.push(l);
        if (l.type === 'group') self._descendants(l.id, all);
      });
      all.forEach(function (l) {
        starts2[l.id] = JSON.parse(JSON.stringify(l));
      });
      this._gesture = { type: 'resize', mode: 'box', handle: handle, anchor: doc, box: box, starts: starts2 };
    }
    this._before('pointer');
  };

  P._applyResize = function (doc, e) {
    var g = this._gesture;
    var dx = doc.x - g.anchor.x;
    var dy = doc.y - g.anchor.y;
    if (g.mode === 'local') {
      var start = g.start;
      var lock = this._aspectLock(start, e);
      var alt = !!(e && e.altKey);
      var next = resizeLocal(start, g.handle, alt ? dx * 2 : dx, alt ? dy * 2 : dy, lock);
      if (alt) { next.x = start.x + start.w / 2 - next.w / 2; next.y = start.y + start.h / 2 - next.h / 2; }
      var layer = this._find(g.id);
      if (!layer) return;
      layer.x = next.x; layer.y = next.y; layer.w = next.w; layer.h = next.h;
      if (layer.type === 'text' && (g.handle.indexOf('n') >= 0 || g.handle.indexOf('s') >= 0)) {
        layer.size = Math.max(4, start.size * (next.h / start.h));
        if (start.letterSpacing) layer.letterSpacing = start.letterSpacing * (layer.size / start.size);   /* same look, bigger */
      }
      if (layer.type === 'path' && start.points) {
        var sx = next.w / start.w, sy = next.h / start.h;
        layer.points = start.points.map(function (p) { return [p[0] * sx, p[1] * sy, p[2]]; });
        layer.width = start.width * ((Math.abs(sx) + Math.abs(sy)) / 2);
      }
      if (layer.groupId) this._syncGroup(layer.groupId);
      this._gcOwn = true;
      this._after();
      return;
    }
    var box = g.box;
    var left = box.x, right = box.x + box.w, top = box.y, bottom = box.y + box.h;
    var cAlt = !!(e && e.altKey);   /* Alt: scale from the centre */
    if (g.handle.indexOf('e') >= 0) { right += dx; if (cAlt) left -= dx; }
    if (g.handle.indexOf('w') >= 0) { left += dx; if (cAlt) right -= dx; }
    if (g.handle.indexOf('s') >= 0) { bottom += dy; if (cAlt) top -= dy; }
    if (g.handle.indexOf('n') >= 0) { top += dy; if (cAlt) bottom -= dy; }
    if (right < left + 8) { if (g.handle.indexOf('e') >= 0) right = left + 8; else left = right - 8; }
    if (bottom < top + 8) { if (g.handle.indexOf('s') >= 0) bottom = top + 8; else top = bottom - 8; }
    var sx = (right - left) / box.w;
    var sy = (bottom - top) / box.h;
    var corner = g.handle.length === 2;
    var lockBox = this._boxLock(g.starts, e);
    if (lockBox && corner) {
      /* Same diagonal projection as a single layer (resizeLocal), so a group corner follows the pointer too. */
      var m = cAlt ? 2 : 1;
      sx = sy = diagScale(box.w, box.h, (g.handle.indexOf('w') >= 0 ? -dx : dx) * m, (g.handle.indexOf('n') >= 0 ? -dy : dy) * m);
    }
    if (g.handle.indexOf('e') < 0 && g.handle.indexOf('w') < 0) sx = 1;
    if (g.handle.indexOf('n') < 0 && g.handle.indexOf('s') < 0) sy = 1;
    var ox = cAlt ? box.x + box.w / 2 : g.handle.indexOf('w') >= 0 ? box.x + box.w : box.x;
    var oy = cAlt ? box.y + box.h / 2 : g.handle.indexOf('n') >= 0 ? box.y + box.h : box.y;
    var self = this;
    Object.keys(g.starts).forEach(function (id) {
      var s = g.starts[id];
      var l = self._find(id);
      if (!l) return;
      l.x = ox + (s.x - ox) * sx;
      l.y = oy + (s.y - oy) * sy;
      l.w = Math.max(1, s.w * Math.abs(sx));
      l.h = Math.max(1, s.h * Math.abs(sy));
      if (l.type === 'text' && sy !== 1) {
        l.size = Math.max(4, s.size * Math.abs(sy));
        if (s.letterSpacing) l.letterSpacing = s.letterSpacing * (l.size / s.size);
      }
      if (l.type === 'path' && s.points) {
        l.points = s.points.map(function (p) { return [p[0] * sx, p[1] * sy, p[2]]; });
        l.width = s.width * ((Math.abs(sx) + Math.abs(sy)) / 2);
      }
    });
    this._gcOwn = true;
    this._after();
  };
  P._aspectLock = function (layer, e) {
    /* Words too: a corner scales them evenly (Shift frees it). Free, a thin line of text took its new size from the height
       alone, so a small downward nudge tripled the font. The side handles still change only the width. */
    var kind = layer.type === 'image' || layer.type === 'svg' || layer.type === 'text';
    if (kind) return !(e && e.shiftKey);
    return !!(e && e.shiftKey);
  };
  P._boxLock = function (starts, e) {
    var ids = Object.keys(starts);
    var kind = true;
    for (var i = 0; i < ids.length; i++) {
      var t = starts[ids[i]].type;
      if (t !== 'image' && t !== 'svg' && t !== 'group' && t !== 'text') kind = false;
    }
    if (kind) return !(e && e.shiftKey);
    return !!(e && e.shiftKey);
  };
  P._applyRotate = function (doc, e) {
    var g = this._gesture;
    var angle = Math.atan2(doc.y - g.cy, doc.x - g.cx);
    var delta = (angle - g.angle) * 180 / Math.PI;
    if (e && e.shiftKey) delta = Math.round(delta / 15) * 15;
    else {
      var base = g.single && g.starts[g.single] ? g.starts[g.single].rotation : 0;
      var abs = base + delta;
      var snapped = Math.round(abs / 15) * 15;
      if (Math.abs(snapped - abs) <= 3.5) delta = snapped - base;
    }
    var rad = delta * Math.PI / 180;
    var c = Math.cos(rad), s = Math.sin(rad);
    var self = this;
    Object.keys(g.starts).forEach(function (id) {
      var st = g.starts[id];
      var l = self._find(id);
      if (!l) return;
      if (g.single && id === g.single) {
        l.rotation = st.rotation + delta;
        return;
      }
      var cx = st.x + st.w / 2, cy = st.y + st.h / 2;
      var dx = cx - g.cx, dy = cy - g.cy;
      var nx = g.cx + dx * c - dy * s;
      var ny = g.cy + dx * s + dy * c;
      l.x = nx - st.w / 2;
      l.y = ny - st.h / 2;
      l.rotation = st.rotation + delta;
    });
    if (!g.single) {
      Object.keys(g.starts).forEach(function (id) {
        var l = self._find(id);
        if (l && l.type === 'group') self._syncGroup(l.id);
      });
    }
    this._gcOwn = true;
    this._after();
  };

  P._tidySelection = function () {
    var self = this;
    this._sel.forEach(function (id) {
      var l = self._find(id);
      if (!l) return;
      l.x = round3(l.x); l.y = round3(l.y); l.w = round3(l.w); l.h = round3(l.h);
      l.rotation = round3(l.rotation || 0);
    });
  };

  P._beginPath = function (doc, e) {
    var mode = this._tool;
    var spec = {
      pen: { width: 4, color: '#17131F', smoothing: 0.55, blend: 'source-over', opacity: 1 },
      marker: { width: 16, color: '#1B1722', smoothing: 0.7, blend: 'source-over', opacity: 0.92 },
      highlighter: { width: 28, color: '#FFE56A', smoothing: 0.45, blend: 'multiply', opacity: 0.7 }
    }[mode];
    this._before('pointer');
    var layer = this._insert({
      type: 'path',
      mode: mode,
      x: doc.x, y: doc.y, w: 1, h: 1,
      points: [],
      width: spec.width,
      color: spec.color,
      smoothing: spec.smoothing,
      blend: spec.blend,
      opacity: spec.opacity,
      name: mode === 'highlighter' ? 'Highlight' : mode === 'marker' ? 'Marker' : 'Pen'
    });
    this._gesture = { type: 'path', id: layer.id, docs: [] };
    this._extendPath(doc, e);
    this.select([layer.id]);
  };
  P._extendPath = function (doc, e) {
    var g = this._gesture;
    var pressure = e && e.pressure ? e.pressure : 0.5;
    if (!pressure && e && e.pointerType === 'mouse') pressure = 0.5;
    if (e && e.pointerType === 'mouse') pressure = 0.55;
    g.docs.push([doc.x, doc.y, clamp(pressure || 0.5, 0.05, 1)]);
    var layer = this._find(g.id);
    if (!layer) return;
    bakePath(layer, g.docs);
    this._after();
  };
  P._finishPath = function () {
    var g = this._gesture;
    var layer = g && this._find(g.id);
    if (layer && (!layer.points || layer.points.length === 0)) this._removeIds([layer.id]);
  };
  function bakePath(layer, docs) {
    var minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    docs.forEach(function (p) {
      if (p[0] < minX) minX = p[0];
      if (p[1] < minY) minY = p[1];
      if (p[0] > maxX) maxX = p[0];
      if (p[1] > maxY) maxY = p[1];
    });
    var pad = (layer.width || 4) + 2;
    if (!isFinite(minX)) { minX = 0; minY = 0; maxX = 1; maxY = 1; }
    layer.x = minX - pad;
    layer.y = minY - pad;
    layer.w = Math.max(8, maxX - minX + pad * 2);
    layer.h = Math.max(8, maxY - minY + pad * 2);
    layer.points = docs.map(function (p) { return [p[0] - layer.x, p[1] - layer.y, p[2]]; });
  }

  P._erase = function (a, b) {
    var self = this;
    var rad = 16 / this._zoom;
    this._doc.layers.forEach(function (layer) {
      if (layer.type !== 'path' || layer.locked || layer.visible === false) return;
      var pts = layer.points || [];
      for (var i = 0; i < pts.length; i++) {
        var w = localToWorld(layer, pts[i][0], pts[i][1]);
        if (distToSeg(w.x, w.y, a.x, a.y, b.x, b.y) <= rad + (layer.width || 4) / 2) {
          self._gesture.ids[layer.id] = 1;
          break;
        }
      }
    });
    var gone = this._gesture.ids;
    this._doc.layers.forEach(function (layer) {
      if (gone[layer.id]) layer.visible = false;
    });
    this._mark();
  };
  P._finishErase = function () {
    var ids = this._gesture && this._gesture.ids ? Object.keys(this._gesture.ids) : [];
    var self = this;
    ids.forEach(function (id) {
      var l = self._find(id);
      if (l) l.visible = true;
    });
    if (ids.length) {
      this._removeIds(ids);
      this._after();
    }
  };

  P._beginShape = function (doc, shape) {
    this._before('pointer');
    var layer = this._insert({
      type: 'shape',
      shape: shape || 'rect',
      x: doc.x,
      y: doc.y,
      w: 1,
      h: 1,
      fill: { type: 'solid', color: '#7457F0' },
      stroke: shape === 'line' ? { width: 4, color: '#17131F', cap: 'round' } : null
    });
    this._gesture = { type: 'shape', id: layer.id, x: doc.x, y: doc.y };
    this.select([layer.id]);
  };
  P._updateShape = function (doc) {
    var g = this._gesture;
    var layer = this._find(g.id);
    if (!layer) return;
    layer.x = Math.min(g.x, doc.x);
    layer.y = Math.min(g.y, doc.y);
    layer.w = Math.max(1, Math.abs(doc.x - g.x));
    layer.h = Math.max(1, Math.abs(doc.y - g.y));
    this._after();
  };
  P._finishShape = function () {
    var g = this._gesture;
    var layer = g && this._find(g.id);
    if (!layer) return;
    if (layer.w < 8 && layer.h < 8) {
      layer.w = 180;
      layer.h = layer.shape === 'line' ? 24 : 120;
    }
    this._after();
  };

  P._placeText = function (doc) {
    this._before(null);
    var layer = this._insert({
      type: 'text',
      text: 'Text',
      x: doc.x,
      y: doc.y,
      w: 320,
      h: 72,
      size: 42,
      font: 'Plus Jakarta Sans',
      weight: 700,
      color: this.inkAt(doc.x, doc.y, 320, 72),
      autoColor: true
    });
    this._after();
    this._freshText = layer.id;
    this.select([layer.id]);
    var self = this;
    setTimeout(function () { if (!self._dead) self._startEdit(layer); }, 0);
  };

  P._startEdit = function (layer) {
    if (!layer || layer.type !== 'text' || layer.locked) return;
    this._editing = layer.id;
    var ed = this._editor;
    ed.hidden = false;
    ed.textContent = layer.text || '';
    this._placeEditor();
    this._emit('edit-text', { id: layer.id, editing: true });
    this._mark();
    var self = this;
    setTimeout(function () {
      if (self._editing !== layer.id) return;
      ed.focus();
      var sel = window.getSelection && window.getSelection();
      if (!sel) return;
      var range = document.createRange();
      range.selectNodeContents(ed);
      sel.removeAllRanges();
      sel.addRange(range);
    }, 0);
  };
  P._placeEditor = function () {
    var layer = this._find(this._editing);
    if (!layer) return;
    this._placeAbs(this._editor, layer);
    var ed = this._editor;
    /* a little slack each side: the browser measures some fonts a hair wider than the page does, and a word must not wrap here
       when it does not wrap on the page */
    var slack = 4;
    ed.style.width = (parseFloat(ed.style.width) + slack * 2) + 'px';
    ed.style.left = (parseFloat(ed.style.left) - slack) + 'px';
    ed.style.padding = '0 ' + slack + 'px';
    ed.style.fontFamily = fontFamily(layer.font);
    ed.style.fontWeight = String(layer.weight || 400);
    ed.style.fontStyle = layer.italic ? 'italic' : 'normal';
    ed.style.fontSize = (layer.size * this._zoom) + 'px';
    ed.style.lineHeight = String(layer.lineHeight || 1.2);
    ed.style.letterSpacing = ((layer.letterSpacing || 0) * this._zoom) + 'px';
    ed.style.textAlign = layer.align || 'left';
    ed.style.color = layer.color || '#17131F';
    ed.style.textTransform = layer.uppercase ? 'uppercase' : 'none';
    ed.style.textDecoration = (layer.underline ? 'underline ' : '') + (layer.strike ? 'line-through' : '');
  };
  /* What was typed. Capitals shown by the "Uppercase" style are only a look: they must not be read back into the words. */
  P._editorText = function () {
    var ed = this._editor, tt = ed.style.textTransform;
    ed.style.textTransform = 'none';
    var t = ed.innerText || '';
    ed.style.textTransform = tt;
    return t.replace(/\u00a0/g, ' ').replace(/\r/g, '');
  };
  P._onEditInput = function () {
    if (!this._editing) return;
    var layer = this._find(this._editing);
    if (!layer) return;
    var text = this._editorText(), key = 'text:' + layer.id, h = this._hist, at = Date.now();
    var top = h.undo[h.undo.length - 1];
    if (this._freshText === layer.id && typeof top === 'string' && top.indexOf('"id":"' + layer.id + '"') < 0) {
      /* The first words typed into a text box just added belong to adding it: one undo takes the box away, instead of
         leaving its "Add a heading" behind. */
      h.key = key; h.pushed = true; h.base = null;
    } else {
      if (h.key === key && at - (this._textAt || 0) > 1500) this._endHist();   /* a pause starts a new undo step */
      this._before(key);
    }
    this._freshText = null;
    this._textAt = at;
    layer.text = text;
    if (this._editor.scrollHeight > layer.h * this._zoom + 1) {
      layer.h = Math.max(layer.h, this._editor.scrollHeight / this._zoom);
      this._placeEditor();
    }
    this._after();
  };
  P._commitEdit = function () {
    if (!this._editing) return;
    var id = this._editing;
    var layer = this._find(id);
    this._editing = null;
    if (layer && this._editor) {
      var text = this._editorText();
      if (text !== layer.text) {
        this._before('text:' + id);
        layer.text = text;
        this._after();
      }
    }
    this._endHist();
    this._closeEdit();
    this._emit('edit-text', { id: id, editing: false });
    this._mark();
    this._layout();
  };
  P._closeEdit = function () {
    this._editing = null;
    if (this._editor) {
      this._editor.hidden = true;
      this._editor.textContent = '';
    }
  };

  P._beginCrop = function (layer) {
    if (!layer || layer.type !== 'image') return;
    if (this._crop && this._crop.id === layer.id) return;
    this._commitEdit(true);
    var crop = layer.crop || { x: 0, y: 0, w: 1, h: 1 };
    var fw = layer.w / (crop.w || 1);
    var fh = layer.h / (crop.h || 1);
    var fx = -crop.x * fw;
    var fy = -crop.y * fh;
    var center = localToWorld(layer, fx + fw / 2, fy + fh / 2);
    this._crop = {
      id: layer.id,
      cx: center.x,
      cy: center.y,
      fw: fw,
      fh: fh,
      rot: layer.rotation || 0,
      flipX: !!layer.flipX,
      flipY: !!layer.flipY,
      pan: !!layer.slot,
      frame: !this._isCollageCell(layer),
      t: Date.now(),
      snap: this._snapshot()
    };
    this._cropEl.classList.toggle('is-pan', !!layer.slot);
    /* Handles grow or shrink the frame. Only collage cells keep a fixed frame: the grid owns their geometry. */
    this._cropEl.classList.toggle('is-frame', this._crop.frame);
    var hs = this._cropEl.querySelectorAll('.le-h');
    for (var hi = 0; hi < hs.length; hi++) hs[hi].style.cursor = cursorFor(hs[hi].getAttribute('data-h'), this._crop.rot);
    this._tool = 'crop';
    this.el.setAttribute('data-tool', 'crop');
    this._emit('tool', { tool: 'crop' });
    this._mark();
    this._layout();
  };
  P._isCollageCell = function (layer) {
    var m = this._doc.collage;
    return !!(layer && layer.slot && m && m.order && m.order.indexOf(layer.slot.id) >= 0);
  };
  /* Full-photo local space of a crop session (or of `s`, a copy taken when a drag started): 0..fw × 0..fh over the whole photo. */
  P._toFullLocal = function (wx, wy, s) {
    s = s || this._crop;
    var dx = wx - s.cx, dy = wy - s.cy;
    var r = -(s.rot || 0) * Math.PI / 180;
    var c = Math.cos(r), sn = Math.sin(r);
    var x = dx * c - dy * sn;
    var y = dx * sn + dy * c;
    if (s.flipX) x = -x;
    if (s.flipY) y = -y;
    return { x: x + s.fw / 2, y: y + s.fh / 2 };
  };
  P._fromFullLocal = function (lx, ly, s) {
    s = s || this._crop;
    var x = lx - s.fw / 2, y = ly - s.fh / 2;
    if (s.flipX) x = -x;
    if (s.flipY) y = -y;
    var r = (s.rot || 0) * Math.PI / 180;
    var c = Math.cos(r), sn = Math.sin(r);
    return { x: s.cx + x * c - y * sn, y: s.cy + x * sn + y * c };
  };
  P._cropLocal = function () {
    var layer = this._find(this._crop.id);
    var c = layer.crop || { x: 0, y: 0, w: 1, h: 1 };
    return { x: c.x * this._crop.fw, y: c.y * this._crop.fh, w: c.w * this._crop.fw, h: c.h * this._crop.fh };
  };
  /* A crop handle drag. Free form (Shift keeps the window's shape). Inside the photo the window grows or shrinks over it;
     past the photo's edge the frame keeps growing and the photo enlarges about the fixed side so it still fills the frame.
     Everything is worked out from the state when the drag started (g.s0), so moving back undoes the enlargement. */
  P._applyCropDrag = function (doc, e) {
    var g = this._gesture;
    var s = this._crop;
    var layer = this._find(s.id);
    if (!layer) return;
    var s0 = g.s0, st = g.start, H = g.handle, MIN = 8;
    var cur = this._toFullLocal(doc.x, doc.y, s0);
    var dx = cur.x - g.anchor.x;
    var dy = cur.y - g.anchor.y;
    var E = H.indexOf('e') >= 0, W = H.indexOf('w') >= 0, S = H.indexOf('s') >= 0, N = H.indexOf('n') >= 0;
    var left = st.x, right = st.x + st.w, top = st.y, bottom = st.y + st.h;
    if (E) right += dx;
    if (W) left += dx;
    if (S) bottom += dy;
    if (N) top += dy;
    if (right < left + MIN) { if (W) left = right - MIN; else right = left + MIN; }
    if (bottom < top + MIN) { if (N) top = bottom - MIN; else bottom = top + MIN; }
    if (e && e.shiftKey && st.w > 0 && st.h > 0) {
      var ar = st.w / st.h, ww = right - left, hh = bottom - top;
      if ((E || W) && (N || S)) { if (ww / st.w > hh / st.h) hh = ww / ar; else ww = hh * ar; }
      else if (E || W) hh = ww / ar;
      else ww = hh * ar;
      if (W) left = right - ww; else if (E) right = left + ww; else { var mx = st.x + st.w / 2; left = mx - ww / 2; right = mx + ww / 2; }
      if (N) top = bottom - hh; else if (S) bottom = top + hh; else { var my = st.y + st.h / 2; top = my - hh / 2; bottom = my + hh / 2; }
    }
    /* The fixed point: the side (or centre) opposite the handle. It lies inside the photo, so enlarging about it keeps covering. */
    var ax = W && !E ? st.x + st.w : E && !W ? st.x : st.x + st.w / 2;
    var ay = N && !S ? st.y + st.h : S && !N ? st.y : st.y + st.h / 2;
    var k = 1;
    if (left < 0 && ax > 1e-6) k = Math.max(k, (ax - left) / ax);
    if (right > s0.fw && s0.fw - ax > 1e-6) k = Math.max(k, (right - ax) / (s0.fw - ax));
    if (top < 0 && ay > 1e-6) k = Math.max(k, (ay - top) / ay);
    if (bottom > s0.fh && s0.fh - ay > 1e-6) k = Math.max(k, (bottom - ay) / (s0.fh - ay));
    k = Math.min(k, 40);
    var fw = s0.fw * k, fh = s0.fh * k, ox = ax * (1 - k), oy = ay * (1 - k);
    left = Math.max(left, ox); right = Math.min(right, ox + fw);
    top = Math.max(top, oy); bottom = Math.min(bottom, oy + fh);
    var cl = { x: left, y: top, w: Math.max(1, right - left), h: Math.max(1, bottom - top) };
    var center = this._fromFullLocal(cl.x + cl.w / 2, cl.y + cl.h / 2, s0);
    var pc = this._fromFullLocal(ox + fw / 2, oy + fh / 2, s0);
    var self = this;
    this._live(function () {
      s.fw = fw; s.fh = fh; s.cx = pc.x; s.cy = pc.y;
      layer.w = cl.w;
      layer.h = cl.h;
      layer.x = center.x - cl.w / 2;
      layer.y = center.y - cl.h / 2;
      var cx = clamp((cl.x - ox) / fw, 0, 1), cy = clamp((cl.y - oy) / fh, 0, 1);
      layer.crop = { x: cx, y: cy, w: Math.min(1 - cx, cl.w / fw), h: Math.min(1 - cy, cl.h / fh) };
      self._scheduleImage(layer.id);
    });
  };
  P._applyCrop = function () {
    if (!this._crop) return;
    /* The design's base photo fills the page, so a finished crop makes the page the crop's size and the photo fills it exactly
       (one history step with the crop). A photo that is only one layer of a bigger design keeps the page. */
    var bid = this.baseResolver ? this.baseResolver() : null;
    var bl = bid && bid === this._crop.id ? this._find(bid) : null;
    if (bl && !bl.rotation && bl.w >= 1 && bl.h >= 1 && (Math.abs(bl.w - this._doc.width) > 0.5 || Math.abs(bl.h - this._doc.height) > 0.5 || Math.abs(bl.x) > 0.5 || Math.abs(bl.y) > 0.5)) {
      this._doc.width = Math.max(1, Math.round(bl.w));
      this._doc.height = Math.max(1, Math.round(bl.h));
      bl.w = this._doc.width; bl.h = this._doc.height; bl.x = 0; bl.y = 0;
      this._fitAfterCrop = true;
    }
    var now = this._snapshot();
    var before = this._crop.snap;
    this._crop = null;
    if (this._tool === 'crop') this._tool = 'select';
    this.el.setAttribute('data-tool', this._tool);
    if (now !== before) {
      this._pushUndo(before, this._sel);
      this._emit('history', this._histInfo());
    }
    this._endHist();
    this._emit('tool', { tool: this._tool });
    this._mark();
    if (this._fitAfterCrop) { this._fitAfterCrop = false; this.fit(); }
    this._layout();
    this._emitSelect();
  };
  P._cancelCrop = function () {
    if (!this._crop) return;
    var snap = this._crop.snap;
    this._crop = null;
    if (this._tool === 'crop') this._tool = 'select';
    this.el.setAttribute('data-tool', this._tool);
    this._restore(snap, true);
    this._emit('tool', { tool: this._tool });
  };

  /* ---------- Photo slots: pan / zoom inside the cell, drag-to-swap, collage meta ---------- */
  P._assetSize = function (src) {
    var node = src ? assetNode(this._assets[src]) : null;
    if (!node) return null;
    return { w: node.naturalWidth || node.width, h: node.naturalHeight || node.height };
  };
  P._slotCropSet = function (layer, crop) {
    var s = this._crop;
    var self = this;
    this._live(function () {
      layer.crop = crop;
      if (s && s.id === layer.id) {
        s.fw = layer.w / crop.w;
        s.fh = layer.h / crop.h;
        var c = localToWorld(layer, -crop.x * s.fw + s.fw / 2, -crop.y * s.fh + s.fh / 2);
        s.cx = c.x;
        s.cy = c.y;
      }
      self._scheduleImage(layer.id);
    });
    this._layout();
  };
  P._applyCropPan = function (doc) {
    var g = this._gesture;
    var layer = this._find(this._crop.id);
    if (!layer) return;
    var a = worldToLocal(layer, g.last.x, g.last.y);
    var b = worldToLocal(layer, doc.x, doc.y);
    g.last = doc;
    var c = layer.crop || { x: 0, y: 0, w: 1, h: 1 };
    var fw = layer.w / c.w, fh = layer.h / c.h;
    this._slotCropSet(layer, {
      x: clamp(c.x - (b.x - a.x) / fw, 0, 1 - c.w),
      y: clamp(c.y - (b.y - a.y) / fh, 0, 1 - c.h),
      w: c.w, h: c.h
    });
  };
  /* Zooms the photo by factor f from crop `from`, keeping the image point under `doc` still. */
  P._zoomSlotCrop = function (layer, from, f, doc) {
    from = from || { x: 0, y: 0, w: 1, h: 1 };
    f = Math.max(f, Math.max(from.w, from.h));
    f = Math.min(f, Math.min(from.w, from.h) / 0.04);
    var w = from.w / f, h = from.h / f;
    var p = doc ? worldToLocal(layer, doc.x, doc.y) : { x: layer.w / 2, y: layer.h / 2 };
    var u = clamp(p.x / layer.w, 0, 1), v = clamp(p.y / layer.h, 0, 1);
    var ix = from.x + u * from.w, iy = from.y + v * from.h;
    this._slotCropSet(layer, { x: clamp(ix - u * w, 0, 1 - w), y: clamp(iy - v * h, 0, 1 - h), w: w, h: h });
  };
  /* Two fingers on the selection (see _beginPinch). The page point that was between the fingers at the start stays between
     them: every layer is scaled by the spread (d1 / d0), turned by the change of the fingers' angle and carried with their
     midpoint, as one similarity about that point: centre' = m1 + k R (centre - m0). The turn snaps gently to every 15
     degrees (so a plain pinch never tilts a thing); words grow with their box. Always from the values at the start, so
     nothing drifts however long the fingers stay down. */
  P._applyObjPinch = function () {
    var two = this._twoFingers(), g = this._gesture;
    if (!two || !g || !g.starts) return;
    var self = this, k = clamp(two.dist / g.dist, g.min, g.max);
    var turn = (two.angle - g.angle) * 180 / Math.PI;
    turn = ((turn % 360) + 540) % 360 - 180;
    var base = g.id && g.starts[g.id] ? g.starts[g.id].rotation : 0;
    var snap = Math.round((base + turn) / 15) * 15;
    if (Math.abs(snap - (base + turn)) <= 4) turn = snap - base;
    var m1 = this._cssToDoc(two.mid.x, two.mid.y);
    var rad = turn * Math.PI / 180, c = Math.cos(rad), sn = Math.sin(rad);
    if (!finite(k) || !finite(turn) || !finite(m1.x) || !finite(m1.y)) return;
    var groups = [];
    Object.keys(g.starts).forEach(function (id) {
      var s = g.starts[id], l = self._find(id);
      if (!l) return;
      var dx = s.x + s.w / 2 - g.mid.x, dy = s.y + s.h / 2 - g.mid.y;
      var w = s.w * k, h = s.h * k;
      l.w = w; l.h = h;
      l.x = m1.x + k * (dx * c - dy * sn) - w / 2;
      l.y = m1.y + k * (dx * sn + dy * c) - h / 2;
      l.rotation = s.rotation + turn;
      if (l.type === 'group') { groups.push(id); return; }
      if (l.type === 'text' && s.size) {
        l.size = Math.max(4, s.size * k);
        if (s.letterSpacing) l.letterSpacing = s.letterSpacing * k;
      }
      if (l.type === 'path' && s.points) {
        l.points = s.points.map(function (p) { return [p[0] * k, p[1] * k, p[2]]; });
        l.width = s.width * k;
      }
    });
    groups.forEach(function (id) { self._syncGroup(id); });
    if (g.id) { var one = this._find(g.id); if (one && one.groupId) this._syncGroup(one.groupId); }
    this._gcOwn = true;
    this._after();
  };
  P._applyCropPinch = function () {
    var ids = this._ptrIds();
    var g = this._gesture;
    var layer = this._crop && this._find(this._crop.id);
    if (ids.length < 2 || !g || !layer) return;
    var a = this._pointers[ids[0]], b = this._pointers[ids[1]];
    var dist = Math.hypot(a.x - b.x, a.y - b.y) || 1;
    this._zoomSlotCrop(layer, g.crop, dist / g.dist, g.at);
  };
  /* Public: zoom the photo inside the slot being cropped (or any slot) by a factor. */
  P.zoomSlot = function (id, f) {
    var layer = this._find(id);
    if (!layer || layer.type !== 'image') return;
    var own = !this._crop || this._crop.id !== id;
    if (own) this._before(null);
    this._zoomSlotCrop(layer, layer.crop, f, null);
    if (own) this._after();
  };
  P._slotAt = function (x, y, skipId) {
    var layers = this._doc.layers;
    for (var i = layers.length - 1; i >= 0; i--) {
      var l = layers[i];
      if (l.id === skipId || l.type !== 'image' || !l.slot || l.visible === false || this._hidden(l) || this._locked(l)) continue;
      if (this._hits(l, x, y)) return l.id;
    }
    return null;
  };
  P._slotDropCheck = function (doc) {
    var g = this._gesture;
    if (!g || g.type !== 'move' || g.roots.length !== 1) return;
    var moving = this._find(g.roots[0]);
    if (!moving || moving.type !== 'image' || !moving.slot) return;
    var target = this._slotAt(doc.x, doc.y, moving.id);
    g.swap = target;
    this._hoverEl.classList.toggle('is-drop', !!target);
    this._hover = target;
    this._layout();
  };
  P._swapPhotos = function (A, B) {
    var sa = this._assetSize(A.src), sb = this._assetSize(B.src);
    var ca = A.crop, cb = B.crop;
    ['src', 'adjust', 'filter', 'removeBg'].forEach(function (k) { var t = A[k]; A[k] = B[k]; B[k] = t; });
    A.crop = A.src && sb ? refitCrop(cb, sb.w, sb.h, A.w, A.h) : { x: 0, y: 0, w: 1, h: 1 };
    B.crop = B.src && sa ? refitCrop(ca, sa.w, sa.h, B.w, B.h) : { x: 0, y: 0, w: 1, h: 1 };
    this._scheduleImage(A.id);
    this._scheduleImage(B.id);
  };
  P._finishSlotSwap = function (g) {
    var A = this._find(g.roots[0]), B = this._find(g.swap);
    this._hoverEl.classList.remove('is-drop');
    this._hover = null;
    if (!A || !B) return;
    var self = this;
    this._live(function () {
      var st = g.starts[A.id];
      if (st) self._shiftTree(A, st.x - A.x, st.y - A.y);
      self._swapPhotos(A, B);
    });
    this._emit('slot-swap', { from: A.id, to: B.id });
  };
  /* Public: swap the photos of two slot layers (frames, masks and borders stay). One undo step. */
  P.swapSlots = function (a, b) {
    var A = this._find(a), B = this._find(b);
    if (!A || !B || A.type !== 'image' || B.type !== 'image' || a === b) return false;
    this._before(null);
    this._swapPhotos(A, B);
    this._after();
    return true;
  };
  P.collage = function () { return this._doc.collage ? clone(this._doc.collage) : null; };
  P.setCollage = function (meta, opts) {
    var key = opts && opts.coalesce ? String(opts.coalesce) : null;
    this._before(key);
    var m = collageOf(meta);
    if (m) this._doc.collage = m; else delete this._doc.collage;
    this._after();
  };

  P._marqueeHits = function (box) {
    var ids = [];
    var self = this;
    this._doc.layers.forEach(function (layer) {
      if (layer.type === 'group' || layer.visible === false || self._locked(layer)) return;
      var b = layerAabb(layer);
      if (b.x < box.x + box.w && b.x + b.w > box.x && b.y < box.y + box.h && b.y + b.h > box.y) {
        var id = self._topGroup(layer.id);
        if (ids.indexOf(id) < 0) ids.push(id);
      }
    });
    return ids;
  };

  function normBox(x0, y0, x1, y1) {
    return { x: Math.min(x0, x1), y: Math.min(y0, y1), w: Math.abs(x1 - x0), h: Math.abs(y1 - y0) };
  }

  P._key = function (e, up) {
    if (this._dead) return;
    this._flushInput();
    var t = e.target;
    if (t && t !== window && t !== document && t !== document.body && t !== document.documentElement && t !== this.el && t !== this._editor && !(this.el && this.el.contains(t))) return;
    var tag = t && t.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    if (t && t.isContentEditable && t !== this._editor) return;
    var inEditor = !!(this._editing && t === this._editor);
    if (up) {
      if (e.code === 'Space') {
        this._space = false;
        this.el.classList.remove('is-space');
      }
      return;
    }
    if (e.code === 'Space' && !inEditor) {
      this._space = true;
      this.el.classList.add('is-space');
      e.preventDefault();
      return;
    }
    if (inEditor) {
      if (e.key === 'Escape') {
        e.preventDefault();
        this._commitEdit(true);
        this.el.focus();
      }
      var modEdit = e.ctrlKey || e.metaKey;
      if (!(modEdit && (e.key === 'z' || e.key === 'Z' || e.key === 'y' || e.key === 'Y'))) return;
    }
    var mod = e.ctrlKey || e.metaKey;
    var key = e.key;
    if (key === 'Escape') {
      e.preventDefault();
      if (this._crop) this._cancelCrop();
      else if (this._editing) this._commitEdit(true);
      else this.select([]);
      return;
    }
    if (key === 'Enter' && this._crop) {
      e.preventDefault();
      this._applyCrop();
      return;
    }
    if (key === 'Delete' || key === 'Backspace') {
      e.preventDefault();
      var self = this;
      var ids = this._sel.filter(function (id) {
        var l = self._find(id);
        return l && !l.locked;
      });
      if (ids.length) this.remove(ids);
      return;
    }
    if (key === 'ArrowLeft' || key === 'ArrowRight' || key === 'ArrowUp' || key === 'ArrowDown') {
      e.preventDefault();
      var step = e.shiftKey ? 10 : 1;
      var mx = key === 'ArrowLeft' ? -step : key === 'ArrowRight' ? step : 0;
      var my = key === 'ArrowUp' ? -step : key === 'ArrowDown' ? step : 0;
      var roots = this._roots(this._sel);
      if (!roots.length) return;
      /* A run of nudges on the same selection, each within a second of the last, is one undo step. */
      var nsig = this._sel.join(','), nat = Date.now();
      if (this._nudgeSig !== nsig || nat - (this._nudgeAt || 0) > 1000) this._endHist();
      this._nudgeSig = nsig;
      this._nudgeAt = nat;
      this._before('nudge');
      var scene = this;
      roots.forEach(function (id) {
        var l = scene._find(id);
        if (l && !l.locked) scene._shiftTree(l, mx, my);
      });
      this._after();
      this._emitSelect();
      return;
    }
    if (mod && (key === 'z' || key === 'Z')) {
      e.preventDefault();
      if (e.shiftKey) this.redo(); else this.undo();
      return;
    }
    if (mod && (key === 'y' || key === 'Y')) { e.preventDefault(); this.redo(); return; }
    if (mod && (key === 'd' || key === 'D')) { e.preventDefault(); this.duplicate(this._sel, { offset: 0 }); return; }   /* in place, like Figma and Photoshop */
    if (mod && (key === 'g' || key === 'G')) {
      e.preventDefault();
      if (e.shiftKey) this.ungroup(this._sel[0]);
      else this.group(this._sel);
      return;
    }
    if (mod && (key === 'c' || key === 'C') && !inEditor) {
      e.preventDefault();
      this._clipboard = this._selectionTree(this._sel);
      this._pasteN = 0;
      return;
    }
    if (mod && (key === 'v' || key === 'V') && !inEditor) {
      if (!this._clipboard.length) return;   /* nothing copied in this design: the page's own paste takes a picture or words from elsewhere */
      e.preventDefault();
      this._pasteN++;
      this._before(null);
      var created = this._spawn(this._clipboard, 24 * this._pasteN);
      this._after();
      this.select(created.filter(function (l) { return !l.groupId; }).map(function (l) { return l.id; }));
      return;
    }
    var br = e.code === 'BracketRight' ? ']' : e.code === 'BracketLeft' ? '[' : (key === '[' || key === ']') ? key : null;
    if (br && !(e.altKey && !mod) && !(e.shiftKey && !mod)) {
      /* [ and ] step one place; Ctrl or Cmd with them does the same; Ctrl Shift goes all the way. */
      e.preventDefault();
      var all = mod && e.shiftKey;
      var dir = br === ']' ? (all ? 'front' : 'forward') : (all ? 'back' : 'backward');
      var ordered = this._sel.slice();
      var scene2 = this;
      var rank = function (id) { return scene2._index(id); };
      ordered.sort(function (a, b) { return rank(a) - rank(b); });
      if (dir === 'forward' || dir === 'back') ordered.reverse();
      ordered.forEach(function (id) { scene2.order(id, dir); });
      return;
    }
    if (!inEditor && (mod || e.shiftKey) && !e.altKey) {
      var dk = e.code && /^Digit[0-9]$/.test(e.code) ? e.code.slice(5) : key;
      if (mod && !e.shiftKey && dk === '1') { e.preventDefault(); this.zoomTo(1); return; }
      if (mod && !e.shiftKey && dk === '0') { e.preventDefault(); this.fit(); return; }
      if (!mod && e.shiftKey && dk === '1') { e.preventDefault(); this.fit(); return; }
      if (!mod && e.shiftKey && dk === '2') { e.preventDefault(); this.zoomToSelection(); return; }
    }
  };

  P.destroy = function () {
    if (this._dead) return;
    this._dead = true;
    if (this._raf) cancelAnimationFrame(this._raf);
    if (this._longTimer) clearTimeout(this._longTimer);
    if (this._ro) this._ro.disconnect();
    if (this._wheelT) clearTimeout(this._wheelT);
    if (this._viewT) clearTimeout(this._viewT);
    if (this._paceRaf) cancelAnimationFrame(this._paceRaf);
    if (this._panRaf) cancelAnimationFrame(this._panRaf);
    if (this._truthT) clearTimeout(this._truthT);
    this._pointers = {};
    this._gesture = null;
    if (this.el && this._onTouch) this.el.removeEventListener('touchstart', this._onTouch);
    document.removeEventListener('touchend', this._onTouch, { capture: true });
    document.removeEventListener('touchcancel', this._onTouch, { capture: true });
    window.removeEventListener('blur', this._onGone);
    window.removeEventListener('pagehide', this._onGone);
    document.removeEventListener('visibilitychange', this._onGone);
    if (window.visualViewport) {
      window.visualViewport.removeEventListener('resize', this._onView);
      window.visualViewport.removeEventListener('scroll', this._onView);
    }
    if (this._viewRaf) cancelAnimationFrame(this._viewRaf);
    this._pend = null;
    this._gcDrop();
    this._pvDrop();
    if (this._pvT) clearTimeout(this._pvT);
    if (this._vrRaf) cancelAnimationFrame(this._vrRaf);
    window.removeEventListener('scroll', this._onView, { capture: true });
    window.removeEventListener('resize', this._onView);
    document.removeEventListener('visibilitychange', this._onHide);
    window.removeEventListener('keydown', this._onKey);
    window.removeEventListener('keyup', this._onKeyUp);
    var self = this;
    Object.keys(this._assets).forEach(function (k) {
      if (self._assets[k].url) URL.revokeObjectURL(self._assets[k].url);
    });
    this._clearBitmaps();
    this._ev = {};
    if (this.el) {
      this.el.innerHTML = '';
      this.el.classList.remove('le-scene', 'is-space', 'is-panning');
      this.el.removeAttribute('data-tool');
    }
  };

  LE.Scene = Scene;
  LE.Scene.EXTENDED_ADJUST = true;
  LE.Scene.blank = blank;
  LE.Scene.shapeSpec = findShape;   /* a shape's outline for le-vector.js: spec.path(w, h, params) */
  LE.Scene.collageOf = collageOf;
  LE.Scene.carouselOf = carouselOf;
  LE.Scene.redactOf = redactOf;
  LE.Scene.filterBlur = filterBlur;
  LE.Scene.redactLoad = redactLoad;
  LE.Scene.paintRedact = paintRedact;
  LE.Scene.makerOf = makerOf;
  LE.Scene.expertOf = expertOf;
  LE.Scene.expertAssets = expertAssets;
  LE.Scene._fx = { cutoutAlpha: cutoutAlpha, cutoutApply: cutoutApply, cutoutOutline: cutoutOutline, steps: imageSteps };
  LE.Scene.printOf = printOf;
  LE.Scene.chartOf = chartOf;
  LE.Scene.tfxOf = tfxOf;   /* poster type effects (le-text-fx.js) */
  LE.Scene.animOf = animOf;   /* entrance animation (le-studio-animate.js) */
  LE.Scene.pageAnimOf = pageAnimOf;
  LE.Scene.linkOf = linkOf;   /* links on layers (le-studio-links.js) */
  LE.Scene.ANIM = { ins: ANIM_IN.slice(), eases: ANIM_EASE.slice(), styles: ANIM_STYLES.slice() };
  LE.Scene.model3dOf = model3dOf;   /* 3D objects (docs/3D.md) */
  LE.Scene.geomapOf = geomapOf;
  LE.Scene.artOf = artOf;   /* photo to art (docs/ART.md) */   /* maps (docs/MAPS.md) */
  LE.Scene.motifOf = motifOf;
  LE.Scene.patternFillOf = patternFillOf;
  LE.Scene.richOf = richOf;
  LE.Scene.richFillOf = richFillOf;
  LE.Scene.bindOf = bindOf;
  LE.Scene.valuesOf = valuesOf;
  LE.Scene.variablesOf = variablesOf;
  LE.Scene.wrapText = wrapText;
  LE.Scene.textWidth = measureText;
  LE.Scene.fontFamily = fontFamily;
  LE.Scene.refitCrop = refitCrop;
  LE.Scene.backgroundSpec = bgSpec;
  LE.Scene.backgroundPlacement = function (bg, W, H, sw, sh) { return bgPlace(bgSpec(bg), W, H, sw, sh); };
})(typeof window !== 'undefined' ? window : this);
