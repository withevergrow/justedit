/* JustEdit studio: panels most sessions never open, loaded on demand (docs/LOADING.md, module "panels2" in
   le-studio-lazy.js): Design (text layouts, Resize, Size history), Position (arrange and layers), Your designs, Version history,
   Performance, and the small Apps (watermark, meme, palette, metadata, before/after, upscale, contact sheet).
   The code is moved from le-studio-panels.js unchanged; helpers come from P._u. */
(function () {
  'use strict';
  var P = window.LEStudioPanels;
  var LE = window.LE;
  if (!P || !P._u) return;
  var U = P._u;
  var tabs = U.tabs, grid = U.grid, btn = U.btn, note = U.note, needProject = U.needProject, sizeArt = U.sizeArt, when = U.when,
    projectCard = U.projectCard, noImage = U.noImage, copy = U.copy;
  /* Folds and explainers (contracts 2 and 3): P._fold from le-studio-panels.js; a section if it is missing. */
  function fold(c, title, id, o) { return P._fold ? P._fold(c, title, id, Object.assign({ help: id }, o || {})) : hp(c.ui.section(title), id); }
  function hp(n, id) { if (n && n.setAttribute) n.setAttribute('data-le-help', id); return n; }

  /* ---------- Design: text layouts, Resize and Size history ---------- */
  var TEMPLATES = [
    { id: 'caption', name: 'Bold caption', build: function (W, H, s) {
      return [
        { type: 'shape', shape: 'rectangle', name: 'Shade', x: 0, y: H * 0.55, w: W, h: H * 0.45, fill: { type: 'linear', colors: ['rgba(17,15,23,0)', 'rgba(17,15,23,.82)'], angle: 90 } },
        { type: 'text', text: 'Weekend in the hills', font: 'Plus Jakarta Sans', weight: 800, size: 84, w: 900, color: '#FFFFFF', align: 'left', abs: { x: W * 0.07, y: H * 0.74 } },
        { type: 'text', text: 'A few quiet days, written down.', font: 'Instrument Serif', italic: true, weight: 400, size: 44, w: 900, color: '#F2D594', align: 'left', abs: { x: W * 0.07, y: H * 0.86 } }
      ];
    } },
    { id: 'polaroid', name: 'Polaroid frame', build: function (W, H) {
      var m = Math.min(W, H);
      return [
        { type: 'shape', shape: 'rectangle', name: 'Frame', x: 0, y: 0, w: W, h: H, fill: { type: 'none' }, stroke: { width: m * 0.09, color: '#FBF8F3', join: 'miter' } },
        { type: 'shape', shape: 'rectangle', name: 'Frame bottom', x: 0, y: H - m * 0.2, w: W, h: m * 0.2, fill: { type: 'solid', color: '#FBF8F3' } },
        { type: 'text', text: 'summer ’26', font: 'Caveat', weight: 700, size: 70, w: 700, color: '#17131F', abs: { x: W / 2 - 350 * m / 1080, y: H - m * 0.15 } }
      ];
    } },
    { id: 'quote', name: 'Quote card', build: function (W, H) {
      return [
        { type: 'shape', shape: 'rounded-rectangle', name: 'Card', params: { radius: 40 * Math.min(W, H) / 1080 }, x: W * 0.08, y: H * 0.22, w: W * 0.84, h: H * 0.56, fill: { type: 'solid', color: 'rgba(251,248,243,.92)' }, shadow: { color: 'rgba(23,19,31,.25)', blur: 40, x: 0, y: 18 } },
        { type: 'text', text: '“Simplicity is the ultimate sophistication.”', font: 'Playfair Display', italic: true, weight: 400, size: 64, w: 760, color: '#17131F', lineHeight: 1.25, dy: -30 },
        { type: 'text', text: '— LEONARDO', font: 'Plus Jakarta Sans', weight: 700, size: 26, letterSpacing: 8, w: 760, color: '#B9832F', dy: 130 }
      ];
    } },
    { id: 'sale', name: 'Sale post', build: function (W, H) {
      var m = Math.min(W, H);
      return [
        { type: 'shape', shape: 'burst', name: 'Burst', params: {}, x: W - m * 0.42, y: m * 0.05, w: m * 0.36, h: m * 0.36, fill: { type: 'solid', color: '#E0668E' } },
        { type: 'text', text: '50%\nOFF', font: 'Anton', weight: 400, size: 74, w: 300, color: '#FFFFFF', lineHeight: 1, abs: { x: W - m * 0.42 + m * 0.18 - 150 * m / 1080, y: m * 0.05 + m * 0.18 - 74 * m / 1080 } },
        { type: 'text', text: 'SUMMER SALE', font: 'Bebas Neue', weight: 400, size: 180, w: 1000, color: '#FFFFFF', shadow: { color: 'rgba(23,19,31,.45)', blur: 24, x: 0, y: 8 }, dy: 260 }
      ];
    } },
    { id: 'event', name: 'Event poster', build: function (W, H) {
      return [
        { type: 'shape', shape: 'rectangle', name: 'Tint', x: 0, y: 0, w: W, h: H, fill: { type: 'linear', colors: ['rgba(42,26,62,.75)', 'rgba(116,87,240,.35)'], angle: 90 } },
        { type: 'text', text: 'LIVE IN CONCERT', font: 'Plus Jakarta Sans', weight: 700, size: 30, letterSpacing: 14, w: 900, color: '#F2D594', dy: -200 },
        { type: 'text', text: 'Midnight\nAurora', font: 'Instrument Serif', italic: true, weight: 400, size: 190, w: 960, color: '#FFFFFF', lineHeight: 0.95, dy: -10 },
        { type: 'text', text: 'FRI 14 NOV · THE HALL', font: 'Space Grotesk', weight: 700, size: 34, letterSpacing: 6, w: 900, color: '#FFFFFF', dy: 240 }
      ];
    } },
    { id: 'thumb', name: 'Thumbnail punch', build: function (W, H) {
      var m = Math.min(W, H);
      return [
        { type: 'text', text: 'I TRIED IT', font: 'Anton', weight: 400, size: 200, w: 1000, color: '#FFFFFF', stroke: { width: 10, color: '#17131F' }, rotation: -3, abs: { x: W * 0.05, y: H * 0.08 } },
        { type: 'shape', shape: 'arrow-curved', name: 'Arrow', params: {}, x: W * 0.55, y: H * 0.5, w: m * 0.32, h: m * 0.32, fill: { type: 'solid', color: '#FFB020' } }
      ];
    } },
    { id: 'minimal', name: 'Minimal title', build: function (W, H) {
      return [
        { type: 'text', text: 'the quiet edit', font: 'Cormorant Garamond', italic: true, weight: 400, size: 130, w: 960, color: '#FFFFFF', shadow: { color: 'rgba(0,0,0,.35)', blur: 24, x: 0, y: 4 }, dy: -10 },
        { type: 'shape', shape: 'line', name: 'Rule', x: W / 2 - 80 * Math.min(W, H) / 1080, y: H / 2 + 80 * Math.min(W, H) / 1080, w: 160 * Math.min(W, H) / 1080, h: 10, fill: { type: 'none' }, stroke: { width: 3, color: '#FFFFFF', cap: 'round' } }
      ];
    } },
    { id: 'story', name: 'Story announcement', build: function (W, H) {
      var m = Math.min(W, H);
      return [
        { type: 'text', text: 'NEW', font: 'Plus Jakarta Sans', weight: 800, size: 40, letterSpacing: 10, w: 420, color: '#2C220F', background: { color: '#F2D594', radius: 999, padding: 20 }, abs: { x: W / 2 - 210 * m / 1080, y: H * 0.12 } },
        { type: 'text', text: 'Swipe up\nfor the drop', font: 'Syne', weight: 700, size: 120, w: 960, color: '#FFFFFF', lineHeight: 1, fill: { type: 'linear', colors: ['#FFFFFF', '#F2D594'], angle: 90 }, abs: { x: W / 2 - 480 * m / 1080, y: H * 0.7 } }
      ];
    } }
  ];
  function applyTemplate(c, t) {
    var d = c.doc();
    var W = d.width, H = d.height, s = Math.min(W, H) / 1080;
    var list = t.build(W, H, s);
    c.batch(function () {
      var ids = list.map(function (l) {
        if (l.type === 'text') {
          var spec = Object.assign({ align: 'center' }, l);
          var abs = spec.abs;
          delete spec.abs;
          var id = c.addText(spec);
          if (abs) c.patch(id, { x: abs.x, y: abs.y });
          return id;
        }
        return c.scene.add(l);
      });
      var gid = c.scene.group(ids);
      c.patch(gid, { name: t.name });
      c.scene.select([gid]);
    });
    c.toast('Template added. Everything stays editable');
  }
  function renderTemplates(c, body) {
    if (window.LEStudioCollage && typeof LEStudioCollage.renderCatalog === 'function') {
      try {
        LEStudioCollage.renderCatalog(c, body, { surface: 'design', textTemplates: TEMPLATES, applyText: applyTemplate });
        return;
      } catch (err) { /* keep the original text layouts if the catalog cannot render */ }
    }
    var sec = c.ui.section('Layouts for this page');
    var g = grid('sx-grid-2');
    TEMPLATES.forEach(function (t) {
      var b = c.h('<button type="button" class="sx-tpl sx-tpl-' + t.id + '"><span class="sx-tpl-art" aria-hidden="true"><i></i><i></i><i></i></span><b>' + c.esc(t.name) + '</b></button>');
      b.onclick = function () { if (!c.S.project) { c.useSample().then(function () { applyTemplate(c, t); }); return; } applyTemplate(c, t); };
      g.appendChild(b);
    });
    sec.querySelector('.sx-sec-body').appendChild(g);
    body.appendChild(sec);
    var sec2 = c.ui.section('New design');
    var g2 = grid('sx-grid-2');
    c.SIZES.slice(0, 10).forEach(function (s) {
      var b = c.h('<button type="button" class="sx-size-mini" title="' + c.esc(s.name + ', ' + s.w + ' × ' + s.h) + '">' + sizeArt(s.w, s.h, 32, 32) + '<span><b>' + c.esc(s.name) + '</b><small>' + s.w + ' × ' + s.h + '</small></span></button>');
      b.onclick = function () { c.newDesign(s.w, s.h, s.name); };
      g2.appendChild(b);
    });
    sec2.querySelector('.sx-sec-body').appendChild(g2);
    body.appendChild(sec2);
  }
  var customSize = null;   /* Design → Resize custom form: { key: project id, w, h, lock } */
  function renderSizes(c, body) {
    if (needProject(c, body)) return;
    var d = c.doc();
    var st = c.studio();
    var opts = c.size.opts();
    var base = c.baseLayer();
    var orig = st.originalSize;
    var head = c.h('<div class="sx-cur-size"><div><span class="sx-eyebrow">Current page</span><strong>' + d.width + ' × ' + d.height + ' px</strong>' + (orig ? '<small>Original ' + orig.w + ' × ' + orig.h + '</small>' : '') + '</div></div>');
    head.appendChild(btn(c, 'Reset to original', 'reset', 'btn btn-ghost btn-sm', function () { c.size.reset(); }));
    var how = hp(c.ui.section('How content adapts'), 'resize.adapt');
    var hb = how.querySelector('.sx-sec-body');
    if (base) {
      hb.appendChild(c.ui.seg([['cover', 'Fill', 'fit'], ['contain', 'Fit', 'frame'], ['stretch', 'Stretch', 'resize']], opts.fit, function (v) {
        st.fit = v;
        if (c.S.preview && c.S.preview.target) c.size.preview(c.S.preview.target.W, c.S.preview.target.H, c.S.preview.target.label, { fit: v });
        focal.hidden = v !== 'cover';
      }));
      var focal = focalPad(c, st);
      focal.hidden = opts.fit !== 'cover';
      hb.appendChild(focal);
    }
    hb.appendChild(hp(c.ui.toggle('Scale content', opts.scaleContent, function (v) {
      st.scaleContent = v;
      if (c.S.preview && c.S.preview.target) c.size.preview(c.S.preview.target.W, c.S.preview.target.H, c.S.preview.target.label, { scaleContent: v });
    }, 'Text, shapes and stickers grow or shrink with the page.'), 'resize.scale'));
    hb.appendChild(hp(c.ui.toggle('Resize from current result', c.size.chain(), function (v) { c.size.setChain(v); }, 'Off: every size is rendered fresh from your original photo.'), 'resize.chain'));
    /* Order: the sizes, a size of your own, then how content adapts and the current size (what most people never need). */
    var presets = c.ui.section('All sizes', '<button type="button" class="sx-link" data-compare>Compare sizes</button>');
    presets.querySelector('[data-compare]').onclick = function () { compareModal(c); };
    hp(presets, 'resize.sizes');
    var pb = presets.querySelector('.sx-sec-body');
    var groups = {};
    c.SIZES.forEach(function (s) { (groups[s.group] = groups[s.group] || []).push(s); });
    var hoverT = 0;
    var pinned = c.S.preview && c.S.preview.target ? c.S.preview.target.label : null;
    Object.keys(groups).forEach(function (gname) {
      pb.appendChild(c.h('<h4 class="sx-sub">' + c.esc(gname) + '</h4>'));
      var g = grid('sx-grid-2 sx-sizes');
      groups[gname].forEach(function (s) {
        var cur = s.w === d.width && s.h === d.height;
        var b = c.h('<button type="button" class="sx-size-mini' + (cur ? ' is-current' : '') + (pinned === s.name ? ' is-pinned' : '') + '" title="' + c.esc(s.name + ', ' + s.w + ' × ' + s.h + (cur ? ' (current)' : '')) + '">' + sizeArt(s.w, s.h, 32, 32) + '<span><b>' + c.esc(s.name) + '</b><small>' + s.w + ' × ' + s.h + (cur ? ' · current' : '') + '</small></span></button>');
        b.addEventListener('mouseenter', function (e) {
          if (e.pointerType === 'touch' || !window.matchMedia('(hover: hover)').matches) return;
          if (pinned) return;
          clearTimeout(hoverT);
          hoverT = setTimeout(function () { c.size.preview(s.w, s.h, s.name); }, 220);
        });
        b.addEventListener('mouseleave', function () {
          clearTimeout(hoverT);
          if (!pinned && c.S.preview && c.S.preview.type === 'size') hoverT = setTimeout(function () { if (!pinned) c.size.cancel(); }, 160);
        });
        b.onclick = function () {
          clearTimeout(hoverT);
          pinned = s.name;
          g.parentNode.querySelectorAll('.is-pinned').forEach(function (x) { x.classList.remove('is-pinned'); });
          b.classList.add('is-pinned');
          c.size.preview(s.w, s.h, s.name);
        };
        g.appendChild(b);
      });
      pb.appendChild(g);
    });
    body.appendChild(presets);

    var custom = hp(c.ui.section('Custom size'), 'resize.custom');
    /* The typed size and the lock survive a re-render of this panel (a hover preview, an autosave): before, every
       re-render rebuilt the form with the lock on and the current size, so "Preview size" read 1080 × 1080. */
    var base = c.S.preview && c.S.preview.pre ? c.S.preview.pre : d;   /* the size before any preview */
    var key = (c.S.project ? c.S.project.id : '') + '|' + base.width + 'x' + base.height;
    var cs = customSize && customSize.key === key ? customSize : (customSize = { key: key, w: d.width, h: d.height, lock: true });
    var form = c.h('<form class="sx-form"><div class="sx-wh"><label>Width<input class="sx-input" type="number" min="16" max="16000" value="' + cs.w + '"></label><button type="button" class="sx-iconbtn sx-ratio-lock" aria-pressed="' + cs.lock + '" aria-label="Lock aspect ratio">' + c.ic('lock') + '</button><label>Height<input class="sx-input" type="number" min="16" max="16000" value="' + cs.h + '"></label></div><div class="sx-row-end"><button type="submit" class="btn btn-gold btn-sm">Preview size</button></div></form>');
    var ins = form.querySelectorAll('input');
    var lock = form.querySelector('.sx-ratio-lock');
    var ratio = (Number(cs.w) / Number(cs.h)) || d.width / d.height;
    function keep() { cs.w = ins[0].value; cs.h = ins[1].value; cs.lock = lock.getAttribute('aria-pressed') === 'true'; }
    lock.onclick = function () { lock.setAttribute('aria-pressed', lock.getAttribute('aria-pressed') === 'true' ? 'false' : 'true'); ratio = Number(ins[0].value) / Number(ins[1].value) || 1; keep(); };
    ins[0].addEventListener('input', function () { if (lock.getAttribute('aria-pressed') === 'true') ins[1].value = Math.round(Number(ins[0].value) / ratio) || ''; keep(); });
    ins[1].addEventListener('input', function () { if (lock.getAttribute('aria-pressed') === 'true') ins[0].value = Math.round(Number(ins[1].value) * ratio) || ''; keep(); });
    form.onsubmit = function (e) {
      e.preventDefault();
      var w = c.clamp(Math.round(Number(ins[0].value) || 0), 16, 16000), h = c.clamp(Math.round(Number(ins[1].value) || 0), 16, 16000);
      pinned = 'Custom';
      c.size.preview(w, h, 'Custom ' + w + ' × ' + h);
    };
    custom.querySelector('.sx-sec-body').appendChild(form);
    body.appendChild(custom);
    body.appendChild(how);
    body.appendChild(head);
    body.appendChild(note(c, (c.say ? c.say('Hover a size to preview it, click to pin it, then choose “Use this size”. Your original photo is never changed.', 'Tap a size to preview it, then choose “Use this size”. Your original photo is never changed.') : 'Hover a size to preview it, click to pin it, then choose “Use this size”. Your original photo is never changed.')));
  }
  function focalPad(c, st) {
    var base = c.baseLayer();
    var wrap = c.h('<div class="sx-focal"><div class="sx-focal-pad" role="slider" tabindex="0" aria-label="Focal point: drag to choose what stays in frame"><canvas></canvas><i class="sx-focal-dot"></i></div><small>Drag the dot to choose what stays in frame when filling a new size.</small></div>');
    var m = base && c.mem[base.src];
    var cv = wrap.querySelector('canvas');
    if (m) {
      var reg = st.baseRegion || { x: 0, y: 0, w: 1, h: 1 };
      var sw = m.canvas.width * reg.w, sh = m.canvas.height * reg.h;
      var s = Math.min(240 / sw, 140 / sh);
      cv.width = Math.max(1, Math.round(sw * s));
      cv.height = Math.max(1, Math.round(sh * s));
      cv.getContext('2d').drawImage(m.canvas, m.canvas.width * reg.x, m.canvas.height * reg.y, sw, sh, 0, 0, cv.width, cv.height);
    }
    var pad = wrap.querySelector('.sx-focal-pad');
    var dot = wrap.querySelector('.sx-focal-dot');
    var f = st.focal || { x: 0.5, y: 0.5 };
    function paint() { dot.style.left = (f.x * 100) + '%'; dot.style.top = (f.y * 100) + '%'; }
    function apply() {
      st.focal = { x: Math.round(f.x * 1000) / 1000, y: Math.round(f.y * 1000) / 1000 };
      var p = c.S.preview;
      if (p && p.target) c.size.preview(p.target.W, p.target.H, p.target.label, { focal: st.focal });
    }
    var raf = 0;
    function at(e) {
      var r = cv.getBoundingClientRect();
      f = { x: c.clamp((e.clientX - r.left) / r.width, 0, 1), y: c.clamp((e.clientY - r.top) / r.height, 0, 1) };
      paint();
      if (!raf) raf = requestAnimationFrame(function () { raf = 0; apply(); });
    }
    /* A mouse or a pen drags anywhere on the picture. A finger drags the dot (any way) or taps the picture; a finger that
       comes down on the picture and moves up or down is scrolling the panel (the picture is touch-action pan-y, the dot
       none), and the point is left where it was. */
    var down = false, tap = null;
    pad.addEventListener('pointerdown', function (e) {
      if (e.pointerType === 'touch' && e.target !== dot) { tap = { x: e.clientX, y: e.clientY, f: f }; return; }
      down = true; tap = null;
      try { pad.setPointerCapture(e.pointerId); } catch (err) {}
      at(e);
    });
    pad.addEventListener('pointermove', function (e) {
      if (down) { at(e); return; }
      if (tap && Math.abs(e.clientX - tap.x) > 8 && Math.abs(e.clientX - tap.x) > Math.abs(e.clientY - tap.y)) at(e);   /* sideways: the point follows */
    });
    pad.addEventListener('pointerup', function (e) { if (tap) at(e); down = false; tap = null; });
    pad.addEventListener('pointercancel', function () {
      if (tap && tap.f !== f) { f = tap.f; paint(); apply(); }   /* the browser took it for a scroll */
      down = false; tap = null;
    });
    pad.addEventListener('keydown', function (e) {
      var step = e.shiftKey ? 0.1 : 0.02;
      if (e.key === 'ArrowLeft') f.x = c.clamp(f.x - step, 0, 1);
      else if (e.key === 'ArrowRight') f.x = c.clamp(f.x + step, 0, 1);
      else if (e.key === 'ArrowUp') f.y = c.clamp(f.y - step, 0, 1);
      else if (e.key === 'ArrowDown') f.y = c.clamp(f.y + step, 0, 1);
      else return;
      e.preventDefault();
      paint();
      apply();
    });
    paint();
    return wrap;
  }
  function compareModal(c) {
    var picks = ['ig-post', 'ig-story', 'yt-thumb', 'pin'];
    var body = c.h('<div class="sx-compare"><div class="sx-chips"></div><div class="sx-compare-grid"></div><p class="sx-note">Every option is rendered from the same document and your original photo.</p></div>');
    var chips = body.querySelector('.sx-chips');
    var out = body.querySelector('.sx-compare-grid');
    c.SIZES.forEach(function (s) {
      var b = c.h('<button type="button" class="sx-chip" aria-pressed="' + (picks.indexOf(s.id) >= 0) + '">' + c.esc(s.name) + '</button>');
      b.onclick = function () {
        var on = picks.indexOf(s.id) >= 0;
        if (on) picks = picks.filter(function (x) { return x !== s.id; });
        else { if (picks.length >= 4) picks.shift(); picks.push(s.id); }
        chips.querySelectorAll('.sx-chip').forEach(function (x, i) { x.setAttribute('aria-pressed', picks.indexOf(c.SIZES[i].id) >= 0); });
        run();
      };
      chips.appendChild(b);
    });
    var token = 0;
    function run() {
      var my = ++token;
      out.innerHTML = '<div class="sx-loading">Rendering…</div>';
      var list = picks.map(function (id) { return c.SIZES.filter(function (s) { return s.id === id; })[0]; });
      c.size.compare(list).then(function (res) {
        if (my !== token) return;
        out.innerHTML = '';
        res.forEach(function (r) {
          var card = c.h('<figure class="sx-compare-card"><div class="sx-compare-art"></div><figcaption><b>' + c.esc(r.size.name) + '</b><small>' + r.size.w + ' × ' + r.size.h + '</small></figcaption></figure>');
          r.canvas.className = 'sx-compare-img';
          card.querySelector('.sx-compare-art').appendChild(r.canvas);
          var use = btn(c, 'Use this', 'check', 'btn btn-gold btn-sm', function () { c.closeModal(); c.size.apply(r.size.w, r.size.h, r.size.name); });
          card.querySelector('figcaption').appendChild(use);
          out.appendChild(card);
        });
      }).catch(function (err) { out.innerHTML = ''; out.appendChild(note(c, err.message || 'Could not render previews.')); });
    }
    c.openModal('Compare <em>sizes</em>', body, { wide: true });
    run();
  }
  function renderSizeHistory(c, body) {
    if (needProject(c, body)) return;
    var list = (c.S.project.sizeHistory || []).slice().reverse();
    var top = c.h('<div class="sx-row-between"></div>');
    top.appendChild(hp(btn(c, 'Reset to original size', 'reset', 'btn btn-ghost btn-sm', function () { c.size.reset(); }), 'resize.history'));
    body.appendChild(top);
    if (!list.length) { body.appendChild(note(c, 'No resizes yet. Each size you apply is recorded here so you can step back to any of them.')); return; }
    var ul = c.h('<ol class="sx-hist"></ol>');
    list.forEach(function (e) {
      var li = c.h('<li class="sx-hist-item' + (e.reverted ? ' is-reverted' : '') + '"><span class="sx-hist-ic">' + c.ic(e.type === 'revert' ? 'reset' : 'resize') + '</span><span class="sx-hist-txt"><b>' + c.esc(e.label || 'Resize') + '</b><small>' + e.from.w + '×' + e.from.h + ' → ' + e.to.w + '×' + e.to.h + ' · ' + ({ cover: 'Fill', contain: 'Fit', stretch: 'Stretch' }[e.fit] || 'Fill') + ' · from ' + (e.source === 'current' ? 'current result' : 'original') + ' · ' + when(e.at) + '</small></span></li>');
      if (e.before) li.appendChild(btn(c, e.reverted ? 'Reverted' : 'Revert', null, 'btn btn-ghost btn-sm', function () { c.size.revert(e.id); }));
      ul.appendChild(li);
    });
    body.appendChild(ul);
  }
  P._templates = renderTemplates;
  P._sizes = renderSizes;
  P._sizeHistory = renderSizeHistory;

  /* ---------- Layers / Position ---------- */
  var TYPE_IC = { image: 'image', text: 'text', shape: 'shapes', svg: 'emoji', path: 'pen', group: 'group' };
  P.layers = {
    /* Titled Layers (WP4); the Arrange tab, which a multi-selection opens, is titled Position. */
    title: function (c, o) { return o && o.tab === 'arrange' ? 'Position' : 'Layers'; }, eyebrow: 'Layers and arrange', select: true, doc: true,
    render: function (c, body, o) {
      var tab = o.tab === 'arrange' ? 'arrange' : 'layers';
      if (LE.pk) LE.pk.seg(LE.pk.sticky(body), [{ id: 'layers', label: 'Layers' }, { id: 'arrange', label: 'Arrange' }], { value: tab, label: 'Layers and arrange', onChange: function (t) { c.S.panelOpts.tab = t; c.renderPanel(true); } });
      else tabs(c, body, [['layers', 'Layers'], ['arrange', 'Arrange']], tab, function (t) { c.S.panelOpts.tab = t; c.renderPanel(true); });
      if (needProject(c, body)) return;
      if (tab === 'arrange') return arrange(c, body);
      layerList(c, body);
    }
  };
  function arrange(c, body) {
    var ids = c.sel();
    if (!ids.length) { body.appendChild(note(c, 'Select something on the canvas to align, order or position it.')); return; }
    var s = hp(c.ui.section('Layer order'), 'layers.order');
    var g = grid('sx-grid-2');
    [['front', 'Bring to front', 'front'], ['forward', 'Forward', 'front'], ['backward', 'Backward', 'back2'], ['back', 'Send to back', 'back2']].forEach(function (x) {
      g.appendChild(btn(c, x[1], x[2], 'sx-arr', function () { ids.forEach(function (id) { c.scene.order(id, x[0]); }); }));
    });
    s.querySelector('.sx-sec-body').appendChild(g);
    body.appendChild(s);
    var s2 = hp(c.ui.section(ids.length > 1 ? 'Align to selection' : 'Align to page'), 'layers.align');
    var g2 = grid('sx-grid-3');
    [['left', 'Left', 'alL'], ['center', 'Center', 'alC'], ['right', 'Right', 'alR'], ['top', 'Top', 'alT'], ['middle', 'Middle', 'alM'], ['bottom', 'Bottom', 'alB']].forEach(function (x) {
      g2.appendChild(btn(c, x[1], x[2], 'sx-arr', function () { c.scene.align(ids, x[0], ids.length > 1 ? 'selection' : 'page'); }));
    });
    s2.querySelector('.sx-sec-body').appendChild(g2);
    if (ids.length > 2) {
      var g3 = grid('sx-grid-2');
      g3.appendChild(hp(btn(c, 'Space horizontally', 'distH', 'sx-arr', function () { c.scene.distribute(ids, 'h'); }), 'layers.distribute'));
      g3.appendChild(hp(btn(c, 'Space vertically', 'distV', 'sx-arr', function () { c.scene.distribute(ids, 'v'); }), 'layers.distribute'));
      s2.querySelector('.sx-sec-body').appendChild(g3);
    }
    body.appendChild(s2);
    if (ids.length === 1) {
      var l = c.L(ids[0]);
      var forced = l.type === 'image' || l.type === 'svg' || l.type === 'group';
      var lockAsp = forced || c.lsGet('le-studio-lockaspect', false);
      /* Exact numbers are for fine work: they wait in a fold; the aspect lock sits at the top of it. */
      var s3 = fold(c, 'Size & position', 'layers.position');
      s3.querySelector('.sx-sec-body').appendChild(c.h('<div class="sx-row-end"><button type="button" class="sx-iconbtn sx-lockasp" aria-pressed="' + lockAsp + '" aria-label="Lock aspect ratio" title="' + (forced ? 'Photos and graphics always keep their proportions' : 'Lock aspect ratio') + '"' + (forced ? ' disabled' : '') + '>' + c.ic(lockAsp ? 'lock' : 'unlock') + '</button></div>'));
      var lk = s3.querySelector('.sx-lockasp');
      lk.onclick = function () { lockAsp = !lockAsp; c.lsSet('le-studio-lockaspect', lockAsp); lk.setAttribute('aria-pressed', lockAsp); lk.innerHTML = c.ic(lockAsp ? 'lock' : 'unlock'); };
      var f = c.h('<div class="sx-xywh"></div>');
      [['w', 'W'], ['h', 'H'], ['x', 'X'], ['y', 'Y'], ['rotation', '°']].forEach(function (x) {
        var lab = c.h('<label><span>' + x[1] + '</span><input class="sx-input" type="number" step="1" inputmode="decimal" data-k="' + x[0] + '" aria-label="' + ({ w: 'Width', h: 'Height', x: 'X position', y: 'Y position', rotation: 'Rotation in degrees' })[x[0]] + '" value="' + Math.round(l[x[0]] || 0) + '"></label>');
        lab.querySelector('input').addEventListener('change', function (e) {
          var v = Number(e.target.value);
          if (!isFinite(v)) return;
          var p = {};
          if (x[0] === 'w' || x[0] === 'h') {
            var cur = c.L(ids[0]);
            var r = cur.w / cur.h;
            v = Math.max(1, v);
            if (lockAsp) { p.w = x[0] === 'w' ? v : v * r; p.h = x[0] === 'h' ? v : v / r; }
            else p[x[0]] = v;
          } else p[x[0]] = x[0] === 'rotation' ? ((v % 360) + 360) % 360 : v;
          c.patch(ids, p);
          var now = c.L(ids[0]);
          f.querySelectorAll('input').forEach(function (inp) { inp.value = Math.round(now[inp.getAttribute('data-k')] || 0); });
        });
        f.appendChild(lab);
      });
      s3.querySelector('.sx-sec-body').appendChild(f);
      var fl = c.h('<div class="sx-row"></div>');
      fl.appendChild(hp(btn(c, 'Flip horizontal', 'flip', 'btn btn-ghost btn-sm', function () { var cur = c.L(ids[0]); c.patch(ids, { flipX: !cur.flipX }); }), 'layers.flip'));
      fl.appendChild(btn(c, 'Flip vertical', 'flipV', 'btn btn-ghost btn-sm', function () { var cur = c.L(ids[0]); c.patch(ids, { flipY: !cur.flipY }); }));
      s3.querySelector('.sx-sec-body').appendChild(fl);
      body.appendChild(s3);
    }
  }
  function layerList(c, body) {
    var d = c.doc();
    var selIds = c.sel();
    var ul = c.h('<ol class="sx-layers" aria-label="Layers, top first"></ol>');
    var byGroup = {};
    d.layers.forEach(function (l) { if (l.groupId) (byGroup[l.groupId] = byGroup[l.groupId] || []).push(l); });
    var top = d.layers.filter(function (l) { return !l.groupId; }).reverse();
    var shut = c.S.layerShut = c.S.layerShut || {};   /* group id -> true: its layers are folded away */
    function item(l, depth) {
      var li = c.h('<li class="sx-layer' + (selIds.indexOf(l.id) >= 0 ? ' is-on' : '') + (l.visible === false ? ' is-hidden' : '') + (l.type === 'group' ? ' is-group' : '') + '" data-id="' + c.esc(l.id) + '" data-parent="' + c.esc(l.groupId || '') + '" style="--depth:' + depth + '">' + (l.type === 'group' ? '<button type="button" class="sx-layer-chev" aria-expanded="' + !shut[l.id] + '" aria-label="' + (shut[l.id] ? 'Show' : 'Hide') + ' the layers in ' + c.esc(shownName(l)) + '">' + c.ic('right') + '</button>' : '') + '<span class="sx-layer-grip" aria-hidden="true">⋮⋮</span><span class="sx-layer-thumb">' + c.ic(TYPE_IC[l.type] || 'layers') + '</span><button type="button" class="sx-layer-name">' + c.esc(shownName(l)) + '</button><button type="button" class="sx-iconbtn sx-layer-eye" aria-label="' + (l.visible === false ? 'Show' : 'Hide') + ' layer" title="' + (l.visible === false ? 'Show' : 'Hide') + ' layer" aria-pressed="' + (l.visible !== false) + '">' + c.ic(l.visible === false ? 'eyeOff' : 'eye') + '</button><button type="button" class="sx-iconbtn sx-layer-lock" aria-label="' + (l.locked ? 'Unlock' : 'Lock') + ' layer" title="' + (l.locked ? 'Unlock' : 'Lock') + ' layer" aria-pressed="' + !!l.locked + '">' + c.ic(l.locked ? 'lock' : 'unlock') + '</button></li>');
      if (l.type === 'image') c.thumbUrl(l.src).then(function (u) { if (u) li.querySelector('.sx-layer-thumb').innerHTML = '<img alt="" src="' + u + '">'; });
      if (l.type === 'text') li.querySelector('.sx-layer-thumb').innerHTML = '<b style="font-family:' + c.esc(c.fontCss(l.font)) + '">Aa</b>';
      if (l.type === 'shape' || l.type === 'path') li.querySelector('.sx-layer-thumb').style.color = l.type === 'path' ? l.color : (l.fill && (l.fill.color || (l.fill.colors && l.fill.colors[0]))) || '';
      var chev = li.querySelector('.sx-layer-chev');
      if (chev) chev.onclick = function () { if (shut[l.id]) delete shut[l.id]; else shut[l.id] = true; c.renderPanel(true); };
      var nameBtn = li.querySelector('.sx-layer-name');
      nameBtn.onclick = function (e) {
        var cur = c.sel(), list = li.parentNode, anchor = c.__layerAnchor;
        if (e.shiftKey && anchor && anchor !== l.id && list) {
          var ids = Array.prototype.map.call(list.querySelectorAll('[data-id]'), function (n) { return n.getAttribute('data-id'); });
          var a = ids.indexOf(anchor), b = ids.indexOf(l.id);
          if (a >= 0 && b >= 0) { c.scene.select(ids.slice(Math.min(a, b), Math.max(a, b) + 1)); return; }
        }
        if (e.shiftKey || e.ctrlKey || e.metaKey) c.scene.select(cur.indexOf(l.id) >= 0 ? cur.filter(function (x) { return x !== l.id; }) : cur.concat([l.id]));
        else c.scene.select([l.id]);
        c.__layerAnchor = l.id;
      };
      nameBtn.ondblclick = function () {
        var input = c.h('<input class="sx-input sx-layer-rename" maxlength="60" value="' + c.esc(shownName(l)) + '" aria-label="Layer name">');
        nameBtn.replaceWith(input);
        input.focus();
        input.select();
        function done() { var v = input.value.trim(); if (v) c.patch(l.id, { name: v }); c.renderPanel(true); }
        input.addEventListener('blur', done);
        input.addEventListener('keydown', function (e) { if (e.key === 'Enter') input.blur(); if (e.key === 'Escape') { input.value = ''; input.blur(); } });
      };
      li.querySelector('.sx-layer-eye').onclick = function () { c.patch(l.id, { visible: l.visible === false }); };
      li.querySelector('.sx-layer-lock').onclick = function () { c.scene.lock(l.id, !l.locked); c.renderPanel(true); };
      ul.appendChild(li);
      if (l.type === 'group' && !shut[l.id]) (byGroup[l.id] || []).slice().reverse().forEach(function (k2) { item(k2, depth + 1); });
    }
    top.forEach(function (l) { item(l, 0); });
    if (!d.layers.length) body.appendChild(note(c, 'Nothing on this page yet.'));
    body.appendChild(ul);
    reorder(c, ul);
    /* The page itself, under every layer: what its background is, and the way to take a picture, pattern or gradient away. */
    var pb = d.background || {}, sp = pb.spec && pb.spec.kind;
    var hasArt = d.layers.some(function (l) { return c.isBgLayer && c.isBgLayer(l); });
    var what = hasArt ? 'Waves or blobs' : pb.type === 'image' ? (sp === 'texture' ? 'Texture' : 'Photo') : sp === 'motif' || sp === 'pattern' ? 'Pattern' : pb.type === 'gradient' || sp ? 'Gradient' : 'Plain colour';
    var pageRow = c.h('<div class="sx-row-between sx-layers-bg"><span class="sx-note">Page background: <b></b></span></div>');
    var kept = window.LEStudioBgKeep && window.LEStudioBgKeep.describe ? window.LEStudioBgKeep.describe(c) : null;   /* a map, a 3D object, a drawing: say so, and offer its editor */
    if (kept && kept.name && kept.kind !== 'colour') what = kept.name;
    pageRow.querySelector('b').textContent = what;
    if (kept && kept.editable && kept.kind !== 'colour') pageRow.appendChild(btn(c, kept.editLabel, 'adjust', 'btn btn-ghost btn-sm sx-layers-bgedit', function () { window.LEStudioBgKeep.edit(c); }));
    if (c.bgRemovable && c.bgRemovable()) pageRow.appendChild(btn(c, 'Remove background', 'trash', 'btn btn-ghost btn-sm sx-layers-bgrm', function () { c.removeBackground(); }));
    else pageRow.appendChild(btn(c, 'Change background', 'background', 'btn btn-ghost btn-sm', function () { c.openPanel('background'); }));
    body.appendChild(pageRow);
    var tools = c.h('<div class="sx-row-between"></div>');
    if (selIds.length > 1) tools.appendChild(hp(btn(c, 'Group', 'group', 'btn btn-ghost btn-sm', function () { c.scene.group(selIds); }), 'layers.group'));
    var one = c.one();
    if (one && one.type === 'group') tools.appendChild(btn(c, 'Ungroup', 'ungroup', 'btn btn-ghost btn-sm', function () { c.scene.ungroup(one.id); }));
    if (tools.children.length) body.appendChild(tools);
    body.appendChild(note(c, (c.say ? c.say('Drag to reorder. Double-click a name to rename. Shift-click to select several.', 'Drag to reorder. Double-tap a name to rename. Tap and hold a layer on the canvas to select several.') : 'Drag to reorder. Double-click a name to rename. Shift-click to select several.')));
  }
  function labelOf(l) {
    if (l.type === 'text') return String(l.text || 'Text').split('\n')[0].slice(0, 28);
    return ({ image: 'Photo', shape: 'Shape', svg: 'Graphic', path: 'Drawing', group: 'Group' })[l.type] || 'Layer';
  }
  function shownName(l) {
    /* A template's slot name ("headline", "sub") means nothing to people: its words are shown instead. */
    if (l.type === 'text' && (!l.name || /^Text \d+$/.test(l.name) || l.name === l.id)) return labelOf(l);
    return l.name || labelOf(l);
  }
  function reorder(c, ul) {
    var drag = null;
    ul.addEventListener('pointerdown', function (e) {
      var grip = e.target.closest('.sx-layer-grip');
      if (!grip) return;
      var li = grip.closest('.sx-layer');
      e.preventDefault();
      drag = { li: li, id: li.getAttribute('data-id'), y: e.clientY };
      c.S.panelDrag = true;
      li.classList.add('is-drag');
      ul.setPointerCapture(e.pointerId);
    });
    ul.addEventListener('pointermove', function (e) {
      if (!drag) return;
      drag.li.style.transform = 'translateY(' + (e.clientY - drag.y) + 'px)';
      var items = [].slice.call(ul.querySelectorAll('.sx-layer')).filter(function (x) { return x !== drag.li && x.getAttribute('data-parent') === drag.li.getAttribute('data-parent'); });   /* rows of the same group (or the top level) */
      items.forEach(function (x) { x.classList.remove('is-over-top', 'is-over-bottom'); });
      var tgt = items.filter(function (x) { var r = x.getBoundingClientRect(); return e.clientY >= r.top && e.clientY <= r.bottom; })[0];
      if (tgt) { var r = tgt.getBoundingClientRect(); tgt.classList.add(e.clientY < r.top + r.height / 2 ? 'is-over-top' : 'is-over-bottom'); }
      drag.target = tgt || null;
      drag.after = tgt ? e.clientY >= tgt.getBoundingClientRect().top + tgt.getBoundingClientRect().height / 2 : false;
    });
    function end() {
      if (!drag) return;
      var d = drag;
      drag = null;
      c.S.panelDrag = false;
      if (d.target) {
        var layers = c.doc().layers;
        var tid = d.target.getAttribute('data-id');
        var ti = -1;
        layers.forEach(function (l, i) { if (l.id === tid) ti = i; });
        var fi = -1;
        layers.forEach(function (l, i) { if (l.id === d.id) fi = i; });
        if (ti >= 0 && fi >= 0) {
          var dest = d.after ? ti : ti + 1;
          if (fi < dest) dest -= 1;
          if (d.after && fi > ti) dest = ti;
          if (!d.after && fi < ti) dest = ti;
          if (d.after && fi < ti) dest = ti - 1;
          c.scene.order(d.id, c.clamp(dest, 0, layers.length - 1));
        }
      }
      c.renderPanel(true);
    }
    ul.addEventListener('pointerup', end);
    ul.addEventListener('pointercancel', end);
  }

  /* ---------- Projects ---------- */
  P.projects = {
    title: 'Your designs', eyebrow: 'Saved on this device', keep: false,   /* lists what is stored: always built fresh (le-studio.js KEEP) */
    render: function (c, body) {
      var top = c.h('<div class="sx-row-between"></div>');
      top.appendChild(btn(c, 'New design', 'plus', 'btn btn-gold btn-sm', function () { c.cmd('newDesign'); }));
      top.appendChild(hp(btn(c, 'Open a saved file', 'file', 'btn btn-ghost btn-sm', function () { c.pickFiles('project'); }), 'projects.import'));
      body.appendChild(top);
      if (c.S.project) {
        var cur = c.h('<div class="sx-row-between"></div>');
        cur.appendChild(hp(btn(c, 'Save a version', 'save', 'btn btn-ghost btn-sm', function () { c.checkpoint(); }), 'projects.version'));
        cur.appendChild(hp(btn(c, 'Export this design', 'share', 'btn btn-ghost btn-sm', function () { c.exportProject(); }), 'projects.export'));
        body.appendChild(cur);
      }
      body.appendChild(btn(c, 'Back up all designs', 'save', 'btn btn-ghost btn-sm', function () { c.cmd('backupAll'); }));
      /* The list reads only the small design cards (name, size, thumbnail); a design is read when it is opened. The find
         field shows past six designs: drawn at once (disabled) when the last visit had that many, so nothing moves. */
      var known = LE.project.knownCount ? LE.project.knownCount() : 0;
      var find = c.h('<div class="sx-proj-find"' + (known > 6 ? '' : ' hidden') + '></div>');
      body.appendChild(find);
      var fq = LE.pk && LE.pk.search ? LE.pk.search(find, { placeholder: 'Find a design', label: 'Find a design by name', debounce: 0 }) : null;
      var input = fq ? fq.input : find.appendChild(c.h('<input class="sx-input" type="search" placeholder="Find a design" aria-label="Find a design by name" autocomplete="off" spellcheck="false">'));
      input.disabled = true;
      var live = find.appendChild(c.h('<p class="sx-proj-n" role="status" aria-live="polite"></p>'));
      var g = c.h('<div class="sx-proj-grid" aria-busy="true"><span class="skel skel-cards"></span><span class="skel skel-cards"></span></div>');
      body.appendChild(g);
      var drop = c.h('<div class="sx-dropzone">' + c.ic('file') + '<span>' + (c.coarse && c.coarse() ? 'Saved a design as a file? Open it here to add it. Its name ends in <b>.jepack</b>' : 'Drop a design file you saved here to add it. Its name ends in <b>.jepack</b>') + '</span></div>');
      drop.addEventListener('dragover', function (e) { e.preventDefault(); drop.classList.add('is-over'); });
      drop.addEventListener('dragleave', function () { drop.classList.remove('is-over'); });
      drop.addEventListener('drop', function (e) { e.preventDefault(); drop.classList.remove('is-over'); var f = e.dataTransfer.files && e.dataTransfer.files[0]; if (f) c.importProject(f); });
      body.appendChild(drop);
      /* Storage and the activity log are for housekeeping: folds under the designs. */
      var store = fold(c, 'Storage', 'projects.storage');
      var sb = store.querySelector('.sx-sec-body');
      body.appendChild(store);
      LE.project.list().then(function (list) {
        g.innerHTML = '';
        g.removeAttribute('aria-busy');
        if (!list.length) {
          find.hidden = true;
          g.appendChild(c.ui.empty('No designs yet', 'Everything you make is saved here as you work, on this device only.', [{ label: 'Start from a template', gold: true, fn: function () { c.openPanel('design', { tab: 'templates' }); } }]));
          return;
        }
        g.setAttribute('role', 'list');
        g.setAttribute('aria-label', 'Your designs');
        list.forEach(function (p) { g.appendChild(projectCard(c, p)); });
        g.__find = input;
        var none = null;
        var clear = function () { if (fq) fq.set(''); else input.value = ''; recount(); input.focus(); };
        /* Filters by name as you type; the count sits on its own line under the field, so the field never changes width. */
        var recount = g.__recount = function () {
          var ws = input.value.toLowerCase().split(/\s+/).filter(Boolean), all = g.querySelectorAll('.sx-proj'), n = 0;
          [].forEach.call(all, function (el) { var on = ws.every(function (w) { return el.__name.indexOf(w) >= 0; }); el.hidden = !on; if (on) n++; });
          live.textContent = ws.length ? (n ? n + ' of ' + all.length : 'No designs match') : all.length + (all.length === 1 ? ' design' : ' designs');
          if (ws.length && !n) {
            if (!none) {
              none = c.h('<div class="sx-proj-none"><p></p><button type="button" class="btn btn-ghost btn-sm">Clear</button></div>');
              none.querySelector('button').onclick = clear;
            }
            none.querySelector('p').textContent = 'No designs match “' + input.value.trim() + '”.';
            if (!none.isConnected) g.appendChild(none);
          } else if (none && none.isConnected) none.remove();
          find.hidden = all.length <= 6 && !ws.length;
        };
        input.disabled = false;
        input.addEventListener('input', recount);
        /* Enter opens the first design that matches (Esc clears: the panel kit's search field does that). */
        input.addEventListener('keydown', function (e) {
          if (e.key !== 'Enter') return;
          var first = g.querySelector('.sx-proj:not([hidden]) .sx-proj-art');
          if (first) { e.preventDefault(); first.click(); }
        });
        recount();
      }, function (err) {
        g.innerHTML = '';
        g.removeAttribute('aria-busy');
        find.hidden = true;
        g.appendChild(c.ui.empty('Your designs could not be read right now', /another tab/.test(err && err.message) ? err.message : 'They are still on this device. Try again in a moment.', [{ label: 'Try again', gold: true, fn: function () { c.renderPanel(true); } }]));
      });
      /* Measuring storage reads every photo record: only when the Storage fold is opened. */
      if (store.tagName !== 'DETAILS' || store.open) storage(c, sb);
      else store.addEventListener('toggle', function once() { if (!store.open) return; store.removeEventListener('toggle', once); storage(c, sb); });
      var lg = fold(c, 'Activity', 'projects.activity');
      body.appendChild(lg);
      ledger(c, lg.querySelector('.sx-sec-body'), null);
    }
  };
  function storage(c, sb) {
    sb.innerHTML = '<div class="sx-loading">Measuring…</div>';
    LE.project.usage().then(function (u) {
      sb.innerHTML = '';
      var used = u.projects + u.assets + u.versions;
      var pct = u.quota ? Math.min(100, used / u.quota * 100) : 0;
      sb.appendChild(c.h('<div class="sx-usage"><div class="sx-usage-bar"><i style="width:' + Math.max(2, pct).toFixed(1) + '%"></i></div><div class="sx-usage-rows"><span>Designs <b>' + c.fmtBytes(u.projects) + '</b></span><span>Photos <b>' + c.fmtBytes(u.assets) + '</b> (' + u.counts.assets + ')</span><span>Versions <b>' + c.fmtBytes(u.versions) + '</b></span>' + (u.quota ? '<span>Browser space <b>' + c.fmtBytes(u.usage || 0) + ' / ' + c.fmtBytes(u.quota) + '</b></span>' : '') + '</div></div>'));
      sb.appendChild(btn(c, 'Clean up unused photos', 'trash', 'btn btn-ghost btn-sm', function () {
        LE.project.gc({ grace: 0 }).then(function (r) { if (c.S.project) c.saveNow(); c.toast(r.removed ? 'Freed ' + c.fmtBytes(r.freed) + ' (' + r.removed + ' photo' + (r.removed > 1 ? 's' : '') + ')' : 'Nothing to clean up'); storage(c, sb); });
      }));
      if (window.LEPwa) sb.appendChild(btn(c, 'Manage all storage on this device', 'download', 'btn btn-ghost btn-sm', function () { LEPwa.openStorage(); }));
    }).catch(function () { sb.innerHTML = ''; sb.appendChild(note(c, 'Storage details are not available in this browser.')); });
  }
  var LEDGER_TXT = { created: 'Created', opened: 'Opened', autosaved: 'Autosaved', checkpoint: 'Saved a version', exported: 'Exported', imported: 'Imported', deleted: 'Deleted', restored: 'Restored a version', duplicated: 'Duplicated', renamed: 'Renamed', gc: 'Cleaned up storage', resized: 'Resized', 'size-reverted': 'Reverted a resize' };
  function ledger(c, host, id) {
    LE.project.ledger(id).then(function (rows) {
      if (!rows.length) { host.appendChild(note(c, 'No activity yet.')); return; }
      var ul = c.h('<ol class="sx-ledger"></ol>');
      rows.slice(0, 40).forEach(function (r) {
        var d = r.detail || {};
        var extra = d.name ? ' “' + d.name + '”' : '';
        if (r.type === 'exported' && d.format) extra += ' as ' + String(d.format).toUpperCase();
        if (d.label) extra += ', ' + d.label;
        if (d.to && d.to.w) extra += ' (' + d.to.w + ' × ' + d.to.h + ')';
        ul.appendChild(c.h('<li><span class="sx-ledger-dot sx-ledger-' + c.esc(r.type) + '"></span><span>' + c.esc((LEDGER_TXT[r.type] || r.type) + extra) + '</span><time>' + when(r.at) + '</time></li>'));
      });
      host.appendChild(ul);
    }).catch(function () {});
  }

  /* ---------- History (versions) ---------- */
  P.history = {
    title: 'Version history', eyebrow: 'Autosaves & checkpoints', keep: false,   /* lists what is stored: always built fresh (le-studio.js KEEP) */
    render: function (c, body) {
      if (needProject(c, body)) return;
      var id = c.S.project.id;
      var form = c.h('<form class="sx-form sx-inline"><input class="sx-input" maxlength="60" placeholder="Version name" aria-label="Version name"><button type="submit" class="btn btn-gold btn-sm" data-le-help="history.save" data-le-help-at="inline">' + c.ic('save') + 'Save version</button></form>');
      form.onsubmit = function (e) { e.preventDefault(); c.checkpoint(form.querySelector('input').value.trim()); };
      body.appendChild(form);
      var host = c.h('<div class="sx-versions"><div class="sx-loading">Loading…</div></div>');
      body.appendChild(host);
      /* Version cards only (label, time, size, thumbnail); the whole version is read when it is previewed. */
      var load = function () {
        host.innerHTML = '<div class="sx-loading">Loading…</div>';
        (LE.project.versionList || LE.project.versions)(id).then(function (vs) {
          host.innerHTML = '';
          if (!vs.length) { host.appendChild(note(c, 'Versions are saved automatically as you work. Save a named version before big changes.')); return; }
          vs.forEach(function (v) {
            var w = v.width || (v.doc && v.doc.pages[0].width), hh = v.height || (v.doc && v.doc.pages[0].height);
            var label = v.label || (v.kind === 'checkpoint' ? 'Version' : 'Autosave');
            var card = c.h('<button type="button" class="sx-version' + (v.kind === 'checkpoint' ? ' is-check' : '') + '"><span class="sx-version-art"></span><span class="sx-version-txt"><b>' + c.esc(label) + '</b><small>' + when(v.at) + (w ? ' · ' + w + '×' + hh : '') + '</small></span><span class="sx-version-go">Preview</span></button>');
            if (v.thumb && P._lazyThumb) P._lazyThumb(card.querySelector('.sx-version-art'), v.thumb, { revoke: true });
            /* The card answers on the tap (and a bar past 150 ms) while the version is read; a second tap does nothing.
               On a phone the panel closes once the version is there, so the preview is what shows next. */
            var show = function (full) { if (c.isPhone()) c.closePanel(); c.previewVersion(full); };
            card.onclick = function () {
              if (v.doc || !LE.project.version) { show(v); return; }
              var read = function () {
                return LE.project.version(v.id).then(function (full) {
                  if (full) { show(full); return; }
                  c.toast('That version is gone.');
                  card.remove();
                });
              };
              if (P._opening) P._opening(card, read, { name: label + ', ' + when(v.at), fail: function () { c.toast('That version could not be read.'); } });
              else read().catch(function () { c.toast('That version could not be read.'); });
            };
            host.appendChild(card);
          });
        }, function (err) {
          host.innerHTML = '';
          host.appendChild(c.ui.empty('Versions could not be read right now', /another tab/.test(err && err.message) ? err.message : 'They are still on this device. Try again in a moment.', [{ label: 'Try again', fn: load }]));
        });
      };
      load();
      var sz = fold(c, 'Size history', 'history.sizes');
      body.appendChild(sz);
      renderSizeHistory(c, sz.querySelector('.sx-sec-body'));
      var lg = fold(c, 'Activity for this design', 'history.activity');
      body.appendChild(lg);
      ledger(c, lg.querySelector('.sx-sec-body'), id);
    }
  };

  /* ---------- Settings ---------- */
  P.settings = {
    title: 'Settings', eyebrow: 'Appearance, speed and storage', keep: false,   /* lists what is stored: always built fresh (le-studio.js KEEP) */
    render: function (c, body) {
      var mode = LE.perf ? LE.perf.mode() : 'auto';
      var s = hp(c.ui.section('Mode'), 'settings.mode');
      s.querySelector('.sx-sec-body').appendChild(c.ui.seg([['auto', 'Auto'], ['quality', 'Best quality'], ['saver', 'Battery saver']], mode, function (v) { LE.perf.set(v); c.toast(v === 'saver' ? 'Battery saver: lighter previews, same exports' : v === 'quality' ? 'Best quality previews' : 'Automatic for this device'); c.renderPanel(true); }));
      s.querySelector('.sx-sec-body').appendChild(note(c, 'Battery saver uses smaller previews and skips blur and shadows while you edit. Downloads are always full quality.'));
      body.appendChild(s);
      /* Info tips: the same switch as the top of the app menu (le-studio.js tips). */
      if (c.tips) {
        var st = c.ui.section('Help');
        var tg = c.ui.toggle('Show info tips', c.tips.on(), function (v) { c.tips.set(v); }, 'The small “i” beside options. Press ? on an option to learn more either way.');
        tg.setAttribute('data-tips-setting', '');
        st.querySelector('.sx-sec-body').appendChild(tg);
        body.appendChild(st);
      }
      if (typeof P._petSettings === 'function') P._petSettings(c, body);   /* pet companion: opt-in (le-studio-lazy.js) */
      var s2 = hp(c.ui.section('Storage'), 'settings.storage');
      body.appendChild(s2);
      storage(c, s2.querySelector('.sx-sec-body'));
      var s3 = fold(c, 'Offline', 'settings.offline');
      var b3 = s3.querySelector('.sx-sec-body');
      /* One place for every offline download (docs/DOWNLOADS.md); the old button stays as the fallback. */
      if (window.LE && LE.downloads && LE.downloads.studioRow) LE.downloads.studioRow(c, b3); else {
      b3.appendChild(note(c, 'Fonts and graphics are fetched from this site the first time you use them, then cached. Save them all now to work fully offline.'));
      var go = btn(c, 'Save fonts & graphics for offline', 'download', 'btn btn-ghost btn-sm', function () {
        go.disabled = true;
        var p1 = LE.fonts && LE.fonts.saveAllOffline ? LE.fonts.saveAllOffline(function (p) { go.querySelector('span').textContent = 'Fonts ' + p.loaded + '/' + p.total; }) : Promise.resolve();
        p1.then(function () { return LE.assets && LE.assets.saveAllOffline ? LE.assets.saveAllOffline() : null; }).then(function () { go.querySelector('span').textContent = 'Saved for offline'; c.toast('Fonts and graphics are saved for offline use'); }).catch(function () { go.disabled = false; go.querySelector('span').textContent = 'Try again'; c.toast('Could not save everything. Check your connection.'); });
      });
      b3.appendChild(go);
      }
      body.appendChild(s3);
      /* Business profile (le-profile.js): one set of business details for the makers and Documents. */
      var sp = hp(c.ui.section('Business profile'), 'profile-open');
      sp.querySelector('.sx-sec-body').appendChild(note(c, 'Your business name, logo, colours, address, tax numbers and bank details, kept on this device. Business makers and documents fill themselves from it.'));
      sp.querySelector('.sx-sec-body').appendChild(c.h('<button type="button" class="btn btn-ghost btn-sm" data-le-profile-open="">' + c.ic('brand') + '<span>Open business profile</span></button>'));
      /* The profile switcher chip (LE.profile.mountSwitcher), once le-profile.js has loaded. */
      if (window.LE && LE.modules && LE.modules.has && LE.modules.has('profile')) {
        var swh = c.h('<div class="sx-prof-sw" style="display:flex;min-width:0;margin-bottom:8px"></div>');
        sp.querySelector('.sx-sec-body').insertBefore(swh, sp.querySelector('.sx-sec-body').firstChild);
        LE.modules.need('profile').then(function () { if (LE.profile.mountSwitcher) LE.profile.mountSwitcher(swh, { where: 'studio' }); }).catch(function () {});
      }
      body.appendChild(sp);
      if (typeof P._onlineLibs === 'function') P._onlineLibs(c, body);   /* online photo libraries: on or off (le-studio-lazy.js) */
      if (window.LE && LE.surround) LE.surround.section(c, body);
      if (window.LE && LE.support && LE.support.studioSettings) LE.support.studioSettings(c, body);
    }
  };

  /* ---------- Apps ---------- */
  var APP_RENDER = {
    watermark: function (c, body) {
      if (needProject(c, body)) return;
      var st = { text: '© ' + new Date().getFullYear() + ' Your name', pos: 'br', opacity: 55, size: 32, color: '#FFFFFF', logo: '' };
      var form = c.h('<div class="sx-form"><label class="sx-field"><span>Text</span><input class="sx-input" maxlength="80" value="' + c.esc(st.text) + '"></label></div>');
      body.appendChild(form);
      var pos = c.ui.seg([['tl', '↖'], ['tr', '↗'], ['c', '●'], ['bl', '↙'], ['br', '↘'], ['tile', 'Tiled']], st.pos, function (v) { st.pos = v; }, 'sx-seg-sm');
      body.appendChild(hp(pos, 'apps.watermark.position'));
      body.appendChild(hp(c.ui.slider({ label: 'Size', min: 12, max: 120, value: st.size, onInput: function (v) { st.size = v; } }), 'apps.watermark.size'));
      body.appendChild(hp(c.ui.slider({ label: 'Opacity', min: 5, max: 100, value: st.opacity, fmt: function (v) { return v + '%'; }, onInput: function (v) { st.opacity = v; } }), 'apps.watermark.opacity'));
      var sw = c.ui.swatchBtn(st.color, 'Color', function (b) { c.colorPop(b, { value: st.color, onChange: function (v) { st.color = v; c.paintSwatch(sw.querySelector('i'), v); } }); });
      body.appendChild(sw);
      var ids = Object.keys(c.S.project.assets || {}).filter(function (id) { return !/^background-/.test((c.S.project.assets[id] || {}).name || ''); });
      if (ids.length) {
        var ls = fold(c, 'Logo (optional)', 'apps.watermark.logo');
        var g = grid('sx-grid-4 sx-thumbs');
        ids.forEach(function (id) {
          var t = c.h('<button type="button" class="sx-thumb" aria-pressed="false" aria-label="Use as logo"><img alt=""></button>');
          c.thumbUrl(id).then(function (u) { if (u) t.querySelector('img').src = u; });
          t.onclick = function () { st.logo = st.logo === id ? '' : id; g.querySelectorAll('.sx-thumb').forEach(function (x) { x.setAttribute('aria-pressed', x === t && !!st.logo); }); };
          g.appendChild(t);
        });
        ls.querySelector('.sx-sec-body').appendChild(g);
        body.appendChild(ls);
      }
      body.appendChild(btn(c, 'Add watermark', 'stamp', 'btn btn-gold sx-block', function () {
        st.text = form.querySelector('input').value.trim();
        var d = c.doc();
        var W = d.width, H = d.height, kk = Math.min(W, H) / 1080;
        var size = st.size * kk;
        var mk = function (x, y, rot) {
          if (st.logo && c.mem[st.logo]) {
            var m = c.mem[st.logo];
            var lw = size * 4, lh = lw * m.canvas.height / m.canvas.width;
            return { type: 'image', src: st.logo, name: 'Watermark logo', x: x - lw / 2, y: y - lh / 2, w: lw, h: lh, opacity: st.opacity / 100, rotation: rot || 0 };
          }
          var w = Math.max(size * 2, st.text.length * size * 0.62);
          return { type: 'text', text: st.text, font: 'Plus Jakarta Sans', weight: 600, size: size, align: 'center', color: st.color, name: 'Watermark', x: x - w / 2, y: y - size * 0.7, w: w, h: size * 1.4, opacity: st.opacity / 100, rotation: rot || 0, shadow: { color: 'rgba(0,0,0,.35)', blur: 6 * kk, x: 0, y: 2 * kk } };
        };
        var m0 = 40 * kk;
        var list = [];
        if (st.pos === 'tile') {
          var stepX = Math.max(size * 10, W / 3), stepY = size * 6;
          for (var y = stepY / 2, row = 0; y < H + stepY; y += stepY, row++) for (var x = (row % 2 ? stepX / 2 : 0); x < W + stepX; x += stepX) list.push(mk(x, y, 330));
          list = list.slice(0, 80);
        } else {
          var w0 = Math.max(size * 2, st.text.length * size * 0.62) / 2;
          var px = st.pos === 'c' ? W / 2 : /l$/.test(st.pos) ? m0 + w0 : W - m0 - w0;
          var py = st.pos === 'c' ? H / 2 : /^t/.test(st.pos) ? m0 + size : H - m0 - size;
          list.push(mk(px, py, 0));
        }
        c.batch(function () {
          var made = list.map(function (l) { return c.scene.add(l); });
          var gid = made.length > 1 ? c.scene.group(made) : made[0];
          if (made.length > 1) c.patch(gid, { name: 'Watermark' });
          c.scene.select([gid]);
        });
        c.toast('Watermark added as a layer. Edit or move it anytime');
      }));
    },
    meme: function (c, body) {
      if (needProject(c, body)) return;
      var form = c.h('<div class="sx-form"><label class="sx-field"><span>Top text</span><input class="sx-input" maxlength="120" value="WHEN THE EDITOR"></label><label class="sx-field"><span>Bottom text</span><input class="sx-input" maxlength="120" value="RUNS OFFLINE"></label></div>');
      body.appendChild(hp(form, 'apps.meme.captions'));
      body.appendChild(btn(c, 'Add meme captions', 'meme', 'btn btn-gold sx-block', function () {
        var ins = form.querySelectorAll('input');
        var d = c.doc();
        var W = d.width, H = d.height, kk = Math.min(W, H) / 1080;
        var size = 96 * kk;
        var mk = function (t, y) { return { type: 'text', text: t.toUpperCase(), font: 'Anton', weight: 400, size: size, align: 'center', color: '#FFFFFF', stroke: { width: 6 * kk, color: '#000000' }, name: 'Meme caption', x: W * 0.04, y: y, w: W * 0.92, h: size * 1.25, lineHeight: 1.05 }; };
        var list = [];
        if (ins[0].value.trim()) list.push(mk(ins[0].value.trim(), H * 0.03));
        if (ins[1].value.trim()) list.push(mk(ins[1].value.trim(), H * 0.97 - size * 1.25));
        /* A tap always answers: nothing to add is said, and what was added can be undone from the message. */
        if (!list.length) { c.toast('Type a caption first.'); ins[0].focus(); return; }
        c.batch(function () { var made = list.map(function (l) { return c.scene.add(l); }); c.scene.select(made); });
        c.toast(list.length === 1 ? 'Caption added.' : 'Captions added.', { action: { label: 'Undo', fn: function () { c.cmd('undo'); } } });
      }));
      body.appendChild(note(c, (c.say ? c.say('Captions are normal text layers. Double-click to edit.', 'Captions are normal text layers. Double-tap to edit.') : 'Captions are normal text layers. Double-click to edit.')));
    },
    palette: function (c, body) {
      if (needProject(c, body)) return;
      var art = c.artboard(480);
      if (!art) { body.appendChild(note(c, 'Nothing to sample yet.')); return; }
      var cols = LE.palette.extract(art, 6);
      var g = c.h('<div class="sx-palette" data-le-help="apps.palette.colors"></div>');
      cols.forEach(function (col) {
        var b = c.h('<button type="button" class="sx-pal" aria-label="Copy ' + col.hex + '"><i style="background:' + col.hex + '"></i><b>' + col.hex.toUpperCase() + '</b><small>hsl ' + col.hsl.join(' ') + '</small></button>');
        b.onclick = function () { copy(c, col.hex.toUpperCase()); };
        g.appendChild(b);
      });
      body.appendChild(g);
      var row = c.h('<div class="sx-row-between"></div>');
      row.appendChild(hp(btn(c, 'Copy CSS', 'clip', 'btn btn-ghost btn-sm', function () { copy(c, ':root {\n' + cols.map(function (x, i) { return '  --brand-' + (i + 1) + ': ' + x.hex + ';'; }).join('\n') + '\n}'); }), 'apps.palette.css'));
      row.appendChild(btn(c, 'Copy JSON', 'clip', 'btn btn-ghost btn-sm', function () { copy(c, JSON.stringify(cols.map(function (x) { return x.hex; }))); }));
      row.appendChild(btn(c, 'Swatch PNG', 'download', 'btn btn-ghost btn-sm', function () { LE.toBlob(LE.palette.swatch(cols), 'image/png').then(function (b) { c.download(b, 'palette.png'); }); }));
      body.appendChild(row);
      body.appendChild(hp(btn(c, 'Add to document colors', 'palette', 'btn btn-gold btn-sm sx-block', function () { var st = c.studio(); st.docColors = cols.map(function (x) { return x.hex; }); c.markDirty(); c.toast('Added to document colors'); }), 'apps.palette.doc'));
    },
    metadata: function (c, body) {
      var img = c.targetImage();
      c.S._appTarget = img ? img.id + '|' + img.src : '';
      if (!img) return noImage(c, body, 'read its metadata');
      var host = c.h('<div class="sx-meta" data-le-help="apps.metadata.read"><div class="sx-loading">Reading…</div></div>');
      body.appendChild(host);
      LE.project.getAsset(img.src).then(function (blob) {
        if (!blob) { var e = new Error('no file'); e.noFile = true; throw e; }
        return LE.exif(blob);
      }).then(function (x) {
        host.innerHTML = '';
        var rows = [['Camera', [x.make, x.model].filter(Boolean).join(' ')], ['Taken', x.date], ['ISO', x.iso], ['Aperture', x.aperture ? 'f/' + x.aperture : ''], ['Focal length', x.focalLength ? x.focalLength + ' mm' : ''], ['Location', x.latitude != null ? x.latitude.toFixed(5) + ', ' + x.longitude.toFixed(5) : ''], ['Orientation', x.orientation], ['File', (x.type || '') + (x.bytes ? ' · ' + c.fmtBytes(x.bytes) : '')], ['Pixels', c.mem[img.src] ? c.mem[img.src].canvas.width + ' × ' + c.mem[img.src].canvas.height : '']];
        var dl = c.h('<dl class="sx-dl"></dl>');
        var any = false;
        rows.forEach(function (r) { if (r[1] === '' || r[1] == null) return; any = true; dl.appendChild(c.h('<div><dt>' + c.esc(r[0]) + '</dt><dd>' + c.esc(r[1]) + '</dd></div>')); });
        host.appendChild(any ? dl : note(c, 'This photo has no camera metadata.'));
        host.appendChild(note(c, x.latitude != null ? 'This photo contains GPS location. Every download from the studio strips it.' : 'Downloads from the studio never include EXIF or location data.', x.latitude != null ? 'is-warn' : ''));
      }).catch(function (e) { host.innerHTML = ''; host.appendChild(note(c, e && e.noFile ? 'This image came with the design (a template or stock picture), not from a photo file, so it has no camera details.' : 'No metadata could be read from this photo.')); });
    },
    compare: function (c, body) {
      if (needProject(c, body)) return;
      var tgt = c.targetImage();
      c.S._appTarget = tgt ? tgt.id + '|' + tgt.src : '';
      body.appendChild(note(c, 'Press and hold “Hold to compare” (or the \\ key) to flick between your edits and the original photo.'));
      var hold = c.h('<button type="button" class="btn btn-ghost sx-block" data-cmd="compareHold" data-le-help="apps.compare.hold" data-le-help-at="inline">' + c.ic('compare') + '<span>Hold to compare</span></button>');
      body.appendChild(hold);
      body.appendChild(hp(btn(c, 'Download before / after image', 'download', 'btn btn-gold sx-block', function () {
        var img = c.targetImage();
        if (!img || !c.mem[img.src]) { c.toast('Select a photo first.'); return; }
        var before = LE.fit(c.mem[img.src].canvas, 1600);
        c.scene.render(Math.min(1, 1600 / Math.max(c.doc().width, c.doc().height))).then(function (after) {
          return LE.exportImage(LE.sideBySide(before, after, { before: 'Original', after: 'Edited' }), { format: 'jpeg', quality: 0.9 });
        }).then(function (b) { c.download(b, 'before-after.jpg'); })
          .catch(function (e) { if (window.console) console.warn(e); c.toast('The picture could not be made. Try again.'); });   /* a failure (a huge page on a phone) used to say nothing */
      }), 'apps.compare.download'));
    },
    /* upscale: le-studio-upscale.js (module "upscale"), AI or standard enlargement of the selected photo */
    contact: function (c, body) {
      if (needProject(c, body)) return;
      var ids = Object.keys(c.S.project.assets || {}).filter(function (id) { return !/^background-/.test((c.S.project.assets[id] || {}).name || ''); });
      var cols = 3;
      body.appendChild(hp(c.ui.slider({ label: 'Columns', min: 1, max: 6, value: cols, onInput: function (v) { cols = v; } }), 'apps.contact.columns'));
      body.appendChild(btn(c, 'Download contact sheet', 'sheet', 'btn btn-gold sx-block', function () {
        if (!ids.length) { c.toast('Upload some photos first.'); return; }
        if (!ids.some(function (id) { return c.mem[id]; })) { c.toast('The photos are still loading. Try again in a moment.'); return; }
        var imgs = ids.filter(function (id) { return c.mem[id]; }).map(function (id) { var cv = LE.fit(c.mem[id].canvas, 600); cv.name = c.mem[id].meta.name; return { canvas: cv, name: c.mem[id].meta.name }; });
        Promise.resolve().then(function () { return LE.exportImage(LE.contactSheet(imgs, { columns: cols, names: true }), { format: 'jpeg', quality: 0.9 }); }).then(function (b) { c.download(b, 'contact-sheet.jpg'); })
          .catch(function (e) { if (window.console) console.warn(e); c.toast('The contact sheet could not be made. Try again.'); });
      }));
      body.appendChild(note(c, ids.length + ' photo' + (ids.length === 1 ? '' : 's') + ' in this design.'));
    }
  };

  /* ---------- Apps: the root page (WP4) ----------
     Fifteen tiles, two across, each with a neutral icon and one line, and a search that understands jobs ("make 50
     certificates" finds Fill from a list). Opening one is unchanged: apps open inside this panel, the three that are panels of
     their own (Fill from a list, Brand kit, Privacy) open that panel. */
  var APP_ROWS = [
    { id: 'collage', name: 'Collage', desc: 'Photos in a grid or a layout', icon: ['grid'], words: 'collage grid photos layout frame mosaic' },
    { id: 'make', name: 'Quick makers', desc: 'A form in, a finished design out', icon: ['wand'], words: 'certificate invoice card ticket badge poster flyer voucher letterhead menu quick' },
    { id: 'thumbnail', name: 'Thumbnail', desc: 'Cut-out and a bold title, 1280 by 720', icon: ['thumb', 'image'], words: 'youtube video cover thumbnail' },
    { id: 'watermark', name: 'Watermark', desc: 'Text or a logo, once or tiled', icon: ['stamp'], words: 'watermark copyright protect stamp logo' },
    { id: 'batch', name: 'Batch', desc: 'Apply one look to many photos', icon: ['batch', 'sparkle'], words: 'batch bulk many resize folder every photo' },
    { id: 'fields', name: 'Fill from a list', desc: 'Make many designs from a spreadsheet', icon: ['list'], panel: 'fields', words: 'fill list spreadsheet csv names certificates mail merge bulk personalise 50' },
    { id: 'sneak', name: 'Sneak peek', desc: 'Same-day previews in every size', icon: ['sparkle'], words: 'sneak peek preview teaser wedding photographer' },
    { id: 'brand', name: 'Brand kit', desc: 'Your colours, fonts and logo', icon: ['palette'], panel: 'brand', words: 'brand kit colours fonts logo identity' },
    { id: 'redact', name: 'Privacy', desc: 'Blur or hide faces and details', icon: ['shield', 'eyeOff'], panel: 'redact', words: 'privacy redact blur hide face pixelate cover black out private hide number aadhaar aadhar pan card address plate' },
    { id: 'chart', name: 'Charts', desc: 'Bars, lines and pies from your numbers', icon: ['chart', 'fit'], words: 'chart graph bar line pie data numbers' },
    { id: 'meme', name: 'Meme', desc: 'Top and bottom captions', icon: ['meme', 'text'], words: 'meme caption funny joke' },
    { id: 'palette', name: 'Palette', desc: 'Pull the colours out of a photo', icon: ['palette'], words: 'palette colours extract eyedropper swatches' },
    { id: 'erase', name: 'Remove objects', desc: 'Take people, text or marks out of a photo', icon: ['eraser'], words: 'object remover remove erase eraser people person photobomber text watermark date stamp wire blemish magic clean up inpaint delete' },
    { id: 'enhance', name: 'Enhance photo', desc: 'Clearer, brighter and sharper in one tap', icon: ['wand', 'sparkle'], words: 'enhance photo enhancer improve quality sharpen unblur deblur denoise noise restore old face clear hd 4k fix dark' },
    { id: 'upscale', name: 'Upscale', desc: 'Make a photo bigger and sharper', icon: ['upscale', 'resize'], words: 'upscale enlarge bigger resolution sharper print' },
    { id: 'art', name: 'Turn into art', desc: 'A sketch, a painting or a cartoon from your photo', icon: ['brush', 'sparkle'], panel: 'art', words: 'art sketch drawing pencil charcoal ink painting paint oil watercolour watercolor cartoon comic anime avatar caricature line art colouring coloring page pop art stained glass low poly pixel halftone poster artistic filter' },
    { id: 'trace', name: 'Trace to vector', desc: 'Turn a logo, sketch or photo into shapes you can recolour', icon: ['shapes', 'sparkle'], panel: 'trace', words: 'trace vector vectorise vectorize svg logo sketch signature outline shapes recolour convert image to vector line art' },
    { id: 'metadata', name: 'Photo details', desc: 'See and clear hidden data', icon: ['metadata', 'file'], words: 'metadata exif location gps camera details hidden privacy' },
    { id: 'compare', name: 'Before and after', desc: 'Two photos side by side', icon: ['compare'], words: 'before after compare slider side by side' }
  ];
  /* Makers that live elsewhere in the studio, listed here too: the shape studio, the pattern maker and the other generators
     (Elements, Background). Each opens where it already lives. */
  var GEN_ROWS = [
    { id: 'shapes', name: 'Shape generator', desc: 'Shapes from maths, as editable vectors', icon: ['shapes', 'sparkle'], run: function (c) { c.cmd('shapeLab'); }, words: 'svg shape generator studio vector maths math blob star polygon wave spiral abstract' },
    { id: 'mockup', name: 'Mockup studio', desc: 'Your design on a laptop, phone or poster', icon: ['image'], run: function (c) { c.cmd('mockupLab'); }, words: 'mockup mock-up device laptop phone tablet monitor poster business card scene frame screenshot present showcase' },
    { id: 'wordart', name: 'Word art studio', desc: 'Brush, neon, 3D, foil and six more styles', icon: ['text', 'sparkle'], run: function (c) { c.cmd('wordArt'); }, words: 'word art wordart text effect lettering typography fancy title headline generator' },
    { id: 'rebus-designer', name: 'Rebus designer', desc: 'Make posters and picture puzzles with suggested icons', icon: ['text', 'sparkle'], run: function (c) { c.cmd('wordArt:rebus'); }, words: 'rebus maker poster designer collage editorial type mixed fonts image letters shape riddle icons withicons position puzzles' },
    { id: 'pattern', name: 'Pattern maker', desc: 'A seamless pattern from icons', icon: ['sparkle'], run: function (c) { c.cmd('patternMaker'); }, words: 'pattern maker repeat seamless tile wallpaper motif background generator' },
    { id: 'gradient', name: 'Gradient backgrounds', desc: 'Linear, radial and mesh gradients', icon: ['palette'], run: function (c) { c.openPanel('background', { tab: 'gradients' }); }, words: 'gradient mesh background generator colour blend ombre' },
    { id: 'waves', name: 'Waves and shapes', desc: 'Waves, layered peaks and blobs', icon: ['waves', 'sparkle'], run: function (c) { c.openPanel('generate'); }, words: 'waves wave layered peaks blob generator background divider svg' },
    { id: 'blobs', name: 'Blurry blobs', desc: 'Soft glows, grain and fluid shapes', icon: ['sparkle'], run: function (c) { c.openPanel('blobs'); }, words: 'blurry blob glow grain grainy fluid aura orb generator background' },
    { id: 'texture', name: 'Texture backgrounds', desc: 'Paper, grain and fabric looks', icon: ['image'], run: function (c) { c.openPanel('background', { tab: 'textures' }); }, words: 'texture paper grain noise fabric background' },
    { id: 'bgfx', name: 'Glass and light', desc: 'Reeded glass, glows, streaks and soft tubes', icon: ['sparkle'], run: function (c) { c.openPanel('bgfx'); }, words: 'glass light background generator reeded fluted ribbed glow streak motion blur woven fabric dot grid echo tube 3d gradient grain filter photo effect' },
    { id: 'qr', name: 'QR code', desc: 'A code for a link, Wi-Fi or contact', icon: ['qr', 'grid'], run: function (c) { c.openPanel('elements', { tab: 'qr' }); }, words: 'qr code barcode scan link generator wifi vcard' },
    { id: 'maps', name: 'Map', desc: 'A styled map of any place', icon: ['map', 'image'], run: function (c) { c.openPanel('elements', { tab: 'maps' }); }, words: 'map maps location place city route pin' }
  ];
  /* The Glass and light looks (docs/BGFX.md), each found by name in Apps search and Ctrl+K: [id, name, line, words].
     tests/bgfx.test.js keeps this list in step with LE.bgfx.looks(). */
  var BGFX_ROWS = [
    ['reeded', 'Reeded glass', 'Shapes or a photo through ribbed glass', 'reeded ribbed glass strips refraction lens shower'],
    ['fluted', 'Fluted glass', 'Thin glass ribs over a warm glow', 'fluted ribs glass lines highlight gradient refraction'],
    ['sliced', 'Sliced glow', 'A soft glow cut into shifted bands', 'sliced glow sun disc bands shifted grain gradient orb'],
    ['stretch', 'Pixel stretch', 'Stretched bands of colour, slit scan', 'pixel stretch slit scan smear bands streak spectrum glitch'],
    ['woven', 'Woven', 'A photo or colours as woven fabric', 'woven fabric weave textile cloth thread satin twill texture'],
    ['motion', 'Motion streaks', 'Long motion blur streaks with grain', 'motion blur streaks panning speed long exposure grain'],
    ['dotlens', 'Dot lens grid', 'Embossed dots over a glowing gradient', 'dot lens grid circles emboss halftone bubbles gradient'],
    ['echo', 'Echo glow', 'A rounded shape echoed in rings and glow', 'echo glow rings repeat trail rotate shape neon'],
    ['tube', 'Soft tube', 'A 3D tube scribbling across paper', 'soft tube 3d scribble squiggle pipe noodle swirl ribbon']
  ];
  BGFX_ROWS.forEach(function (r) {
    GEN_ROWS.push({ id: 'bgfx-' + r[0], name: r[1], desc: r[2], icon: ['sparkle'], searchOnly: true, words: r[3] + ' background generator', run: function (c) { c.openPanel('bgfx', { look: r[0], photo: false }); } });
  });
  /* Every quick maker, found by a search here before its code downloads. tests/apps-search.test.js keeps this list in step
     with LE.makers. [id, name, search words] */
  var MAKER_ROWS = [
    ['quote', 'Quote card', 'quote saying motivation poem lyrics'], ['review', 'Review card', 'review testimonial feedback customer rating stars'],
    ['receipt', 'Receipt list', 'receipt list year in review recap ticket ledger trip'], ['milestone', 'Milestone card', 'milestone anniversary baby months birthday pet'],
    ['palette', 'Palette poster', 'palette colours colors hex swatches poster'], ['film', 'Film camera', 'film 35mm analog polaroid instant disposable vintage retro'],
    ['calendar', 'Calendar and planner', 'calendar month planner weekly schedule printable'], ['chart', 'Chore and reward chart', 'chore reward sticker chart kids routine'],
    ['labels', 'Labels and gift tags', 'labels label sheet gift tags jar name'], ['stickers', 'Sticker sheet', 'stickers sticker sheet reward emoji planner'],
    ['photobook', 'Photo book', 'photo book photobook album booklet yearbook scrapbook'], ['zine', 'Mini zine', 'zine booklet fold pocket book'],
    ['catalogue', 'Catalogue, price list or menu', 'catalogue catalog price list menu products spreadsheet csv excel'], ['payposter', 'Scan to pay', 'upi pay payment qr scan donation'],
    ['wifisign', 'Wi-Fi sign', 'wifi wi-fi wireless password network qr guest'], ['qrinvite', 'Invitation with QR', 'invitation invite qr rsvp wedding birthday party'],
    ['eventkit', 'Event kit', 'event kit invitation story banner name tag badge meetup conference'], ['movieposter', 'Movie poster', 'movie film poster cinema premiere'],
    ['albumcover', 'Album cover', 'album cover single music band playlist mixtape vinyl'], ['frontpage', 'Newspaper front page', 'newspaper front page news headline announcement'],
    ['appshots', 'App store screenshots', 'app store screenshots mockup device phone listing'], ['linkcard', 'Link card and banner', 'og image open graph social card link preview readme banner'],
    ['beautify', 'Screenshot beautifier', 'screenshot beautify code snippet window mockup'], ['photobooth', 'Photobooth strip', 'photobooth photo booth strip selfie party'],
    ['recap', 'Recap collage', 'recap collage week month year trip photo dump memories'], ['chartposter', 'Chart poster', 'chart graph bar data statistics infographic report'],
    ['certificate', 'Certificate', 'certificate award diploma completion participation appreciation'], ['businesscard', 'Business card', 'business card visiting card contact vcard'],
    ['idbadge', 'ID badge', 'id badge card staff visitor pass student lanyard'], ['letterhead', 'Letterhead', 'letterhead letter stationery compliment slip envelope'],
    ['voucher', 'Gift voucher', 'gift voucher certificate coupon gift card discount offer'], ['ticket', 'Event ticket', 'ticket raffle admission concert stub entry pass'],
    ['loyaltycard', 'Loyalty card', 'loyalty stamp card punch reward coffee'], ['flyer', 'Flyer', 'flyer leaflet poster handout sale notice'],
    ['resume', 'CV on one page', 'cv resume curriculum vitae job application career'], ['greetingcard', 'Greeting card', 'greeting card thank you birthday congratulations holiday'],
    ['paycounter', 'Shop payment display', 'upi qr payment shop counter table tent standee'], ['weddingsuite', 'Wedding suite', 'wedding invitation suite mehndi haldi sangeet nikah rsvp'],
    ['menu', 'Menu and price list', 'menu restaurant cafe price list salon table tent menu board']
  ];
  function openMaker(c, id) {
    var go = function () { if (window.LEStudioMakers) LEStudioMakers.open(id); else c.openPanel('apps', { app: 'make', back: 'apps' }); };
    if (window.LEStudioMakers) { go(); return; }
    var M = LE.modules;
    if (M && M.need) M.need('makers').then(function () { return LE.makers && LE.makers.ready ? LE.makers.ready([id]) : null; }).then(go, function () { c.toast('Quick makers did not download. Check your connection and try again.'); });
    else c.openPanel('apps', { app: 'make', back: 'apps' });
  }
  var SKIP = /^(make|a|an|the|my|some|to|and|of|for|in|with|50|100|me|i|want|need|new|create)$/;
  function queryWords(text) { return String(text || '').toLowerCase().split(/[^a-z0-9-]+/).filter(function (w) { return w.length > 1 && !SKIP.test(w); }).map(function (w) { return w.length > 3 ? w.replace(/s$/, '') : w; }); }
  /* How well a row's text matches: the number of words found, name hits counting double. */
  function score(words, name, text) {
    var n = 0, nm = name.toLowerCase();
    words.forEach(function (w) { if (nm.indexOf(w) >= 0) n += 2; else if (text.indexOf(w) >= 0) n += 1; });
    return n;
  }
  /* The studio's search over its own apps, generators and makers, for the Ctrl+K search (assets/js/app.js):
     [{ name, desc, group, run(c) }], best first. */
  function studioSearch(q, limit) {
    var words = queryWords(q);
    if (!words.length) return [];
    var c = window.LEStudio;
    var all = [];
    APP_ROWS.concat(GEN_ROWS).forEach(function (r) {
      all.push({ name: r.name, desc: r.desc, group: r.run ? 'Generate' : 'Apps', text: (r.name + ' ' + r.desc + ' ' + (r.words || '')).toLowerCase(),
        run: r.run || function (cx) { if (r.panel) cx.openPanel(r.panel); else cx.openPanel('apps', { app: r.id, back: 'apps' }); } });
    });
    MAKER_ROWS.forEach(function (m) { all.push({ name: m[1], desc: 'Quick maker', group: 'Quick makers', text: (m[1] + ' ' + m[2]).toLowerCase(), run: function (cx) { openMaker(cx, m[0]); } }); });
    return all.map(function (r) { r.score = score(words, r.name, r.text); return r; })
      .filter(function (r) { return r.score > 0; })
      .sort(function (a, b) { return b.score - a.score; })
      .slice(0, limit || 8)
      .map(function (r) { return { name: r.name, desc: r.desc, group: r.group, run: function () { r.run(c || window.LEStudio); } }; });
  }
  /* The ten word art styles (le-wordart.js CATALOG; tests/wordart.test.js keeps the two in step), found by a search here and
     in the Ctrl+K search before any of their code downloads. Each opens the Word art studio on that style. [id, name, one line, search words] */
  var WORDART_ROWS = [
    ['rebus', 'Rebus puzzle', 'Words swapped for pictures, or hidden in how they sit', 'rebus puzzle picture riddle emoji pictogram word game brain teaser'],
    ['water', 'Water and glass', 'Glass drops that bend the words under them', 'water glass drop droplet liquid bubble lens refraction distort magnify gel pill'],
    ['brush', 'Brush lettering', 'Painted strokes with real bristle streaks', 'brush paint painted stroke lettering calligraphy acrylic marker handwritten ink'],
    ['cutout', 'Photo in text', 'A photo that shows through the letters', 'cutout cut out photo image inside text mask knockout fill picture letters see through clipping'],
    ['quote', 'Poster quote', 'Chunky script with an outline and a deep shadow', 'poster quote retro script lettering outline shadow 70s groovy slogan motivation saying'],
    ['shapefit', 'Words in a shape', 'Words stretched to fill a heart, a cup or your own shape', 'shape fit fill words text calligram word cloud typography heart mountain glass silhouette draw blob polygon'],
    ['neon', 'Neon sign', 'Glowing tubes on a dark wall', 'neon sign glow light tube bar night open led lamp glowing'],
    ['block3d', '3D block letters', 'Solid letters with depth and a long shadow', '3d block letters extrude depth isometric long shadow retro bold title pop chunky'],
    ['foil', 'Foil and glitter', 'Gold, rose gold and holographic shine', 'foil glitter gold silver rose gold metallic shine sparkle holographic luxury wedding festive'],
    ['sticker', 'Sticker letters', 'Bubble letters with a die-cut edge', 'sticker bubble letters die cut outline cute kids label name tag puffy cartoon comic']
  ];
  WORDART_ROWS.forEach(function (r) {
    GEN_ROWS.push({ id: 'wordart-' + r[0], name: r[1], desc: r[2], icon: ['text', 'sparkle'], searchOnly: true, words: r[3] + ' word art text effect', run: function (c) { c.cmd('wordArt:' + r[0]); } });
  });
  /* Every app, generator, look and quick maker with its search words, for the quick search (le-studio-search.js), which
     ranks them with the rest of the studio: [{ id, name, desc, group, words, run(c) }]. */
  function studioRows() {
    var out = [];
    APP_ROWS.concat(GEN_ROWS).forEach(function (r) {
      out.push({ id: r.id, name: r.name, desc: r.desc, group: r.run ? 'Generate' : 'Apps', words: r.words || '',
        run: r.run || function (cx) { if (r.panel) cx.openPanel(r.panel); else cx.openPanel('apps', { app: r.id, back: 'apps' }); } });
    });
    MAKER_ROWS.forEach(function (m) { out.push({ id: 'maker-' + m[0], name: m[1], desc: 'Quick maker', group: 'Quick makers', words: m[2], run: function (cx) { openMaker(cx, m[0]); } }); });
    return out;
  }
  window.LEStudioApps = { search: studioSearch, rows: studioRows, wordart: function () { return WORDART_ROWS.map(function (r) { return r.slice(0, 3); }); }, makers: function () { return MAKER_ROWS.map(function (m) { return m[0]; }); }, bgfx: function () { return BGFX_ROWS.map(function (r) { return r[0]; }); } };
  function appsRoot(c, body) {
    var pk = LE.pk;
    var known = {};
    (P._apps || []).forEach(function (a) { known[a[0]] = 1; });
    var rows = APP_ROWS.filter(function (r) { return r.panel ? !!P[r.panel] : (known[r.id] || r.id === 'make'); });
    (P._apps || []).forEach(function (a) { if (!rows.some(function (r) { return r.id === a[0]; })) rows.push({ id: a[0], name: a[1], desc: a[3] || '', icon: [a[2]], words: a[1] + ' ' + (a[3] || '') + ' ' + (a[4] || '') }); });
    GEN_ROWS.forEach(function (g) { rows.push(Object.assign({ group: 'gen' }, g)); });
    MAKER_ROWS.forEach(function (m) { rows.push({ id: 'maker-' + m[0], name: m[1], desc: 'Quick maker', icon: ['wand'], group: 'makers', searchOnly: true, run: function (cx) { openMaker(cx, m[0]); }, words: m[2] }); });
    function iconFor(r) { for (var i = 0; i < r.icon.length; i++) if (!c.I || c.I[r.icon[i]]) return c.ic(r.icon[i]); return c.ic('apps'); }
    var st = pk.sticky(body);
    var host = c.h('<div class="sxm-apps"></div>');
    var empty = c.h('<div></div>');
    var q = c.S._appsQ || '';
    pk.search(st, { placeholder: 'Search apps or what you need', label: 'Search apps', value: q, help: 'apps.search', onInput: function (t) { c.S._appsQ = t; paint(t); } });
    /* Grouped by job, as compact rows (icon, name, one line): the photo apps first while a photo is selected. Brand kit gets
       its own icon (it shared Palette's). */
    var sel = c.one && c.one(), photoSel = !!(sel && sel.type === 'image');
    var GROUPS = [
      ['photo', 'For this photo', { erase: 1, enhance: 1, upscale: 1, art: 1, trace: 1, palette: 1, metadata: 1, compare: 1, batch: 1, redact: 1, watermark: 1 }],
      ['make', 'Make', null],
      ['brand', 'Brand and data', { brand: 1, fields: 1, chart: 1 }],
      ['gen', 'Generate', null],
      ['makers', 'Quick makers', null]
    ];
    if (!photoSel) GROUPS = [GROUPS[1], GROUPS[0], GROUPS[2], GROUPS[3], GROUPS[4]];
    var groupOf = function (r) { return r.group || GROUPS.filter(function (g) { return g[2] && g[2][r.id]; }).map(function (g) { return g[0]; })[0] || 'make'; };
    var lists = {};
    GROUPS.forEach(function (g) {
      var sec = pk.section(host, { title: g[0] === 'photo' && !photoSel ? 'Photo' : g[1] });
      sec.classList.add('sxm-sec');
      sec.setAttribute('data-group', g[0]);
      var list = c.h('<div class="sxm-grid sxm-list" role="list"></div>');
      sec.appendChild(list);
      lists[g[0]] = { sec: sec, list: list };
    });
    rows.forEach(function (r) {
      var icon = r.id === 'brand' ? (c.I && c.I.star ? c.ic('star') : iconFor(r)) : iconFor(r);
      var b = c.h('<button type="button" class="sxm-app sxm-row" role="listitem" data-app="' + c.esc(r.id) + '" data-le-help="apps.' + c.esc(r.id) + '"><span class="sxm-ic" aria-hidden="true">' + icon + '</span><span class="sxm-t"><span class="pk-tile-l">' + c.esc(r.name) + '</span><span class="sxm-d">' + c.esc(r.desc) + '</span></span></button>');
      var open = function () { if (r.run) return r.run(c); if (r.panel) return c.openPanel(r.panel); return c.openPanel('apps', { app: r.id, back: 'apps' }); };
      /* opening an app can keep the page busy: one frame of the wait is painted first (LE.fb.run, docs/FEEDBACK.md) */
      b.onclick = function () { if (LE.fb && LE.fb.run) LE.fb.run(b, open); else open(); };
      b._text = (r.name + ' ' + r.desc + ' ' + (r.words || '')).toLowerCase();
      r._el = b;
      r._i = rows.indexOf(r);
      lists[groupOf(r)].list.appendChild(b);
    });
    host.appendChild(empty);
    body.appendChild(host);
    function paint(text) {
      var words = queryWords(text);
      var shown = 0;
      /* With no words: every app and generator, makers stay under Quick makers. With words: every row that matches,
         makers included, best matches first in each group. */
      rows.forEach(function (r) {
        r._score = words.length ? score(words, r.name, r._el._text) : 0;
        var ok = words.length ? r._score > 0 : !r.searchOnly;
        r._el.hidden = !ok;
        if (ok) shown++;
      });
      Object.keys(lists).forEach(function (k) {
        rows.filter(function (r) { return groupOf(r) === k; })
          .sort(function (a, b) { return (b._score - a._score) || (a._i - b._i); }).forEach(function (r) { lists[k].list.appendChild(r._el); });
      });
      /* pk.section returns the body; its heading is a sibling inside .pk-sec, so the whole section hides. */
      Object.keys(lists).forEach(function (k) {
        var off = ![].some.call(lists[k].list.children, function (n) { return !n.hidden; });
        var s = lists[k].sec, wrap = s.parentNode && s.parentNode.classList.contains('pk-sec') ? s.parentNode : null;
        s.hidden = off;
        if (wrap) wrap.hidden = off;
      });
      /* While searching, the group holding the best match comes first; with no words, the usual order. */
      var best = function (k) { return Math.max.apply(null, [0].concat(rows.filter(function (r) { return !r._el.hidden && groupOf(r) === k; }).map(function (r) { return r._score; }))); };
      var order = GROUPS.map(function (g) { return g[0]; });
      if (words.length) order = order.map(function (k, i) { return [k, best(k), i]; }).sort(function (a, b) { return b[1] - a[1] || a[2] - b[2]; }).map(function (x) { return x[0]; });
      order.forEach(function (k) { var s = lists[k].sec, w = s.parentNode && s.parentNode.classList.contains('pk-sec') ? s.parentNode : s; if (w.parentNode === host) host.insertBefore(w, empty.parentNode === host ? empty : null); });
      empty.innerHTML = '';
      if (!shown) pk.empty(empty, { q: text, suggest: ['collage', 'watermark', 'certificates'], onSuggest: function (w) { var inp = st.querySelector('input'); if (inp) { inp.value = w; inp.dispatchEvent(new Event('input', { bubbles: true })); } } });
    }
    paint(q);
  }
  var BASE_APPS = P.apps;
  if (BASE_APPS && typeof BASE_APPS.render === 'function' && !BASE_APPS._root) {
    P.apps = Object.assign({}, BASE_APPS, {
      _root: true,
      render: function (c, body, o) {
        if (o && o.app) return BASE_APPS.render.apply(this, arguments);
        appsRoot(c, body);
      }
    });
  }

  P._appRender = P._appRender || {};
  Object.keys(APP_RENDER).forEach(function (k) { P._appRender[k] = APP_RENDER[k]; });

  /* Apps that read "the selected photo" follow the selection: tapping a photo on the canvas while Metadata (or Before / after)
     is open shows that photo, instead of the "Select a photo" note or the previous photo staying on screen. The Apps panel
     has no `select` flag (most apps keep their form state), so this hook re-renders only these. */
  var FOLLOW_SELECTION = { metadata: 1, compare: 1 };
  /* The studio's auto-open (le-studio.js autoPanel) leaves these apps on screen when a photo is picked on the canvas. */
  P._appFollows = FOLLOW_SELECTION;
  (P._hooks = P._hooks || {}).select = P._hooks.select || [];
  P._hooks.select.push(function (c) {
    if (!c || !c.S || c.S.panel !== 'apps' || c.S.preview || !c.renderPanel) return;
    var app = c.S.panelOpts && c.S.panelOpts.app;
    if (FOLLOW_SELECTION[app] !== 1) return;
    var img = c.targetImage && c.targetImage();
    var key = img ? img.id + '|' + img.src : '';
    if (key === c.S._appTarget) return;
    c.S._appTarget = key;
    c.renderPanel(true);
  });
})();
