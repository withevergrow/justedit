/* JustEdit studio: Glass and light (LE.bgfx draws; docs/BGFX.md). The "bgfx" panel: a tile per look (Reeded glass,
   Fluted glass, Sliced glow, Pixel stretch, Woven, Motion streaks, Dot lens grid, Echo glow, Soft tube), then the look's
   creator: a live preview, Randomise (always passes the quality gate), Keep colours, Undo, presets, palettes and custom
   colours, every setting, and Add as background / Add as element. With a photo selected the looks that take a photo show
   "On this photo"; Apply to photo replaces that photo's pixels in one undo step, and Edit look reopens the settings with
   the original photo while the studio is open. Opened from Apps → Generate, Ctrl+K and Edit photo → Filters.
   Styles: studio-bgfx.css (prefix bgx-). */
(function () {
  'use strict';
  var LE = window.LE;
  var P = window.LEStudioPanels = window.LEStudioPanels || {};
  var CMDS = P._cmds = P._cmds || {};
  if (!LE || !LE.bgfx) return;
  var B = LE.bgfx;
  function U() { return P._u || {}; }
  function pk() { return LE.pk || {}; }
  function clone(v) { return v == null ? v : JSON.parse(JSON.stringify(v)); }
  function seed() { return 1 + Math.floor(Math.random() * 2147483000); }
  var ICONS = {
    dice: '<rect x="4" y="4" width="16" height="16" rx="3.5"/><circle cx="9" cy="9" r="1.2" fill="currentColor"/><circle cx="15" cy="15" r="1.2" fill="currentColor"/><circle cx="15" cy="9" r="1.2" fill="currentColor"/><circle cx="9" cy="15" r="1.2" fill="currentColor"/>',
    undo: '<path d="M9 14L4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>',
    chevLeft: '<path d="M15 6l-6 6 6 6"/>',
    glass: '<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M8 4v16M12 4v16M16 4v16"/>'
  };
  function icons(c) { if (c && c.I) Object.keys(ICONS).forEach(function (k) { if (!c.I[k]) c.I[k] = ICONS[k]; }); }

  /* Panel state. made: settings of what this session made, by layer id ('bg' for the page background). */
  var ST = { look: null, p: null, hist: [], keep: false, target: null, made: {}, view: 'home' };
  var THUMBS = {};
  var GROUPS = [
    ['glass', 'Glass and light', ['reeded', 'fluted', 'sliced', 'stretch']],
    ['texture', 'Texture and photo', ['woven', 'motion', 'dotlens']],
    ['forms', 'Soft forms', ['echo', 'tube']]
  ];
  function looks() { return B.looks(); }
  function takesPhoto(L) { return L && L.mode !== 'gen'; }

  /* ---------- sizes and sources ---------- */
  function phone(c) { return !!(c.isPhone && c.isPhone()); }
  function pageSize(c) { var d = c.doc && c.doc(); return { w: (d && d.width) || 1080, h: (d && d.height) || 1350 }; }
  function fitLong(w, h, long) { var s = long / Math.max(w, h); return { w: Math.max(8, Math.round(w * s)), h: Math.max(8, Math.round(h * s)) }; }
  /* The selected photo's visible pixels (its crop), at most `long` on the long side. */
  function photoPixels(c, layer, long) {
    var src = ST.made[layer.id] && ST.made[layer.id].orig ? ST.made[layer.id].orig : { src: layer.src, crop: layer.crop };
    var m = c.mem && c.mem[src.src];
    if (!m || !m.canvas) return null;
    var cr = src.crop || { x: 0, y: 0, w: 1, h: 1 }, cw = m.canvas.width, ch = m.canvas.height;
    var sw = Math.max(1, cw * cr.w), sh = Math.max(1, ch * cr.h);
    var t = long ? fitLong(sw, sh, Math.min(long, Math.max(sw, sh))) : { w: Math.round(sw), h: Math.round(sh) };
    var o = document.createElement('canvas');
    o.width = t.w; o.height = t.h;
    var g = o.getContext('2d');
    g.imageSmoothingEnabled = true;
    try { g.imageSmoothingQuality = 'high'; } catch (e) {}
    g.drawImage(m.canvas, cw * cr.x, ch * cr.y, sw, sh, 0, 0, t.w, t.h);
    return o;
  }
  function photoLayer(c) { var l = c.one && c.one(); return l && l.type === 'image' ? l : null; }

  /* ---------- thumbnails (drawn a few at a time so the panel opens at once) ---------- */
  var queue = [], busy = false;
  function thumb(id, p, src, key, img) {
    if (THUMBS[key]) { img.src = THUMBS[key]; return; }
    queue.push(function () {
      if (!img.isConnected) return;
      try {
        var a = src ? src.height / src.width : 1.25, s = a > 1 ? { w: Math.round(176 / a), h: 176 } : { w: 176, h: Math.round(176 * a) };
        var cv = B.render(id, p, { w: s.w, h: s.h, src: src, preview: true });
        THUMBS[key] = cv.toDataURL('image/jpeg', 0.82);
        img.src = THUMBS[key];
      } catch (e) {}
    });
    pump();
  }
  function pump() {
    if (busy || !queue.length) return;
    busy = true;
    setTimeout(function () { var f = queue.shift(); busy = false; if (f) f(); pump(); }, 16);
  }

  /* ---------- the panel ---------- */
  P.bgfx = {
    title: 'Glass and light', eyebrow: 'Backgrounds', select: true,
    render: function (c, body, opts) {
      icons(c);
      opts = opts || {};
      if (U().needProject && U().needProject(c, body)) return;
      var sel = c.one && c.one();
      if (opts.look && B.get(opts.look)) {
        var ph = opts.photo !== false && takesPhoto(B.get(opts.look)) && photoLayer(c);
        start(c, opts.look, ph ? ph.id : null);
        delete opts.look;
      } else if (sel && ST.made[sel.id] && ST.view !== 'edit') {
        ST.look = ST.made[sel.id].look; ST.p = clone(ST.made[sel.id].p); ST.target = ST.made[sel.id].photo ? sel.id : null; ST.edit = sel.id; ST.hist = []; ST.view = 'edit';
      }
      var host = c.h('<div class="bgx-panel"></div>');
      body.appendChild(host);
      if (ST.view === 'edit' && ST.look && B.get(ST.look)) editor(c, host, body);
      else home(c, host);
    }
  };
  function start(c, id, photoId) {
    var L = B.get(id);
    ST.look = id; ST.target = photoId || null; ST.edit = null; ST.hist = []; ST.view = 'edit';
    ST.p = B.preset(id, 0);
    if (L.mode === 'filter' && !photoId) ST.view = 'home';
  }

  function home(c, host) {
    ST.view = 'home';
    var sel = photoLayer(c);
    var top = c.h('<div class="sx-card bgx-intro"><span class="bgx-intro-t"><strong>Glass, light and texture</strong><small>Backgrounds made from colours and maths, or from your photo. Made on this device.</small></span></div>');
    var go = U().btn(c, 'Randomise a background', 'dice', 'btn btn-gold bgx-rand-new', function () {
      var gens = looks().filter(function (L) { return L.mode !== 'filter'; });
      var L = gens[Math.floor(Math.random() * gens.length)];
      start(c, L.id, null);
      ST.p = B.random(L.id, seed(), {});
      c.renderPanel(true);
    });
    top.appendChild(go);
    host.appendChild(top);
    if (sel) {
      var srcSmall = photoPixels(c, sel, 176);
      var sec = pk().section(host, { title: 'On this photo', desc: 'Turn the selected photo into glass, fabric or light.' });
      var g = c.h('<div class="bgx-grid"></div>');
      looks().filter(takesPhoto).forEach(function (L) {
        g.appendChild(tile(c, L, srcSmall, sel.src + JSON.stringify(sel.crop || null), function () { start(c, L.id, sel.id); c.renderPanel(true); }));
      });
      sec.appendChild(g);
    }
    GROUPS.forEach(function (gr) {
      var list = gr[2].map(B.get).filter(function (L) { return L && L.mode !== 'filter'; });
      looks().forEach(function (L) { if (L.mode !== 'filter' && GROUPS.every(function (x) { return x[2].indexOf(L.id) < 0; }) && gr[0] === 'forms') list.push(L); });
      if (!list.length) return;
      var s2 = pk().section(host, { title: gr[1] });
      var g2 = c.h('<div class="bgx-grid"></div>');
      list.forEach(function (L) { g2.appendChild(tile(c, L, null, '', function () { start(c, L.id, null); c.renderPanel(true); })); });
      s2.appendChild(g2);
    });
    host.appendChild(U().note(c, 'Randomise only keeps designs that pass a quality check: enough contrast, no blank or broken results.'));
  }
  function tile(c, L, src, key, fn) {
    var b = c.h('<button type="button" class="bgx-tile"><span class="bgx-art"><img alt=""></span><span class="bgx-name"></span><small class="bgx-desc"></small></button>');
    b.setAttribute('data-look', L.id);
    b.querySelector('.bgx-name').textContent = L.name;
    b.querySelector('.bgx-desc').textContent = L.desc || '';
    b.onclick = fn;
    thumb(L.id, B.preset(L.id, 0), src, L.id + '|' + key, b.querySelector('img'));
    return b;
  }

  /* ---------- the creator ---------- */
  function editor(c, host, body) {
    var L = B.get(ST.look), id = L.id;
    var target = ST.target ? c.L(ST.target) : null;
    if (ST.target && (!target || target.type !== 'image')) { ST.target = null; target = null; }
    if (L.mode === 'filter' && !target) { home(c, host); return; }
    ST.p = B.clean(id, ST.p || B.preset(id, 0));
    var src = target ? photoPixels(c, target, phone(c) ? 300 : 420) : null;

    var topb = c.h('<div class="bgx-top"><button type="button" class="bgx-back">' + c.ic('chevLeft') + '<span>All looks</span></button><span class="bgx-what"></span></div>');
    topb.querySelector('.bgx-what').textContent = target ? 'On the selected photo' : ST.edit ? 'Editing' : 'New background';
    topb.querySelector('.bgx-back').onclick = function () { ST.view = 'home'; ST.edit = null; c.renderPanel(true); };
    host.appendChild(topb);

    /* preview */
    var head = c.h('<div class="sx-card bgx-head"><div class="bgx-prev"><canvas role="img"></canvas></div><div class="bgx-head-t"><strong></strong><small></small></div><div class="bgx-acts"></div></div>');
    head.querySelector('strong').textContent = L.name;
    head.querySelector('small').textContent = L.desc || '';
    var cv = head.querySelector('canvas');
    cv.setAttribute('aria-label', L.name + ' preview');
    var ps = src ? { w: src.width, h: src.height } : (function () { var s = pageSize(c); return fitLong(s.w, s.h, phone(c) ? 300 : 420); })();
    var raf = 0;
    function draw() {
      raf = 0;
      try { B.render(id, ST.p, { w: ps.w, h: ps.h, src: src, canvas: cv, preview: true }); } catch (e) { /* a broken setting never breaks the panel */ }
    }
    function redraw() { if (!raf) raf = requestAnimationFrame(function () { if (LE.fb) LE.fb.redraw(cv, draw); else draw(); }); }
    var acts = head.querySelector('.bgx-acts');
    var rb = U().btn(c, 'Randomise', 'dice', 'btn btn-gold bgx-randomise', function () {
      push();
      ST.p = B.random(id, seed(), { src: src, keep: ST.keep ? { colors: ST.p.colors } : null });
      c.renderPanel(true);
    });
    acts.appendChild(rb);
    var kb = c.h('<label class="bgx-keep"><input type="checkbox"><span>Keep colours</span></label>');
    kb.querySelector('input').checked = ST.keep;
    kb.querySelector('input').onchange = function () { ST.keep = this.checked; };
    acts.appendChild(kb);
    var ub = U().btn(c, 'Undo', 'undo', 'btn btn-ghost btn-sm bgx-undo', function () { if (!ST.hist.length) return; ST.p = ST.hist.pop(); c.renderPanel(true); });
    ub.disabled = !ST.hist.length;
    acts.appendChild(ub);
    host.appendChild(head);
    draw();

    function push() { ST.hist.push(clone(ST.p)); if (ST.hist.length > 30) ST.hist.shift(); }
    var pushed = false;
    function set(k, v, live) {
      if (!pushed) { push(); pushed = true; ub.disabled = false; }
      ST.p[k] = v;
      if (!live) pushed = false;
      redraw();
    }

    /* presets */
    if (L.presets.length) {
      var s0 = pk().section(host, { title: 'Presets' });
      var row = c.h('<div class="bgx-presets"></div>');
      L.presets.forEach(function (pr, k) {
        var b = c.h('<button type="button" class="bgx-pre"><span class="bgx-pre-art"><img alt=""></span><span></span></button>');
        b.lastChild.textContent = pr.name;
        b.onclick = function () { push(); ST.p = B.clean(id, Object.assign({}, pr.p, ST.keep ? { colors: ST.p.colors } : {})); c.renderPanel(true); };
        thumb(id, B.clean(id, pr.p), src ? photoPixels(c, target, 176) : null, id + '|pre' + k + '|' + (target ? target.src : ''), b.querySelector('img'));
        row.appendChild(b);
      });
      s0.appendChild(row);
    }

    /* colours: palettes and custom */
    var colParam = L.params.filter(function (d) { return d.type === 'colors'; })[0];
    /* On a photo the colours come from the photo, unless the look tints with them (look.colorsOnPhoto). */
    if (colParam && (!target || L.colorsOnPhoto)) {
      var s1 = pk().section(host, { title: colParam.label || 'Colours' });
      var cur = c.h('<div class="bgx-cols" role="group" aria-label="Colours"></div>');
      function paintCur() {
        cur.innerHTML = '';
        ST.p[colParam.key].forEach(function (col, i) {
          var b = c.h('<button type="button" class="bgx-col" title="Change this colour"></button>');
          b.style.setProperty('--c', col);
          b.setAttribute('aria-label', 'Colour ' + (i + 1) + ', ' + col + '. Change it');
          b.onclick = function () {
            c.colorPop(b, { value: col, onChange: function (v) { if (typeof v !== 'string' || !/^#[0-9a-f]{6}$/i.test(v)) return; var arr = ST.p[colParam.key].slice(); arr[i] = v.toUpperCase(); set(colParam.key, arr, true); b.style.setProperty('--c', v); } });
          };
          cur.appendChild(b);
        });
        var n = ST.p[colParam.key].length;
        if (n < (colParam.max || 5)) {
          var add = c.h('<button type="button" class="btn btn-ghost btn-sm bgx-col-add"><span>Add colour</span></button>');
          add.onclick = function () { var arr = ST.p[colParam.key].slice(); arr.push(arr[arr.length - 1]); set(colParam.key, arr); paintCur(); };
          cur.appendChild(add);
        }
        if (n > (colParam.min || 2)) {
          var rem = c.h('<button type="button" class="btn btn-ghost btn-sm bgx-col-rem"><span>Remove last</span></button>');
          rem.onclick = function () { var arr = ST.p[colParam.key].slice(0, -1); set(colParam.key, arr); paintCur(); };
          cur.appendChild(rem);
        }
      }
      paintCur();
      s1.appendChild(cur);
      var pals = (L.palettes && L.palettes.length ? L.palettes.map(B.palette).filter(Boolean) : []).concat(B.palettes.filter(function (pp) { return !L.palettes || L.palettes.indexOf(pp.id) < 0; }));
      var pr2 = c.h('<div class="bgx-pals" role="group" aria-label="Colour sets"></div>');
      pals.forEach(function (pp) {
        var b = c.h('<button type="button" class="bgx-pal"><span class="bgx-pal-sw"></span><span></span></button>');
        b.querySelector('.bgx-pal-sw').style.background = 'linear-gradient(90deg,' + pp.colors.join(',') + ')';
        b.lastChild.textContent = pp.name;
        b.onclick = function () { set(colParam.key, pp.colors.slice(0, colParam.max || 6)); paintCur(); };
        pr2.appendChild(b);
      });
      s1.appendChild(pr2);
    }

    /* every other setting, grouped by its `group` (default "Settings") */
    var groups = {}, order = [];
    L.params.forEach(function (d) {
      if (d.type === 'colors' || d.hidden) return;
      if ((d.photo === false && target) || (d.photo === true && !target)) return;
      var gname = d.group || 'Settings';
      if (!groups[gname]) { groups[gname] = []; order.push(gname); }
      groups[gname].push(d);
    });
    order.forEach(function (gname) {
      var s = pk().section(host, { title: gname });
      groups[gname].forEach(function (d) { control(c, s, d, set); });
    });

    /* actions */
    var hint = c.h('<p class="sx-note bgx-made" aria-live="polite"></p>');
    host.appendChild(hint);
    var primary, secondary;
    if (target) {
      primary = { label: ST.made[target.id] ? 'Update photo' : 'Apply to photo', icon: 'check', onClick: function () { make(c, 'photo', hint); } };
      secondary = { label: 'Add as new layer', onClick: function () { make(c, 'element', hint); } };
    } else if (ST.edit && ST.made[ST.edit]) {
      primary = { label: 'Update on page', icon: 'check', onClick: function () { make(c, 'update', hint); } };
      secondary = { label: 'Add another', onClick: function () { make(c, 'element', hint); } };
    } else {
      primary = { label: 'Add as background', icon: 'check', onClick: function () { make(c, 'background', hint); } };
      secondary = { label: 'Add as element', onClick: function () { make(c, 'element', hint); } };
    }
    pk().footer(body, primary, secondary);
  }

  function control(c, host, d, set) {
    var v = ST.p[d.key];
    if (d.type === 'range') {
      pk().slider(host, { label: d.label, min: d.min, max: d.max, step: d.step || (d.max - d.min > 20 ? 1 : 0.01), value: v, reset: d.def, unit: d.unit || '',
        onInput: function (x) { set(d.key, x, true); }, onChange: function (x) { set(d.key, x, false); } });
    } else if (d.type === 'select') {
      var wrap = c.h('<div class="bgx-ctl"><span class="bgx-ctl-l"></span></div>');
      wrap.firstChild.textContent = d.label;
      host.appendChild(wrap);
      var items = d.options.map(function (o) { return { id: o[0], label: o[1] }; });
      if (items.length <= 3) pk().seg(wrap, items, { value: v, label: d.label, onChange: function (x) { set(d.key, x); } });
      else pk().chips(wrap, items, { value: v, label: d.label, scroll: false, onChange: function (x) { if (x != null) set(d.key, x); } });
    } else if (d.type === 'bool') {
      var t = c.h('<label class="bgx-toggle"><input type="checkbox"><span></span></label>');
      t.querySelector('span').textContent = d.label;
      t.querySelector('input').checked = !!v;
      t.querySelector('input').onchange = function () { set(d.key, this.checked); };
      host.appendChild(t);
    } else if (d.type === 'color') {
      var cw = c.h('<div class="bgx-ctl bgx-ctl-color"><span class="bgx-ctl-l"></span><button type="button" class="bgx-col"></button></div>');
      cw.firstChild.textContent = d.label;
      var b = cw.querySelector('button');
      b.style.setProperty('--c', v);
      b.setAttribute('aria-label', d.label + ', ' + v + '. Change it');
      b.onclick = function () { c.colorPop(b, { value: ST.p[d.key], onChange: function (x) { if (typeof x !== 'string' || !/^#[0-9a-f]{6}$/i.test(x)) return; set(d.key, x.toUpperCase(), true); b.style.setProperty('--c', x); } }); };
      host.appendChild(cw);
    }
  }

  /* ---------- making the image ---------- */
  function toFile(cv, name) {
    return new Promise(function (ok, no) {
      cv.toBlob(function (b) { if (!b) { no(new Error('Could not save the picture.')); return; } ok(new File([b], name + '.jpg', { type: 'image/jpeg' })); }, 'image/jpeg', 0.93);
    });
  }
  function make(c, how, hint) {
    var L = B.get(ST.look), p = clone(ST.p), target = ST.target ? c.L(ST.target) : null;
    var cap = phone(c) ? 1800 : 2600;
    var src = null, size;
    if (target) {
      src = photoPixels(c, target, cap);
      if (!src) { c.toast('This photo is still loading. Try again in a moment.'); return; }
      size = { w: src.width, h: src.height };
    } else {
      var s = pageSize(c);
      size = Math.max(s.w, s.h) > cap ? fitLong(s.w, s.h, cap) : { w: Math.round(s.w), h: Math.round(s.h) };
      if (how === 'element') size = fitLong(s.w, s.h, Math.min(cap, Math.max(s.w, s.h)));
    }
    hint.textContent = 'Making it…';
    var btns = Array.prototype.slice.call(document.querySelectorAll('.pk-footer button'));
    btns.forEach(function (b) { b.disabled = true; });
    /* let the note paint before the full-size render takes the main thread */
    setTimeout(function () {
      var cv;
      try { cv = B.render(L.id, p, { w: size.w, h: size.h, src: src }); }
      catch (e) { hint.textContent = 'That did not work. Try other settings.'; btns.forEach(function (b) { b.disabled = false; }); return; }
      toFile(cv, L.name.replace(/\s+/g, '-').toLowerCase()).then(function (file) {
        if (how === 'photo') {
          var orig = ST.made[target.id] && ST.made[target.id].orig ? ST.made[target.id].orig : { src: target.src, crop: clone(target.crop || null) };
          if (c.one && (!c.one() || c.one().id !== target.id)) c.scene.select([target.id]);
          return c.replaceImage(file).then(function (meta) {
            if (!meta) throw new Error('replace');
            ST.made[target.id] = { look: L.id, p: p, photo: true, orig: orig };
            return 'Applied ' + L.name + ' to the photo. Undo puts it back.';
          });
        }
        return c.ingest(file).then(function (meta) {
          if (how === 'background') {
            var d = c.doc(), prev = (d && d.background) || {};
            c.batch(function () { c.scene.setBackground({ type: 'image', src: meta.id, fit: 'cover', color: prev.color || '#ffffff' }); });
            ST.made.bg = { look: L.id, p: p };
            return 'Set as the page background.';
          }
          if (how === 'update' && ST.edit && c.L(ST.edit)) {
            c.scene.select([ST.edit]);
            return c.replaceImage(meta.id).then(function () { ST.made[ST.edit] = { look: L.id, p: p }; return 'Updated.'; });
          }
          var lid = c.placeImage(meta.id);
          if (typeof lid === 'string') { ST.made[lid] = { look: L.id, p: p }; ST.edit = lid; }
          return 'Added to the page. Move or resize it like a photo.';
        });
      }).then(function (msg) {
        hint.textContent = msg;
        btns.forEach(function (b) { b.disabled = false; });
      }, function () {
        hint.textContent = 'That did not work. Try again.';
        btns.forEach(function (b) { b.disabled = false; });
      });
    }, 30);
  }

  /* c.cmd('bgfx') or c.cmd('bgfx:reeded') */
  CMDS.bgfx = function (c, arg) { (c || window.LEStudio).openPanel('bgfx', typeof arg === 'object' && arg ? arg : arg ? { look: String(arg) } : {}); };
  /* Edit photo → Filters row (le-studio-photo.js): each tile's art becomes this look on the photo. */
  function photoThumbs(c, img, row) {
    var src = photoPixels(c, img, 176);
    if (!src) return;
    Array.prototype.forEach.call(row.querySelectorAll('[data-look]'), function (b) {
      var id = b.getAttribute('data-look'), art = b.querySelector('.sx-filter-art');
      if (!B.get(id) || !art) return;
      var im = new Image();
      im.onload = function () { art.style.backgroundImage = 'url(' + im.src + ')'; };
      Object.defineProperty(im, 'isConnected', { get: function () { return b.isConnected; } });
      thumb(id, B.preset(id, 0), src, id + '|' + img.src + JSON.stringify(img.crop || null), im);
    });
  }
  window.LEStudioBgfx = { state: ST, groups: GROUPS, photoThumbs: photoThumbs };
})();
