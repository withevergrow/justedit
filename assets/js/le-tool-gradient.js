/* JustEdit: the Gradient maker on its own page (/gradient-maker/). Linear, radial, conic and mesh gradients plus the
   studio's other shapes, drawn by the studio's own engine (le-gradients.js, LE.grad), edited with the shared controls
   (le-grad-editor.js). Download a PNG, an SVG (linear and radial) or copy the CSS. "Open in Design Studio" hands the
   same gradient to the studio (IndexedDB "localeditor" / "kv" / "handoff", meta.kind 'gradient'), which opens it as a
   new design at the chosen size with its Gradient maker open. Nothing leaves the device and nothing is stored here. */
(function () {
  'use strict';
  var root = document.querySelector('[data-tw="gradient"]');
  if (!root) return;
  var app = root.querySelector('[data-tw-app]');
  var LE = window.LE = window.LE || {};
  var GE = window.LEGradEditor;
  var G = LE.grad;
  if (!G || !GE || !app) return;

  function h(html) { var t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstChild; }
  function clone(v) { return v == null ? v : JSON.parse(JSON.stringify(v)); }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function rnd() { return 1 + Math.floor(Math.random() * 999998); }
  var STUDIO_URL = (root.getAttribute('data-studio') || '../studio/') + '?tool=gradient-maker';
  var TYPES = [['linear', 'Linear'], ['radial', 'Radial'], ['conic', 'Conic'], ['mesh', 'Mesh']];
  var SIZES = [[1920, 1080, 'Wide, 1920 × 1080'], [1080, 1080, 'Square, 1080 × 1080'], [1080, 1350, 'Portrait post, 1080 × 1350'], [1080, 1920, 'Story, 1080 × 1920'],
    [1200, 630, 'Link preview, 1200 × 630'], [2560, 1440, 'Desktop wallpaper, 2560 × 1440'], [1170, 2532, 'Phone wallpaper, 1170 × 2532']];
  var SL = { spread: [0, 100], soft: [0, 100], scale: [25, 400], warp: [0, 100], grain: [0, 100], grainSize: [50, 400], vignette: [0, 100] };
  /* Shapes whose colours take turns on blobs, bands or points (the bar reorders them instead of placing them). */
  var SLOTS = ['mesh', 'aurora', 'liquid', 'orbs', 'ribbons', 'blobs', 'stripes', 'spot'];
  function slotsOn() { return SLOTS.indexOf(S.spec.type) >= 0; }
  /* Every shape, grouped as the gallery shows them: the grainy studio looks first. */
  var FAMILY = { Studio: 'Grainy', Texture: 'Grainy', 'Soft blends': 'Soft blends', Light: 'Light', Luxe: 'Luxe', Scenic: 'Waves and scenes', Geometric: 'Geometric', Classic: 'Classic' };
  var FAMILY_ORDER = ['Grainy', 'Soft blends', 'Waves and scenes', 'Light', 'Luxe', 'Geometric', 'Classic'];

  /* The first gradient: a warm linear one, no grain, so the CSS matches the picture. */
  function start() {
    var p = (G.studioPresets || []).filter(function (x) { return x.id === 'st-lin-fire'; })[0];
    var s = p ? clone(p.spec) : { kind: 'rich', type: 'linear', colors: ['#FFB36B', '#FF5E7E', '#7A3CFF'], angle: 135 };
    s.type = 'linear'; s.grain = 0; delete s.id; delete s.palette; s.name = 'My gradient';
    if (!(s.colors && s.colors.length >= 2)) s.colors = ['#FFB36B', '#FF5E7E', '#7A3CFF'];
    return G.clean(s) || s;
  }
  var S = { spec: start(), size: SIZES[0].slice(0, 2), busy: false };

  /* ---------- Layout ---------- */
  app.innerHTML = '';
  var ui = h('<div class="tw-grad">' +
    '<div class="tw-stage-col">' +
      '<div class="tw-stage" data-tw-stage><canvas class="tw-canvas" role="img" aria-label="Your gradient"></canvas><div class="tw-points" data-tw-points></div></div>' +
      '<div class="tw-stage-bar"><span class="tw-size-l" data-tw-size-l></span><button type="button" class="tw-chip" data-tw-shuffle><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7h3.5c2 0 3.2 1 4.3 2.6l2.4 4.8C14.3 16 15.5 17 17.5 17H21M3 17h3.5c1.4 0 2.4-.5 3.3-1.4M14.2 8.4C15 7.5 16 7 17.5 7H21M18.5 4.5 21 7l-2.5 2.5M18.5 14.5 21 17l-2.5 2.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg><span>Surprise me</span></button></div>' +
      '<div data-tw-read></div>' +
    '</div>' +
    '<div class="tw-side">' +
      '<div class="tw-sec"><h3 class="tw-sec-h">Type</h3><div data-tw-types></div>' +
        '<details class="tw-shapes" data-tw-shapes><summary><span>All shapes</span><span class="tw-count" data-tw-count></span><span class="tw-shapes-hint">Grainy, wavy, glass and more</span><span class="tw-shapes-now" data-tw-shape-now></span></summary><div class="tw-shape-groups" data-tw-shapelist></div></details></div>' +
      '<div class="tw-sec"><h3 class="tw-sec-h">Colours</h3><div data-tw-stops></div><div data-tw-sw></div><div class="tw-mesh" data-tw-mesh hidden></div></div>' +
      '<div class="tw-sec" data-tw-anglesec><h3 class="tw-sec-h tw-vh">Direction</h3><div data-tw-angle></div></div>' +
      '<details class="tw-sec tw-fold"><summary>More controls</summary><div class="tw-sliders" data-tw-sliders></div><h4 class="tw-sub-h">Finish</h4><div class="tw-sliders" data-tw-finish></div></details>' +
      '<div class="tw-sec"><h3 class="tw-sec-h">Ready-made</h3><div class="tw-presets" data-tw-presets role="list"></div></div>' +
      '<div class="tw-sec tw-out"><h3 class="tw-sec-h">Size and download</h3>' +
        '<div class="tw-size"><label class="tw-select"><span class="tw-vh">Picture size</span><select data-tw-size aria-label="Picture size"></select></label>' +
        '<label class="tw-num"><span>Width</span><input type="number" min="16" max="8000" step="1" data-tw-w inputmode="numeric"></label><label class="tw-num"><span>Height</span><input type="number" min="16" max="8000" step="1" data-tw-h inputmode="numeric"></label></div>' +
        '<div class="tw-actions">' +
          '<button type="button" class="btn btn-gold tw-dl" data-tw-png>Download PNG</button>' +
          '<button type="button" class="btn tw-dl" data-tw-svg>Download SVG</button>' +
          '<button type="button" class="btn tw-dl" data-tw-css>Copy CSS</button>' +
        '</div>' +
        '<p class="tw-status" data-tw-status role="status" aria-live="polite"></p>' +
        '<pre class="tw-code" data-tw-code tabindex="0" aria-label="CSS for this gradient"></pre>' +
        '<div class="tw-studio"><button type="button" class="btn btn-lg tw-open" data-tw-studio><span>Open in Design Studio</span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg></button><p>Keep editing it as a page background, add text, photos and shapes, or use it as a fill.</p></div>' +
      '</div>' +
    '</div></div>');
  app.appendChild(ui);
  function q(s) { return ui.querySelector(s); }
  var stage = q('[data-tw-stage]'), canvas = q('.tw-canvas'), ptsBox = q('[data-tw-points]'), status = q('[data-tw-status]'), code = q('[data-tw-code]');

  /* ---------- Controls ---------- */
  var types = GE.typeSwitch({ value: S.spec.type, items: TYPES, label: 'Gradient type', onChange: function (id) { setType(id); } });
  q('[data-tw-types]').appendChild(types.el);
  /* The small pictures: drawn when near the screen, in the worker, shown as images (no canvas is kept for any of them), and
     after the big picture, which always goes first. The picture a tile has stays until its new one is ready. */
  function near(n) { var r = n.getBoundingClientRect(), H = window.innerHeight; return r.width > 0 && r.bottom > -H && r.top < 2 * H; }
  var tileIO = 'IntersectionObserver' in window ? new IntersectionObserver(function (es) {
    es.forEach(function (e) { if (e.isIntersecting) { tileIO.unobserve(e.target); drawTile(e.target); } });
  }, { rootMargin: '200px 0px' }) : null;
  function queueTile(b, spec, w, hh) { b._want = { spec: spec, w: w, h: hh }; if (tileIO) { tileIO.unobserve(b); tileIO.observe(b); } else drawTile(b); }
  function drawTile(b) {
    var job = b._want;
    if (!job || b._busy === job) return;
    b._busy = job;
    var again = function () { if (b._busy === job) b._busy = null; if (b._want && tileIO) { tileIO.unobserve(b); tileIO.observe(b); } };
    G.pixelsAsync(job.spec, job.w, job.h, { wanted: function () { return b._want === job && near(b); } }).then(function (px) {
      if (!px) { again(); return null; }
      return G.pictureUrl(px, job.w, job.h).then(function (u) {
        if (b._want !== job || !u) { if (u) URL.revokeObjectURL(u); again(); return; }
        var old = b._url;
        b._url = u; b._want = null; b._busy = null;
        b.querySelector('.tw-pic').style.backgroundImage = 'url("' + u + '")';
        b.classList.add('is-drawn');
        if (old) setTimeout(function () { URL.revokeObjectURL(old); }, 1000);
      });
    }).catch(function () { b._busy = null; });
  }
  /* All shapes: a tile per shape with its own picture, painted in the current colours the first time the list opens. */
  var shapesBox = q('[data-tw-shapes]'), shapeTiles = {}, allTypes = (G.allTypes || G.types || []).slice();
  q('[data-tw-count]').textContent = String(allTypes.length);
  (function drawShapes() {
    var list = q('[data-tw-shapelist]'), groups = {};
    allTypes.forEach(function (t) { var f = FAMILY[t.family] || 'More'; (groups[f] = groups[f] || []).push(t); });
    FAMILY_ORDER.concat(Object.keys(groups).filter(function (f) { return FAMILY_ORDER.indexOf(f) < 0; })).forEach(function (f) {
      if (!groups[f]) return;
      var g = h('<div class="tw-shape-group"><h4 class="tw-sub-h"></h4><div class="tw-shape-grid" role="list"></div></div>');
      g.querySelector('h4').textContent = f;
      groups[f].forEach(function (t) {
        var b = h('<button type="button" class="tw-shape" role="listitem" aria-pressed="false"><i class="tw-pic" aria-hidden="true"></i><span></span></button>');
        b.querySelector('span').textContent = t.name;
        b.setAttribute('data-type', t.id);
        b.addEventListener('click', function () { setType(t.id); });
        shapeTiles[t.id] = b;
        g.querySelector('.tw-shape-grid').appendChild(b);
      });
      list.appendChild(g);
    });
  })();
  var shapesKey = '';
  function paintShapes() {
    if (!shapesBox.open) return;
    var key = S.spec.colors.join() + '|' + (S.spec.stops || []).join();
    if (key === shapesKey) return;
    shapesKey = key;
    allTypes.forEach(function (t) { queueTile(shapeTiles[t.id], G.withType(S.spec, t.id), 72, 54); });
  }
  shapesBox.addEventListener('toggle', paintShapes);
  function markShape() {
    Object.keys(shapeTiles).forEach(function (id) { shapeTiles[id].setAttribute('aria-pressed', String(id === S.spec.type)); });
    var main = TYPES.some(function (x) { return x[0] === S.spec.type; });
    q('[data-tw-shape-now]').textContent = main ? '' : (G.type(S.spec.type) || {}).name || '';
    shapesBox.classList.toggle('has-pick', !main);
    if (!main) shapesBox.open = true;
  }

  var bar = GE.stopBar({ G: G, spec: S.spec, slots: slotsOn(), onInput: function (s) { G.drag(true); set(s, true); }, onCommit: function (s) { G.drag(false); set(s); } });
  q('[data-tw-stops]').appendChild(bar.el);
  var sw = GE.swatches({ label: 'Tap a colour for the selected stop, or drag it onto the bar', colors: swatchColors(), onPick: function (c) { bar.apply(c); }, dropTarget: function () { return bar; } });
  q('[data-tw-sw]').appendChild(sw.el);
  function swatchColors() {
    var out = [], seen = {};
    ['#FFFFFF', '#111113', '#FF5E7E', '#FFB36B', '#FFE27A', '#6EE7B7', '#38BDF8', '#3F67D9', '#7A3CFF', '#F472B6'].concat((G.palettes || []).slice(0, 6).reduce(function (a, p) { return a.concat(p.colors.slice(0, 2)); }, []))
      .forEach(function (c) { var k = GE.hex(c); if (!seen[k] && out.length < 16) { seen[k] = 1; out.push(k); } });
    return out;
  }
  var dial = GE.angleDial({ value: S.spec.angle || 0, label: 'Angle', onInput: function (v) { var n = clone(S.spec); n.angle = v; G.drag(true); set(n, true); }, onCommit: function (v) { G.drag(false); var n = clone(S.spec); n.angle = v; set(n); } });
  q('[data-tw-angle]').appendChild(dial.el);
  var read = GE.readable({ G: G });
  q('[data-tw-read]').appendChild(read.el);

  var sliders = {}, noiseSeg = null;
  function dflt(k, t) { return S.spec[k] != null ? S.spec[k] : t.defaults[k] != null ? t.defaults[k] : (k === 'scale' || k === 'grainSize') ? 1 : 0; }
  function drawSliders() {
    var box = q('[data-tw-sliders]'), fin = q('[data-tw-finish]'), t = G.type(S.spec.type) || { labels: {}, defaults: {} };
    box.innerHTML = ''; fin.innerHTML = ''; sliders = {};
    /* The shape's own controls (named by the shape), then warp; the finish: grain, its size and kind, vignette. */
    var NAMES = { warp: 'Warp', grain: 'Grain', grainSize: 'Grain size', vignette: 'Vignette' };
    ['spread', 'soft', 'scale', 'warp', 'grain', 'grainSize', 'vignette'].forEach(function (k) {
      var lab = NAMES[k] || t.labels[k];
      if (!lab) return;
      if (k === 'grain') { noiseSeg = noiseSwitch(); fin.appendChild(noiseSeg); }
      var mul = 100, v = Math.round(dflt(k, t) * mul);
      var row = h('<label class="tw-range"><span class="tw-range-l"></span><input type="range"><output></output></label>');
      var inp = row.querySelector('input'), out = row.querySelector('output');
      row.querySelector('.tw-range-l').textContent = lab;
      inp.min = SL[k][0]; inp.max = SL[k][1]; inp.step = k === 'scale' ? 5 : 1; inp.value = v;
      inp.setAttribute('aria-label', lab);
      out.textContent = v + '%';
      inp.addEventListener('input', function () { out.textContent = inp.value + '%'; var n = clone(S.spec); n[k] = +inp.value / mul; G.drag(true); set(n, true); });
      inp.addEventListener('change', function () { G.drag(false); var n = clone(S.spec); n[k] = +inp.value / mul; set(n); });
      sliders[k] = { inp: inp, out: out, mul: mul };
      (k === 'grain' || k === 'grainSize' || k === 'vignette' ? fin : box).appendChild(row);
    });
  }
  /* Mono grain (black and white specks) or colour grain (specks in every hue). */
  function noiseSwitch() {
    var seg = GE.typeSwitch({ value: S.spec.noise === 'color' ? 'color' : 'mono', items: [['mono', 'Mono grain'], ['color', 'Colour grain']], label: 'Kind of grain', onChange: function (v) {
      var n = clone(S.spec); n.noise = v; if (n.grainSize == null) n.grainSize = 1; if (!n.grain) n.grain = 0.3; set(n); syncSliders();
    } });
    seg.el.classList.add('tw-noise');
    seg.el.setAttribute('data-tw-noise', '');
    return seg.el;
  }

  /* Ready-made gradients: the studio's looks, a few of each shape (grainy ones included), then the classic gallery's. */
  var presetList = (function () {
    var all = (G.studioPresets || []).filter(function (p) { return p && p.spec; }), pick = [], per = {};
    ['linear', 'mesh', 'blobs', 'spot', 'swirl', 'stripes', 'aurora', 'radial', 'conic'].forEach(function (t) {
      all.filter(function (p) { return p.type === t; }).slice(0, t === 'linear' || t === 'mesh' || t === 'blobs' ? 3 : 2).forEach(function (p) { if (!per[p.id]) { per[p.id] = 1; pick.push(p); } });
    });
    /* One look for each of the other shapes (grain, waves and dunes, silk, holographic and the rest). */
    var seenType = {};
    pick.forEach(function (p) { seenType[p.type] = 1; });
    (G.presets || []).forEach(function (p) {
      var sp = p && (p.spec || p), ty = sp && sp.type;
      if (!ty || seenType[ty] || !G.type(ty)) return;
      seenType[ty] = 1;
      pick.push({ id: p.id || ty, name: p.name || (G.type(ty) || {}).name, type: ty, spec: sp });
    });
    return pick.slice(0, 40);
  })();
  (function drawPresets() {
    var box = q('[data-tw-presets]');
    presetList.forEach(function (p) {
      var b = h('<button type="button" class="tw-preset" role="listitem"><i class="tw-pic" aria-hidden="true"></i><span></span></button>');
      b.querySelector('span').textContent = p.name;
      b.setAttribute('aria-label', 'Use ' + p.name + ', a ' + ((G.type(p.type) || {}).name || p.type).toLowerCase() + ' gradient');
      b.onclick = function () { var n = clone(p.spec); delete n.id; if (!n.kind) n.kind = 'rich'; set(G.clean(n) || n); bar.select(0); };
      box.appendChild(b);
      queueTile(b, p.spec, 96, 96);
    });
  })();

  /* ---------- Size ---------- */
  var sizeSel = q('[data-tw-size]'), wIn = q('[data-tw-w]'), hIn = q('[data-tw-h]');
  SIZES.forEach(function (s, i) { var o = document.createElement('option'); o.value = String(i); o.textContent = s[2]; sizeSel.appendChild(o); });
  sizeSel.appendChild(h('<option value="custom">Your own size</option>'));
  sizeSel.addEventListener('change', function () { if (sizeSel.value === 'custom') { wIn.focus(); return; } var s = SIZES[+sizeSel.value]; setSize(s[0], s[1]); });
  function fromInputs() { setSize(clamp(Math.round(+wIn.value || 0), 16, 8000), clamp(Math.round(+hIn.value || 0), 16, 8000)); }
  wIn.addEventListener('change', fromInputs); hIn.addEventListener('change', fromInputs);
  function setSize(w, hh) {
    S.size = [w, hh];
    wIn.value = w; hIn.value = hh;
    var idx = SIZES.findIndex(function (s) { return s[0] === w && s[1] === hh; });
    sizeSel.value = idx >= 0 ? String(idx) : 'custom';
    q('[data-tw-size-l]').textContent = w + ' × ' + hh + ' px';
    stage.style.aspectRatio = w + ' / ' + hh;
    stage.classList.toggle('is-tall', hh > w * 1.2);
    render();
  }

  /* ---------- Drawing ---------- */
  var seq = 0, sizeObs = null;
  function render() {
    var r = stage.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1);
    var w = Math.max(2, Math.round(r.width * dpr)), hh = Math.max(2, Math.round(r.height * dpr));
    if (canvas.width !== w || canvas.height !== hh) { canvas.width = w; canvas.height = hh; }
    var x = canvas.getContext('2d'), my = ++seq;
    x.clearRect(0, 0, w, hh);
    /* paint() draws a draft now and calls _mark when the full picture is ready. */
    G.paint(x, S.spec, w, hh, { preview: true, slot: 'tp', scene: { _mark: function () { if (my === seq) render(); } } });
  }
  if ('ResizeObserver' in window) { sizeObs = new ResizeObserver(function () { render(); placePoints(); }); sizeObs.observe(stage); }

  /* ---------- Mesh points: drag them on the picture ---------- */
  function meshOn() { return S.spec.type === 'mesh'; }
  function placePoints() {
    ptsBox.innerHTML = '';
    var mb = q('[data-tw-mesh]');
    mb.hidden = !meshOn();
    if (!meshOn()) return;
    var pts = G.meshPoints(S.spec);
    pts.forEach(function (p, i) {
      var b = h('<button type="button" class="tw-pt"><i aria-hidden="true"></i></button>');
      b.style.left = (p.x * 100) + '%'; b.style.top = (p.y * 100) + '%';
      b.style.setProperty('--c', p.color);
      b.setAttribute('aria-label', 'Colour point ' + (i + 1) + ', ' + GE.hex(p.color) + '. Drag, or use the arrow keys, to move it.');
      var d = null;
      b.addEventListener('pointerdown', function (e) {
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        e.preventDefault(); d = e.pointerId; b.setPointerCapture(e.pointerId); b.classList.add('is-drag'); G.drag(true);
      });
      b.addEventListener('pointermove', function (e) {
        if (d !== e.pointerId) return;
        var r = stage.getBoundingClientRect(), nx = clamp((e.clientX - r.left) / r.width, 0, 1), ny = clamp((e.clientY - r.top) / r.height, 0, 1);
        b.style.left = (nx * 100) + '%'; b.style.top = (ny * 100) + '%';
        movePoint(i, nx, ny, true);
      });
      function up(e) { if (d !== e.pointerId) return; d = null; b.classList.remove('is-drag'); G.drag(false); set(S.spec); }
      b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up);
      b.addEventListener('keydown', function (e) {
        var st = e.shiftKey ? 0.05 : 0.01, dx = e.key === 'ArrowLeft' ? -st : e.key === 'ArrowRight' ? st : 0, dy = e.key === 'ArrowUp' ? -st : e.key === 'ArrowDown' ? st : 0;
        if (!dx && !dy) return;
        e.preventDefault();
        var cur = G.meshPoints(S.spec)[i];
        movePoint(i, clamp(cur.x + dx, 0, 1), clamp(cur.y + dy, 0, 1), false);
        placePoints(); var nb = ptsBox.children[i]; if (nb) nb.focus();
      });
      ptsBox.appendChild(b);
    });
    var n = pts.length, max = G.maxPoints || 9;
    mb.innerHTML = '';
    var addB = h('<button type="button" class="btn btn-sm">Add a point</button>'), rmB = h('<button type="button" class="btn btn-sm">Remove a point</button>');
    addB.disabled = n >= max; rmB.disabled = n <= 4;
    addB.onclick = function () { var s = clone(S.spec), p = G.meshPoints(s); if (p.length >= max) return; p.push({ x: 0.5, y: 0.5, color: s.colors[p.length % s.colors.length] }); s.points = p; set(s); };
    rmB.onclick = function () { var s = clone(S.spec), p = G.meshPoints(s); if (p.length <= 4) return; p.pop(); s.points = p; set(s); };
    mb.appendChild(h('<p class="tw-note">' + n + ' of ' + max + ' colour points. Drag the dots on the picture to move the colours.</p>'));
    mb.appendChild(addB); mb.appendChild(rmB);
  }
  function movePoint(i, x, y, live) {
    var s = clone(S.spec), p = G.meshPoints(s);
    if (!p[i]) return;
    p[i].x = Math.round(x * 1000) / 1000; p[i].y = Math.round(y * 1000) / 1000; s.points = p;
    set(s, live, true);
  }

  /* ---------- State ---------- */
  var lastType = S.spec.type;
  function set(spec, live, keepPoints) {
    var c = G.clean(spec);
    if (!c) return;
    S.spec = c;
    if (root.classList.contains('is-ready')) S.touched = true;
    render();
    if (!live) bar.set(c);
    if (c.type !== lastType) { lastType = c.type; afterType(); }
    else if (!live) syncSliders();
    dial.set(c.angle || 0);
    if (!keepPoints && meshOn()) placePoints();
    if (!live) { read.update(c); showCode(); paintShapes(); }
  }
  function setType(id) {
    var n = G.withType(S.spec, id);
    if (id === 'linear' || id === 'radial' || id === 'conic') n.grain = S.spec.grain != null ? Math.min(S.spec.grain, 0.05) : 0;
    else {
      /* The grainy and textured shapes start with their own grain, warp and vignette when the last shape had little or none. */
      var t = G.type(id) || { defaults: {} };
      ['grain', 'warp', 'vignette'].forEach(function (k) { var d = t.defaults[k] || 0; if ((S.spec[k] || 0) < d) n[k] = d; });
    }
    set(n);
  }
  function afterType() {
    types.set(S.spec.type);
    markShape();
    /* Mesh, blobs, stripes and the like: colours take turns, so the bar reorders instead of placing. */
    var fresh = GE.stopBar({ G: G, spec: S.spec, slots: slotsOn(), onInput: function (s) { G.drag(true); set(s, true); }, onCommit: function (s) { G.drag(false); set(s); } });
    bar.el.replaceWith(fresh.el); bar = fresh;
    var t = G.type(S.spec.type) || { labels: {} };
    var lab = t.labels.angle;
    q('[data-tw-anglesec]').hidden = !lab;
    var nd = GE.angleDial({ value: S.spec.angle || 0, label: lab || 'Angle', onInput: function (v) { var n = clone(S.spec); n.angle = v; G.drag(true); set(n, true); }, onCommit: function (v) { G.drag(false); var n = clone(S.spec); n.angle = v; set(n); } });
    dial.el.replaceWith(nd.el); dial = nd;
    drawSliders(); placePoints(); showCode(); read.update(S.spec);
    svgBtn.setAttribute('aria-disabled', String(!GE.svgOf(G, S.spec, 10, 10)));
  }
  function syncSliders() {
    var t = G.type(S.spec.type) || { defaults: {} };
    Object.keys(sliders).forEach(function (k) {
      var s = sliders[k], v = Math.round(dflt(k, t) * s.mul);
      if (document.activeElement !== s.inp) { s.inp.value = v; s.out.textContent = v + '%'; }
    });
  }
  function showCode() {
    var css = GE.cssOf(G, S.spec);
    code.textContent = css ? css.replace(/;\s*$/, ';') : 'CSS cannot draw this shape. Download a PNG instead.';
    code.classList.toggle('is-none', !css);
    cssBtn.setAttribute('aria-disabled', String(!css));
  }

  /* ---------- Output ---------- */
  var pngBtn = q('[data-tw-png]'), svgBtn = q('[data-tw-svg]'), cssBtn = q('[data-tw-css]'), studioBtn = q('[data-tw-studio]');
  function say(msg) { status.textContent = msg; clearTimeout(say.t); say.t = setTimeout(function () { status.textContent = ''; }, 4000); }
  function fileName(ext) { return 'gradient-' + S.spec.type + '-' + S.size[0] + 'x' + S.size[1] + '.' + ext; }
  function save(blob, name) {
    var a = document.createElement('a'), u = URL.createObjectURL(blob);
    a.href = u; a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(u); }, 4000);
  }
  pngBtn.addEventListener('click', function () {
    if (S.busy) return;
    S.busy = true; pngBtn.setAttribute('aria-busy', 'true'); say('Making your PNG…');
    G.renderCanvas(S.spec, S.size[0], S.size[1]).then(function (cv) {
      return new Promise(function (res) { cv.toBlob(res, 'image/png'); });
    }).then(function (b) {
      if (!b) throw new Error('empty');
      save(b, fileName('png')); say('Saved to Downloads: ' + fileName('png'));
    }).catch(function () { say('That picture could not be made. Try a smaller size.'); })
      .then(function () { S.busy = false; pngBtn.removeAttribute('aria-busy'); });
  });
  svgBtn.addEventListener('click', function () {
    var svg = GE.svgOf(G, S.spec, S.size[0], S.size[1]);
    if (!svg) { say('SVG works for linear and radial gradients. Download a PNG for this one.'); return; }
    save(new Blob([svg], { type: 'image/svg+xml' }), fileName('svg')); say('Saved to Downloads: ' + fileName('svg'));
  });
  cssBtn.addEventListener('click', function () {
    var css = GE.cssOf(G, S.spec);
    if (!css) { say('CSS cannot draw this shape. Download a PNG instead.'); return; }
    var done = function () { cssBtn.classList.add('is-done'); cssBtn.textContent = 'Copied!'; say('CSS copied' + (S.spec.grain > 0.05 ? '. CSS has no grain; the PNG keeps it.' : '.')); setTimeout(function () { cssBtn.classList.remove('is-done'); cssBtn.textContent = 'Copy CSS'; }, 1500); };
    var fallback = function () { var r = document.createRange(); r.selectNodeContents(code); var s = getSelection(); s.removeAllRanges(); s.addRange(r); try { document.execCommand('copy'); done(); } catch (e) { say('Select the CSS below and copy it.'); } };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(css).then(done, fallback); else fallback();
  });
  q('[data-tw-shuffle]').addEventListener('click', function () {
    var n = G.shuffle ? G.shuffle(S.spec, rnd()) : clone(S.spec);
    if (TYPES.some(function (x) { return x[0] === S.spec.type; }) && n.type !== S.spec.type) n = G.withType(n, S.spec.type);
    if (S.spec.type !== 'mesh') n.grain = Math.min(n.grain || 0, S.spec.grain || 0.05);
    set(n); bar.select(0);
  });

  /* ---------- Open in Design Studio: the same gradient, at the same size ---------- */
  function handOff(rec) {
    var kv = window.LE && window.LE.safe && window.LE.safe.kv;
    if (kv) return kv.set('handoff', rec);
    return new Promise(function (res, rej) {
      if (!window.indexedDB) { rej(new Error('no IndexedDB')); return; }
      var req = indexedDB.open('localeditor', 1);
      req.onupgradeneeded = function () { if (!req.result.objectStoreNames.contains('kv')) req.result.createObjectStore('kv'); };
      req.onerror = function () { rej(req.error || new Error('no IndexedDB')); };
      req.onsuccess = function () {
        var db = req.result;
        try {
          var tx = db.transaction('kv', 'readwrite');
          tx.objectStore('kv').put(rec, 'handoff');
          tx.oncomplete = function () { db.close(); res(); };
          tx.onerror = tx.onabort = function () { db.close(); rej(tx.error || new Error('not stored')); };
        } catch (e) { db.close(); rej(e); }
      };
    });
  }
  studioBtn.addEventListener('click', function () {
    if (studioBtn.getAttribute('aria-busy') === 'true') return;
    studioBtn.setAttribute('aria-busy', 'true');
    var spec = clone(S.spec);
    handOff({ blob: null, meta: { kind: 'gradient', name: spec.name || 'Gradient', spec: spec, w: S.size[0], h: S.size[1], from: 'gradient-page' }, at: Date.now() }).then(function () {
      try { localStorage.setItem('le-handoff-at', String(Date.now())); } catch (e) { /* the record is enough */ }
      location.href = STUDIO_URL;
    }, function () {
      studioBtn.removeAttribute('aria-busy');
      say('This browser could not pass the gradient to the studio. Opening the studio’s Gradient maker instead.');
      setTimeout(function () { location.href = STUDIO_URL; }, 1200);
    });
  });

  setSize(S.size[0], S.size[1]);
  afterType();
  set(S.spec);
  root.classList.add('is-ready');
  /* A changed gradient is work: a site update (le-pwa.js) waits rather than reloading it away. */
  (function () {
    var reg = function (P) { if (P && P.registerEditor) P.registerEditor({ name: 'Gradient maker', isBusy: function () { return !!S.touched; } }); };
    window.LEPwa ? reg(window.LEPwa) : window.addEventListener('le-pwa-ready', function () { reg(window.LEPwa); }, { once: true });
  })();
  /* For tests and agents: what is on the page now. */
  window.LEGradientPage = { spec: function () { return clone(S.spec); }, set: function (s) { set(s); }, size: function () { return S.size.slice(); }, setSize: setSize };
})();
