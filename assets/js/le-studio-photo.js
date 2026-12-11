/* JustEdit studio: Edit photo (WP4, round 4 multi-step pass). One panel for the photo being edited.

   - It opens on a home: the main tools as cards, each with a quick row that works in one tap (Remove background and Crop,
     Adjust with Auto / Brighter / Warmer / Vivid, Filters and Looks as four pictures of this photo, Effects, Retouch, then
     Replace / Set as background / Reset). A card's head drills into its page (LE.pk.drill: Back chevron, Alt+Left, the home
     keeps its scroll). Selecting a photo on the canvas opens this home (P.edit for a photo renders it, le-studio.js autoPanel).
   - Adjust, Filters and Looks are sibling pages with a segmented control in the page's sticky region, next to a
     hold-to-compare button (the footer button and the \ key do the same).
   - Adjust: the four sliders people use most (Brightness, Contrast, Saturation, Warmth) in view, the rest in folds (Light,
     Colour, Detail & texture). Values are editable; a double-click on the label, the value or the track resets one.
   - Filters and Looks: picking one puts its name, an Intensity slider and a reset in a tune bar that stays in view (the sticky
     region on desktop, a bar pinned to the bottom of the sheet on phones), so a pick low in the list never leaves its slider
     out of sight. The looks module (le-studio-looks.js) and the recipes list (le-studio-recipes.js) draw into it.
   - The page in view is part of the panel options (o.page), so a redraw (undo, another photo, a module arriving) returns to
     it without the slide-in; Back clears it.

   The earlier ids stay aliases: ?tool=adjust | filters | recipes and openPanel('adjust' | 'filters' | 'recipes') open this
   panel on that page. Loaded through the loader map (le-studio-lazy.js, module "photo"); the earlier panels stay reachable as
   LEStudioPanels._classic (the Filters fallback). Styles: studio-photo.css (prefix ph-). */
(function () {
  'use strict';
  var LE = window.LE, P = window.LEStudioPanels, M = LE && LE.modules;
  if (!LE || !P || (P.photo && P.photo._real)) return;
  var PAGES = { adjust: 'Adjust', filters: 'Filters', looks: 'Looks', effects: 'Effects', plain: 'Remove a plain colour' };
  var SEG = [['adjust', 'Adjust'], ['filters', 'Filters'], ['looks', 'Looks']];
  var QUICK_FILTERS = [['vivid', 'Vivid'], ['warm', 'Warm'], ['film', 'Film'], ['mono', 'Mono']];
  var QUICK_LOOKS = ['golden-hour', 'vintage-film', 'feed-pop', 'classic-bw'];
  var SHORT = { 'golden-hour': 'Golden', 'vintage-film': 'Vintage', 'feed-pop': 'Feed pop', 'classic-bw': 'B&W' };
  var ST = { sync: null, token: 0, homeSync: null };
  var thumbs = new Map(), THUMB_MAX = 80, thumbChain = Promise.resolve();

  /* Icons this panel adds to the studio's set (24 px grid, stroke). */
  var ICONS = {
    'ph-cutout': '<path d="M8.5 4.5c-2 0-3.5 1.6-3.5 3.6 0 1.5.9 2.6 1.8 3.4L5 20.5h3l1.3-4.2h5.4l1.3 4.2h3l-1.8-9c.9-.8 1.8-1.9 1.8-3.4 0-2-1.5-3.6-3.5-3.6-1.4 0-2.6.8-3.5 2-.9-1.2-2.1-2-3.5-2z" stroke-dasharray="2.4 2.2"/>',
    'ph-sun': '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M4.6 4.6 6 6M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4 6 18M18 6l1.4-1.4"/>',
    'ph-warm': '<path d="M10 14.5V5a2 2 0 0 1 4 0v9.5a4 4 0 1 1-4 0z"/><path d="M12 10v6"/>',
    'ph-vivid': '<path d="M12 3.5s6 6.4 6 10.5a6 6 0 0 1-12 0c0-4.1 6-10.5 6-10.5z"/><path d="M9 14.5a3 3 0 0 0 3 3"/>',
    'ph-heal': '<rect x="3.5" y="8.5" width="17" height="7" rx="3.5" transform="rotate(-45 12 12)"/><path d="M12 10.6v2.8M10.6 12h2.8"/>',
    'ph-redeye': '<path d="M2.5 12s3.5-6.5 9.5-6.5S21.5 12 21.5 12s-3.5 6.5-9.5 6.5S2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/><circle cx="12" cy="12" r=".6"/>',
    'ph-patch': '<rect x="4" y="4" width="9" height="9" rx="2" stroke-dasharray="2 2"/><rect x="11" y="11" width="9" height="9" rx="2"/>',
    'ph-shadow': '<rect x="4" y="4" width="12" height="12" rx="2"/><path d="M20 8v10a2 2 0 0 1-2 2H8"/>',
    'ph-round': '<path d="M4 20V10a6 6 0 0 1 6-6h10"/>'
  };
  function icons(c) { if (c && c.I) Object.keys(ICONS).forEach(function (k) { if (!c.I[k]) c.I[k] = ICONS[k]; }); }

  function el(tag, cls, html) { var n = document.createElement(tag); if (cls) n.className = cls; if (html != null) n.innerHTML = html; return n; }
  function btnEl(cls, html, label) { var b = el('button', cls, html); b.type = 'button'; if (label) { b.setAttribute('aria-label', label); b.title = label; } return b; }
  function pk() { return LE.pk; }
  function recipes() { return P._recipes || null; }
  function pageOf(o) { var p = o && (o.page || o.tab); return PAGES[p] ? p : null; }
  function tabOf(o) { var t = pageOf(o); return t === 'filters' || t === 'looks' ? t : 'adjust'; }
  function phone(c) { try { return !!c.isPhone(); } catch (e) { return false; } }
  function num(v) { return typeof v === 'number' && isFinite(v) ? v : 0; }

  /* ---------- Auto: a first pass from the photo's own histogram ---------- */
  function auto(c, id) {
    var l = c.L(id), m = l && c.mem[l.src];
    if (!m) return;
    var small = LE.fit(m.canvas, 160), hst = LE.histogram(small), total = 0, sum = 0, sat = 0;
    for (var i = 0; i < 256; i++) { var n = hst.r[i] + hst.g[i] + hst.b[i]; total += n; sum += n * i; }
    var mean = sum / Math.max(1, total);
    var data = small.getContext('2d').getImageData(0, 0, small.width, small.height).data;
    for (var j = 0; j < data.length; j += 16) { var mx = Math.max(data[j], data[j + 1], data[j + 2]), mn = Math.min(data[j], data[j + 1], data[j + 2]); sat += mx ? (mx - mn) / mx : 0; }
    sat /= Math.max(1, data.length / 16);
    c.patch(id, { adjust: Object.assign({}, l.adjust || {}, {
      exposure: Math.round(c.clamp((118 - mean) / 160, -0.5, 0.5) * 100) / 100,
      contrast: 10, shadows: mean < 110 ? 14 : 6, highlights: mean > 150 ? -16 : -6,
      vibrance: sat < 0.35 ? 18 : 8, sharpness: 12
    }) });
    c.toast('Auto-enhanced. Fine-tune with the sliders.');
  }
  /* One tap nudges from the home: each is one undo step, within the slider's range. */
  function nudge(c, id, deltas) {
    var l = c.L(id);
    if (!l) return;
    var defs = {};
    c.ADJ.forEach(function (g) { g[2].forEach(function (d) { defs[d[0]] = d; }); });
    var next = Object.assign({}, l.adjust || {});
    Object.keys(deltas).forEach(function (k) {
      var d = defs[k], mul = (d && d[5]) || 1, lo = d ? d[2] * mul : -100, hi = d ? d[3] * mul : 100;
      next[k] = Math.round(Math.max(lo, Math.min(hi, num(next[k]) + deltas[k] * mul)) * 1000) / 1000;
    });
    c.patch(id, { adjust: next }, c.gesture());
  }

  /* ---------- Header: the photo being edited, as a 32 px picture ---------- */
  function headThumb(c, img) {
    try {
      var head = c.E.panelHead, t = head && head.querySelector('.sx-panel-title, .pk-title');
      if (!t || !t.parentNode) return;
      var old = head.querySelector('.ph-thumb');
      if (old) old.remove();
      var th = el('span', 'ph-thumb');
      th.setAttribute('role', 'img');
      th.setAttribute('aria-label', 'Editing ' + (img.name || 'this photo'));
      th.title = 'Editing ' + (img.name || 'this photo');
      t.parentNode.insertBefore(th, t);
      c.thumbUrl(img.src).then(function (u) { if (u && th.isConnected) th.style.backgroundImage = 'url(' + u + ')'; });
    } catch (e) { /* the header is the shell's; no thumbnail is fine */ }
  }
  function setTitle(c, text) {
    var t = c.E.panelHead && c.E.panelHead.querySelector('.sx-panel-title h2, .pk-title');
    if (t) t.textContent = text;
    if (c.E.panel) c.E.panel.setAttribute('aria-label', text);
  }

  /* ---------- Small pictures of this photo with one filter or recipe (home quick rows) ---------- */
  function sourceOf(c, img, side) {
    var m = c.mem && c.mem[img.src];
    if (!m || !m.canvas) return null;
    var cr = img.crop || { x: 0, y: 0, w: 1, h: 1 };
    var sw = m.canvas.width * cr.w, sh = m.canvas.height * cr.h, s = Math.min(1, side / Math.max(1, Math.max(sw, sh)));
    var cv = document.createElement('canvas');
    cv.width = Math.max(1, Math.round(sw * s)); cv.height = Math.max(1, Math.round(sh * s));
    var x = cv.getContext('2d');
    x.imageSmoothingQuality = 'high';
    x.drawImage(m.canvas, m.canvas.width * cr.x, m.canvas.height * cr.y, sw, sh, 0, 0, cv.width, cv.height);
    return cv;
  }
  function remember(k, v) { thumbs.delete(k); thumbs.set(k, v); while (thumbs.size > THUMB_MAX) thumbs.delete(thumbs.keys().next().value); return v; }
  function paintThumb(art, key, src, steps) {
    if (thumbs.has(key)) { art.style.backgroundImage = 'url(' + thumbs.get(key) + ')'; art.classList.add('is-ready'); return; }
    if (!src || !LE.applySteps) return;
    thumbChain = thumbChain.then(function () {
      if (!art.isConnected) return null;
      return LE.applySteps(src, steps).then(function (r) {
        var u = remember(key, r.canvas.toDataURL('image/jpeg', 0.8));
        if (art.isConnected) { art.style.backgroundImage = 'url(' + u + ')'; art.classList.add('is-ready'); }
      });
    }).catch(function () {});
  }

  /* ---------- Hold to compare: press and hold (pointer, Space or Enter) to see the original ---------- */
  function holdBtn(c) {
    var b = btnEl('pk-iconbtn ph-hold has-label', c.ic('compare') + '<span>Compare</span>', 'Hold to compare with the original');
    b.setAttribute('data-cmd', 'compareHold');   /* the shell's pointer handler holds and releases it */
    b.setAttribute('data-le-help', 'adjust.compare');
    b.setAttribute('data-le-help-at', 'none');
    var down = false;
    b.addEventListener('keydown', function (e) { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); down = true; c.compareHold(true); } });
    b.addEventListener('keyup', function (e) { if (down && (e.key === ' ' || e.key === 'Enter')) { down = false; c.compareHold(false); } });
    b.addEventListener('blur', function () { if (down) { down = false; c.compareHold(false); } });
    return b;
  }

  /* ---------- The tune bar: the picked filter or look, its Intensity and a reset, always in view ----------
     show({ key, name, kind, value, def, onInput(v, key), help }) draws (or updates) it; hide() empties it. A drag is one undo
     step. onSettle(fn) is called when a drag or a typed value lets go, so a list can redraw without stealing the pointer. */
  function tuneBar(c, mount) {
    var box = el('div', 'ph-tune');
    box.setAttribute('role', 'group');
    var head = el('div', 'ph-tune-h');
    var txt = el('span', 'ph-tune-t', '<b></b><small></small>');
    var reset = btnEl('pk-iconbtn ph-tune-reset', c.ic('reset'), 'Reset intensity');
    head.appendChild(txt); head.appendChild(reset);
    box.appendChild(head);
    var slot = el('div', 'ph-tune-s');
    box.appendChild(slot);
    var cur = null, s = null, gkey = null, settle = [];
    function done() { gkey = null; settle.forEach(function (f) { try { f(); } catch (e) {} }); }
    box.addEventListener('change', function () { setTimeout(done, 0); });
    box.addEventListener('focusout', function () { setTimeout(done, 0); });
    /* A pointer drag ends with the slider let go, so the list under it can catch up. */
    box.addEventListener('pointerup', function () { setTimeout(function () { var a = document.activeElement; if (a && box.contains(a) && a.type === 'range') a.blur(); }, 0); });
    reset.onclick = function () { if (!cur) return; var k = c.gesture(); s.set(cur.def); cur.onInput(cur.def, k); done(); };
    mount.appendChild(box);
    mount.hidden = true;
    var api = {
      el: box,
      onSettle: function (f) { settle.push(f); },
      show: function (o) {
        var same = cur && s && cur.key === o.key;
        cur = o;
        mount.hidden = false;
        txt.querySelector('b').textContent = o.name;
        txt.querySelector('small').textContent = o.kind || '';
        box.setAttribute('aria-label', 'Intensity of ' + o.name);
        reset.disabled = o.value === o.def;
        if (same) { if (!slot.contains(document.activeElement)) s.set(o.value); return; }
        slot.innerHTML = '';
        s = pk().slider(slot, {
          label: 'Intensity', min: 0, max: 100, step: 1, value: o.value, reset: o.def, unit: '%', help: o.help || 'photo.tune',
          onInput: function (v) { gkey = gkey || c.gesture(); reset.disabled = v === cur.def; cur.onInput(v, gkey); },
          onChange: function () { gkey = null; }
        });
        s.input.setAttribute('aria-label', 'Intensity');
        s.el.setAttribute('data-key', 'intensity');
        /* One compact row: name, the editable value and reset; the track under it. */
        var old = head.querySelector('.pk-slider-v');
        if (old) old.remove();
        head.insertBefore(s.el.querySelector('.pk-slider-v'), reset);
        dblReset(s, function () { return cur.def; }, function (v) { cur.onInput(v, c.gesture()); });
      },
      hide: function () { cur = null; s = null; slot.innerHTML = ''; var v = head.querySelector('.pk-slider-v'); if (v) v.remove(); mount.hidden = true; },
      current: function () { return cur; }
    };
    return api;
  }
  /* The kit resets on a double-click of the label or the value; the track does the same here. */
  function dblReset(s, def, write) {
    s.input.addEventListener('dblclick', function (e) { e.preventDefault(); var v = def(); s.set(v); write(v); });
  }

  /* ---------- Adjust ---------- */
  var ADJ_TOP = ['brightness', 'contrast', 'saturation', 'warmth'];
  var ADJ_FOLDS = [['Light', 'adjust.light', ['exposure', 'highlights', 'shadows'], 'adjust.group.light'],
    ['Colour', 'adjust.color', ['vibrance', 'tint', 'hue'], 'adjust.group.color'],
    ['Detail & texture', 'adjust.texture', ['sharpness', 'blur', 'grain', 'vignette'], 'adjust.group.texture']];
  function renderAdjust(c, host, img) {
    var id = img.id, a = img.adjust || {}, sliders = [];
    var quick = el('div', 'sx-quick ph-quick');
    quick.setAttribute('role', 'group');
    quick.setAttribute('aria-label', 'Quick fixes');
    [['wand', 'Auto', 'wand', function () { auto(c, id); }],
      ['crop', 'Crop', 'crop', function () { c.startCrop(id); }],
      ['rotate', 'Rotate', 'rotate', function () { c.patch(id, { rotation: ((c.L(id).rotation || 0) + 90) % 360 }); }],
      ['flip', 'Flip', 'flip', function () { c.patch(id, { flipX: !c.L(id).flipX }); }]].forEach(function (q) {
      var b = btnEl('sx-quick-btn', c.ic(q[2]) + '<span>' + q[1] + '</span>');
      b.setAttribute('data-le-help', 'adjust.' + q[0]);
      b.onclick = q[3];
      quick.appendChild(b);
    });
    host.appendChild(quick);

    function addSlider(into, def) {
      var mul = def[5] || 1, key = null;
      var write = function (v, k) {
        var cur = c.L(id);
        if (!cur) return;
        var next = Object.assign({}, cur.adjust || {});
        next[def[0]] = Math.round(v * mul * 1000) / 1000;
        c.patch(id, { adjust: next }, k);
      };
      var s = pk().slider(into, {
        label: def[1], min: def[2], max: def[3], step: def[4], value: Math.round(num(a[def[0]]) / mul), center: def[2] < 0, reset: 0, help: 'adjust.' + def[0],
        onInput: function (v) { key = key || c.gesture(); write(v, key); },
        onChange: function () { key = null; }
      });
      s.input.setAttribute('aria-label', def[1]);
      s.el.setAttribute('data-key', def[0]);
      dblReset(s, function () { return 0; }, function (v) { write(v, c.gesture()); });
      sliders.push({ s: s, key: def[0], mul: mul });
    }
    var byKey = {};
    c.ADJ.forEach(function (grp) { grp[2].forEach(function (d) { byKey[d[0]] = d; }); });
    function group(keys) { return keys.map(function (k) { return byKey[k]; }).filter(Boolean); }
    function inUse(defs) { return defs.some(function (d) { return !!num(a[d[0]]); }); }

    var top = pk().section(host, { title: 'Basics' });
    top.classList.add('ph-basics');
    group(ADJ_TOP).forEach(function (d) { addSlider(top, d); });
    ADJ_FOLDS.forEach(function (g) {
      var defs = group(g[2]);
      var f = P._fold(c, g[0], g[1], { active: inUse(defs), help: g[3] });
      /* Three sliders each: a plain row (title, count), not a card that names the same three settings twice over. */
      f.setAttribute('data-le-fold-style', 'row');
      defs.forEach(function (d) { addSlider(f.querySelector('.sx-sec-body'), d); });
      host.appendChild(f);
    });

    var foot = el('div', 'ph-foot');
    var reset = btnEl('btn btn-ghost btn-sm sx-adj-reset', c.ic('reset') + '<span>Reset adjustments</span>');
    reset.onclick = function () {
      /* Patches merge, so an empty object would change nothing: clear each key that is set. */
      var cur = (c.scene.layer(id) || {}).adjust || {}, cleared = {};
      Object.keys(cur).forEach(function (k) { cleared[k] = null; });
      c.patch(id, { adjust: cleared });
      if (ST.sync) ST.sync();
    };
    foot.appendChild(reset);
    host.appendChild(foot);
    host.appendChild(el('p', 'sx-note ph-note', c.say('Edits are live and non-destructive. Double-click a slider or its value to reset it.', 'Edits are live and non-destructive. Double-tap a slider label to reset it.')));

    /* Undo, redo and edits made elsewhere keep the sliders in step. */
    ST.sync = function () {
      var cur = c.L(id);
      if (!cur) return;
      var now = cur.adjust || {};
      sliders.forEach(function (x) { x.s.set(Math.round(num(now[x.key]) / x.mul)); });
    };
    /* The shell skips panel refreshes while a field has focus (a slider just dragged keeps it), so undo and redo are heard here. */
    var off = c.scene.on ? c.scene.on('change', function () { if (!host.isConnected) { if (off) off(); return; } if (ST.sync) ST.sync(); }) : null;
    hold('adjust', off, host);
  }
  /* One live scene listener per view: drawing the view again (or closing the panel and opening it) drops the previous one,
     which otherwise kept the old panel alive until the design next changed. */
  var holds = {};
  function hold(k, off, node) {
    var h = holds[k];
    if (h && !h.node.isConnected) try { h.off(); } catch (e) {}
    holds[k] = off ? { off: off, node: node } : null;
  }

  /* ---------- Filters and Looks load their modules on first use ---------- */
  function loading(host) { var w = el('div', 'le-load-wait', '<span class="skel skel-cards"></span>'); w.setAttribute('aria-busy', 'true'); host.appendChild(w); return w; }
  function needModule(id, host, token, then, fail) {
    if (!M || !M.has(id) || M.loaded(id)) { then(); return; }
    var w = loading(host);
    M.need(id).then(function () { if (token === ST.token) { w.remove(); then(); } }, function () { if (token === ST.token) { w.remove(); fail(); } });
  }
  function failed(c, host, what, retry) {
    host.appendChild(pk().empty(null, { title: what + ' did not load', text: 'Check your connection and try again. Your design is safe.', action: { label: 'Try again', onClick: function () { host.innerHTML = ''; retry(); } } }));
  }

  /* ---------- Status lines on the home cards ---------- */
  function adjustCount(l) { var a = (l && l.adjust) || {}; return Object.keys(a).filter(function (k) { return typeof a[k] === 'number' && a[k]; }).length; }
  /* Edit photo → Filters: "Glass and texture", the Glass and light looks that take a photo (docs/BGFX.md). A tile opens the
     bgfx panel on that look for this photo. Previews of this photo draw when the row scrolls into view, which is when the
     looks download. BGFX_FILTERS matches the looks whose mode is not 'gen' (tests/bgfx.test.js). */
  var BGFX_FILTERS = [['woven', 'Woven'], ['motion', 'Motion streaks'], ['reeded', 'Reeded glass'], ['fluted', 'Fluted glass'], ['stretch', 'Pixel stretch'], ['dotlens', 'Dot lens grid']];
  function bgfxRow(c, host) {
    var img = c.targetImage && c.targetImage();
    if (!img || !LE.modules || !LE.modules.need) return;
    var sec = c.h('<section class="pk-sec bgx-fsec" aria-label="Glass and texture"><div class="pk-sec-h"><h3>Glass and texture</h3></div>' +
      '<p class="pk-sec-d">Turns this photo into glass, fabric or light. Undo puts the photo back.</p><div class="sx-grid sx-grid-3 bgx-frow"></div></section>');
    var row = sec.querySelector('.bgx-frow');
    BGFX_FILTERS.forEach(function (f) {
      var b = c.h('<button type="button" class="sx-filter bgx-ftile"><span class="sx-filter-art"></span><small></small></button>');
      b.setAttribute('data-look', f[0]);
      b.querySelector('small').textContent = f[1];
      b.onclick = function () { c.openPanel('bgfx', { look: f[0] }); };
      row.appendChild(b);
    });
    host.appendChild(sec);
    var started = false;
    function draw() {
      if (started) return;
      started = true;
      LE.modules.need('bgfx').then(function () {
        if (!sec.isConnected || !window.LEStudioBgfx || !window.LEStudioBgfx.photoThumbs) return;
        window.LEStudioBgfx.photoThumbs(c, img, row);
      }, function () {});
    }
    if (window.IntersectionObserver) {
      var io = new IntersectionObserver(function (es) { if (es.some(function (e) { return e.isIntersecting; })) { io.disconnect(); draw(); } }, { rootMargin: '120px' });
      io.observe(row);
    } else draw();
  }
  function filterNames(l) {
    var out = [];
    if (l && l.filter && l.filter.name) out.push(l.filter.name.charAt(0).toUpperCase() + l.filter.name.slice(1));
    try { if (LE.looks && l) LE.looks.applied(l.fx).forEach(function (x) { var m = LE.looks.get(x.id); if (m) out.push(m.name); }); } catch (e) {}
    return out;
  }
  function recipeOf(l) { var r = l && l.adjust && l.adjust.recipe; return r && typeof r === 'object' ? r : null; }
  function effectNames(l) {
    var out = [];
    if (!l) return out;
    if (l.shadow) out.push('Shadow');
    if (l.border && l.border.width) out.push('Border');
    if (l.radius) out.push('Corners');
    if (l.mask && l.mask !== 'none') out.push('Frame');
    if (l.opacity != null && l.opacity < 1) out.push('Transparency');
    return out;
  }
  function list(names, none) { return names.length ? names.slice(0, 3).join(', ') + (names.length > 3 ? ' +' + (names.length - 3) : '') : none; }

  function removeSub(l) { var cut = l && l.cutout; return cut ? (cut.enabled === false ? 'Original shown' : 'Removed') : l && l.removeBg ? 'Plain colour removed' : 'AI or a plain colour'; }
  /* Cropped by the person, not just trimmed to fill its box: a photo placed in a box of another shape already shows only the
     middle part (the cover crop), and that is not a crop anyone made. */
  function isCropped(l) {
    var cr = l && l.crop;
    if (!cr || (cr.w >= 0.999 && cr.h >= 0.999)) return false;
    var C = window.LEStudio, m = C && C.mem && l.src ? C.mem[l.src] : null, cv = m && m.canvas;
    if (!cv || !cv.width || !cv.height || !l.w || !l.h) return true;
    var A = cv.width / cv.height, T = l.w / l.h;
    var fw = A > T ? T / A : 1, fh = A > T ? 1 : A / T;
    return cr.w < fw - 0.01 || cr.h < fh - 0.01;
  }
  function cropSub(l) {
    var cropped = isCropped(l), turned = !!(l && l.rotation);
    return cropped && turned ? 'Cropped and turned' : cropped ? 'Cropped' : turned ? 'Turned ' + Math.round(l.rotation) + '°' : 'Not cropped';
  }
  function removeOn(l) { return !!(l && ((l.cutout && l.cutout.enabled !== false) || l.removeBg)); }
  /* The tools that act on the selection work on this photo: select it first (the home also edits a base photo nobody picked). */
  function mine(c, id) { var s = c.one && c.one(); if (!s || s.id !== id) c.scene.select([id]); }
  /* A free photo that came in at the standard size: fetch the full-size picture before an edit that needs the pixels
     (Remove background, Upscale). Anything else resolves at once. */
  function withFull(c, id) {
    var S = window.LEStudioStock;
    if (!S || typeof S.upgrade !== 'function') return Promise.resolve(false);
    return Promise.resolve(S.upgrade(c, id, { quiet: true })).catch(function () { return false; });
  }
  /* Remove a plain colour: on at once with the colour in the corners (one undo step); the page tunes it. */
  function plainOn(c, id) {
    var l = c.L(id), u = P._u || {};
    if (!l || l.removeBg) return;
    c.patch(id, { removeBg: { color: (u.guessBg && u.guessBg(c, l)) || '#ffffff', tolerance: 28 } }, c.gesture());
  }

  /* Text behind the subject: opens the Text behind subject dialog (le-studio-textfx.js, loaded on use; a skeleton shows
     at once while it loads). From a photo, its text or its cut-out copy; with nothing selected it asks for a photo. */
  function textBehind(c, id) {
    var T = P._textFx;
    if (T && T.openDialog) { T.openDialog(c, id || null); return; }
    var sk = document.createElement('div');
    sk.className = 'le-load-wait sxtb-wait';
    sk.setAttribute('aria-busy', 'true');
    sk.innerHTML = '<span class="skel" style="height:min(52vh,420px)"></span><p class="sx-note" role="status">Opening Text behind subject...</p>';
    c.openModal('Text behind <em>subject</em>', sk, { big: true });
    (M && M.need ? M.need('textfx') : Promise.reject(new Error('no loader'))).then(function () {
      if (!sk.isConnected) return;
      P._textFx.openDialog(c, id || null);
    }, function () {
      if (!sk.isConnected) return;
      sk.removeAttribute('aria-busy');
      sk.innerHTML = '<p class="sx-note">Text behind subject could not open. Check your connection once and try again.</p>';
    });
  }
  if (P._cmds || (P._cmds = {})) P._cmds.photoTextBehind = function (c, arg) { textBehind(c, arg || null); };

  /* "More for this photo": the rest of the photo tools as one grid of 44 px tiles. */
  function moreTools(c, wrap, body, o, img) {
    var id = img.id;
    var sec = pk().section(wrap, { title: 'More for this photo' });
    sec.classList.add('ph-moretools');
    var grid = el('div', 'ph-tgrid');
    grid.setAttribute('role', 'group');
    grid.setAttribute('aria-label', 'More for this photo');
    var xp = function (add) { return function () { mine(c, id); Promise.resolve(c.mode('expert')).then(function () { if (LE.expert && LE.expert.links) LE.expert.links({ add: add }); }); }; };
    /* A tile for one effect opens the Effects page on it (the photo selected first: the page edits the selection). */
    var effects = function (focus, fx) { return function () { mine(c, id); o.focus = focus; if (fx) c.S.panelOpts.fx = fx; openPage(c, body, o, 'effects', false); }; };
    var list = [
      ['upscale', 'Upscale', 'upscale', 'Make it bigger and sharper', 'apps.upscale', function () { mine(c, id); withFull(c, id).then(function () { c.cmd('tool:upscale'); }); }],
      ['behind', 'Text behind', 'text', 'Put a headline behind the subject', 'effects.textbehind', function () { textBehind(c, id); }],
      ['blur', 'Blur background', 'sparkle', 'Keep the subject sharp and soften the rest', 'effects.photo.blurbg', effects('photo', 'blurbg')],
      ['shape', 'Shape', 'frame', 'Show the photo in a shape: circle, heart, star…', 'effects.mask', effects('mask')],
      ['opacity', 'Transparency', 'opacity', 'Make the photo see-through', 'effects.opacity', function (b) { mine(c, id); c.cmd('opacity', b); }],
      ['hide', 'Hide parts', 'shield', 'Blur or cover faces, plates and details', 'redact.entry', function () { mine(c, id); c.cmd('redactStart'); }]
    ];
    /* Colour grading is an Expert tool (desktop and tablet, like Retouch), and Details pairs with it there. On a phone both
       stay in the photo's More menu, so the list stays even. */
    if (!phone(c) && typeof c.mode === 'function') {
      list.splice(2, 0, ['grade', 'Colour grade', 'palette', 'Colour wheels for shadows, midtones and highlights (Expert)', 'photo.grade', xp('color-grading')]);
      list.push(['details', 'Details', 'metadata', 'Size, camera details and credit', 'apps.metadata', function () { mine(c, id); c.cmd('tool:metadata'); }]);
    }
    list.forEach(function (t) {
      var b = btnEl('ph-tool', c.ic(t[2]) + '<span></span>', t[3]);
      b.querySelector('span').textContent = t[1];
      b.setAttribute('aria-label', t[1]);
      b.setAttribute('data-id', t[0]);
      b.setAttribute('data-le-help', t[4]);
      b.setAttribute('data-le-help-at', 'none');
      /* Selecting the photo first can redraw this home (it follows the selection): a popover then anchors on the new tile. */
      b.onclick = function () {
        mine(c, id);
        var cur = b.isConnected ? b : (c.E.panelBody && c.E.panelBody.querySelector('.ph-tool[data-id="' + t[0] + '"]')) || b;
        t[5](cur);
      };
      grid.appendChild(b);
    });
    sec.appendChild(grid);
  }

  /* Where the photo came from: the credit a stock or free photo needs, and "Full size" when only the standard size is in. */
  function sourceLine(c, wrap, img) {
    var proj = c.S.project, a = (proj && proj.assets && proj.assets[img.src]) || (c.mem[img.src] && c.mem[img.src].meta) || {};
    var s = a.source;
    if (!s || !s.provider) return;
    var pv = null;
    try { pv = LE.stock && LE.stock.providers ? LE.stock.providers().filter(function (p) { return p.id === s.provider; })[0] : null; } catch (e) { pv = null; }
    var text = s.provider === 'justedit' ? 'Free photo from the JustEdit collection. No credit needed.'
      : s.attribution ? s.attribution
        : s.photographer ? 'Photo by ' + s.photographer + (pv ? ' on ' + pv.name : '') + '. Keep this credit when you share.'
          : 'From ' + (pv ? pv.name : s.provider) + (s.license ? ' (' + s.license + ')' : '') + '. Keep its credit when you share.';
    var row = el('div', 'ph-src');
    row.setAttribute('data-le-help', 'stock-attribution');
    row.setAttribute('data-le-help-at', 'none');
    row.innerHTML = '<span class="ph-src-ic" aria-hidden="true">' + c.ic('info') + '</span><span class="ph-src-t"></span>';
    row.querySelector('.ph-src-t').textContent = text;
    wrap.appendChild(row);
    var S = window.LEStudioStock;
    if (!S || typeof S.fullInfo !== 'function') return;
    Promise.resolve(S.fullInfo(c, img.id)).then(function (info) {
      if (!info || !row.isConnected) return;
      var b = btnEl('ph-src-full', '<span></span>', 'Use the full-size photo (' + info.fw + ' × ' + info.fh + ' px)');
      b.querySelector('span').textContent = 'Full size';
      b.onclick = function () { b.disabled = true; Promise.resolve(S.upgrade(c, img.id)).then(function (ok) { if (ok) b.remove(); else b.disabled = false; }, function () { b.disabled = false; }); };
      row.appendChild(b);
    }, function () {});
  }

  /* ---------- Home ---------- */
  /* card(host, { id, title, sub, icon, help, onOpen, drill, half, quick: [{ label, icon | art, help, onClick, pressed, cls }] }) */
  function card(c, host, o) {
    var box = el('section', 'ph-card' + (o.half ? ' is-half' : '') + (o.cls ? ' ' + o.cls : ''));
    box.setAttribute('data-tool', o.id);
    box.setAttribute('aria-label', o.title);
    /* Two kinds of head, each with its own look: one that drills into a page (plain, with a chevron) and one that does the
       card's job at once (o.action: Remove background, Crop; filled in the accent tint, so it reads as the button it is). */
    var inner = '<span class="ph-card-ic" aria-hidden="true">' + c.ic(o.icon) + '</span><span class="ph-card-t"><b></b><small></small></span>' + (o.drill ? '<span class="ph-card-go" aria-hidden="true">' + c.ic('right') + '</span>' : '');
    var hc = 'ph-card-h' + (o.action ? ' is-action' : '') + (o.headCls ? ' ' + o.headCls : '');
    var h = o.onOpen ? btnEl(hc, inner) : el('div', hc + ' is-static', inner);
    h.querySelector('b').textContent = o.title;
    h.querySelector('small').textContent = o.sub || '';
    if (o.help) h.setAttribute('data-le-help', o.help);
    h.setAttribute('data-le-help-at', 'none');
    if (o.drill) h.setAttribute('aria-label', o.title + (o.sub ? ': ' + o.sub : '') + '. Open ' + o.title);
    if (o.onOpen) h.onclick = o.onOpen;
    box.appendChild(h);
    var q = null;
    if (o.quick && o.quick.length) {
      q = el('div', 'ph-card-q' + (o.thumbs ? ' is-thumbs' : ''));
      q.setAttribute('role', 'group');
      q.setAttribute('aria-label', o.qLabel || ('Quick ' + o.title.toLowerCase()));
      o.quick.forEach(function (it) {
        var b = btnEl('ph-q' + (it.cls ? ' ' + it.cls : ''), (it.art ? '<span class="ph-q-art" aria-hidden="true"></span>' : c.ic(it.icon)) + '<span class="ph-q-l"></span>', it.title || it.label);
        b.querySelector('.ph-q-l').textContent = it.label;
        if (it.id) b.setAttribute('data-id', it.id);
        if (it.pressed != null) b.setAttribute('aria-pressed', String(!!it.pressed));
        if (it.help) { b.setAttribute('data-le-help', it.help); b.setAttribute('data-le-help-at', 'none'); }
        b.onclick = it.onClick;
        q.appendChild(b);
        if (it.art) it.art(b.querySelector('.ph-q-art'));
      });
      box.appendChild(q);
    }
    host.appendChild(box);
    return { el: box, head: h, quick: q, sub: function (t) { h.querySelector('small').textContent = t; if (o.drill) h.setAttribute('aria-label', o.title + (t ? ': ' + t : '') + '. Open ' + o.title); } };
  }

  function home(c, body, img, o) {
    var id = img.id, L = function () { return c.L(id) || img; };
    var selected = c.one() && c.one().id === id;
    var wrap = el('div', 'ph-home');
    body.appendChild(wrap);
    var go = function (pg, extra) { return function () { if (extra) Object.assign(o, extra); openPage(c, body, o, pg, false); }; };
    var src = sourceOf(c, img, 112), skey = img.src + '|' + JSON.stringify(img.crop || null);
    var cards = {};

    /* Row 1: the two one-tap jobs. */
    var row1 = el('div', 'ph-cards-2');
    wrap.appendChild(row1);
    var cut = img.cutout;
    /* Remove background and Crop: the card head is the one-tap job, drawn as a button (tinted only while in use) so the first tap is
       obvious; the quick row under it holds the related tools. Heads that drill in are plain, with a chevron. */
    var cutGo = function () { mine(c, id); withFull(c, id).then(function () { if (c.L(id)) { mine(c, id); c.cmd('cutout'); } }); };
    cards.remove = card(c, row1, {
      id: 'remove', title: cut ? 'Cut-out options' : 'Remove background', icon: 'ph-cutout', half: true, action: true, headCls: 'ph-remove', help: 'adjust.removebg', sub: removeSub(img),
      onOpen: cutGo, qLabel: 'More ways to remove the background',
      quick: [{ id: 'plain', label: 'Plain colour', icon: 'pipette', title: 'Remove a plain colour background', help: 'edit.wand', pressed: !!img.removeBg,
        onClick: function () { plainOn(c, id); openPage(c, body, o, 'plain', false); } }]
    });
    cards.remove.head.setAttribute('data-act', 'removeBg');
    cards.remove.head.classList.toggle('is-on', removeOn(img));
    cards.crop = card(c, row1, {
      id: 'crop', title: 'Crop', icon: 'crop', half: true, action: true, help: 'edit.crop', sub: cropSub(img), onOpen: function () { c.startCrop(id); }, qLabel: 'Rotate and flip',
      quick: [
        { id: 'rotate', label: 'Rotate', icon: 'rotate', title: 'Rotate 90°', onClick: function () { var l = L(); c.patch(id, { rotation: ((l.rotation || 0) + 90) % 360 }); } },
        { id: 'flip', label: 'Flip', icon: 'flip', title: 'Flip horizontally', pressed: !!img.flipX, onClick: function () { c.patch(id, { flipX: !L().flipX }); } }]
    });

    cards.crop.head.classList.toggle('is-on', isCropped(img));

    /* Row 2: the two AI jobs, each a full-screen editor (le-studio-eraser.js, le-studio-enhance.js). */
    var row2 = el('div', 'ph-cards-2');
    wrap.appendChild(row2);
    var ai = function (cmd) { return function () { mine(c, id); withFull(c, id).then(function () { if (c.L(id)) { mine(c, id); c.cmd(cmd); } }); }; };
    card(c, row2, { id: 'erase', title: 'Remove objects', icon: 'eraser', half: true, action: true, help: 'apps.erase', sub: 'People, text, marks', onOpen: ai('eraseObjects') });
    card(c, row2, { id: 'enhance', title: 'Enhance photo', icon: 'wand', half: true, action: true, help: 'apps.enhance', sub: 'Clearer and sharper', onOpen: ai('enhancePhoto') });

    /* Adjust, with four one-tap fixes. */
    var n = adjustCount(img);
    cards.adjust = card(c, wrap, {
      id: 'adjust', title: 'Adjust', icon: 'adjust', drill: true, help: 'edit.adjust', sub: n ? n + (n === 1 ? ' change' : ' changes') : 'Light, colour and detail',
      onOpen: go('adjust'), qLabel: 'Quick fixes',
      quick: [
        { label: 'Auto', icon: 'wand', title: 'Auto-enhance', help: 'adjust.wand', onClick: function () { auto(c, id); } },
        { label: 'Brighter', icon: 'ph-sun', title: 'A little brighter', help: 'adjust.brightness', onClick: function () { nudge(c, id, { brightness: 10 }); } },
        { label: 'Warmer', icon: 'ph-warm', title: 'A little warmer', help: 'adjust.warmth', onClick: function () { nudge(c, id, { warmth: 10 }); } },
        { label: 'Vivid', icon: 'ph-vivid', title: 'More vivid colour', help: 'adjust.vibrance', onClick: function () { nudge(c, id, { vibrance: 15 }); } }]
    });

    /* Filters: four pictures of this photo. A tap applies it and opens Filters with its intensity in view. */
    var fl = img.filter && img.filter.name;
    cards.filters = card(c, wrap, {
      id: 'filters', title: 'Filters', icon: 'filters', drill: true, thumbs: true, help: 'edit.filters', sub: list(filterNames(img), 'One-tap colour presets'),
      onOpen: go('filters'), qLabel: 'Quick filters',
      quick: QUICK_FILTERS.map(function (f) {
        return { id: f[0], label: f[1], title: 'Apply ' + f[1], pressed: fl === f[0],
          art: function (art) { paintThumb(art, skey + '|f|' + f[0], src, [{ operation: 'filter', parameters: { name: f[0], intensity: 100 } }]); },
          onClick: function () {
            var l = L(), it = l.filter && l.filter.intensity != null ? l.filter.intensity : 100;
            c.patch(id, { filter: { name: f[0], intensity: it } }, c.gesture());
            go('filters', { tuneFocus: 'filter' })();
          } };
      })
    });

    /* Looks (recipes): four built-in looks on this photo. */
    var R = LE.recipes, rec = recipeOf(img);
    var picks = R && R.builtins ? QUICK_LOOKS.map(function (k) { return R.builtins.filter(function (w) { return w.metadata.id === k; })[0]; }).filter(Boolean) : [];
    cards.looks = card(c, wrap, {
      id: 'looks', title: 'Looks', icon: 'recipes', drill: true, thumbs: true, help: 'recipes.library', sub: rec ? 'Applied: ' + (rec.name || rec.id) : 'Several edits in one tap',
      onOpen: go('looks'), qLabel: 'Quick looks',
      quick: picks.map(function (wf) {
        var mid = wf.metadata.id, name = SHORT[mid] || wf.metadata.name;
        return { id: mid, label: name, title: 'Apply ' + wf.metadata.name, pressed: !!(rec && rec.id === mid),
          art: function (art) {
            var steps = null;
            try { steps = R.prepare(wf, { intensity: wf.parameters && wf.parameters[0] ? wf.parameters[0].default : 75, allowSkip: true }).steps; } catch (e) { steps = null; }
            if (steps) paintThumb(art, skey + '|r|' + mid, src, steps);
          },
          onClick: function () {
            var t = ++ST.token;
            var apply = function () {
              if (t !== ST.token && !document.contains(wrap)) return;
              var api = window.LEStudioRecipes, l = c.L(id);
              if (api && l && !(recipeOf(l) && recipeOf(l).id === mid)) api.apply(c, id, mid);
              openPage(c, body, o, 'looks', false);
            };
            if (M && M.has('recipes') && !M.loaded('recipes')) M.need('recipes').then(apply, function () { c.toast('Looks did not download. Check your connection and try again.'); });
            else apply();
          } };
      })
    });

    /* Effects and Retouch. */
    var row2 = el('div', 'ph-cards-2');
    wrap.appendChild(row2);
    if (selected && P.effects) {
      cards.effects = card(c, row2, {
        id: 'effects', title: 'Effects', icon: 'sparkle', drill: true, half: true, help: 'effects.shadow', sub: list(effectNames(img), 'Shadow, frame'),
        onOpen: go('effects'), qLabel: 'Quick effects',
        quick: [
          { id: 'shadow', label: 'Shadow', icon: 'ph-shadow', title: 'Soft shadow on or off', pressed: !!img.shadow, onClick: function () {
            var l = L(), sh = c.SHADOWS && c.SHADOWS.filter(function (s) { return s[2]; })[0];
            if (!sh) return;
            var k = Math.max(1, Math.min(c.doc().width, c.doc().height) / 1080);
            c.patch(id, { shadow: l.shadow ? null : Object.assign({}, sh[2], { blur: sh[2].blur * k, x: sh[2].x * k, y: sh[2].y * k }) }, c.gesture());
          } },
          { id: 'round', label: 'Round', icon: 'ph-round', title: 'Rounded corners on or off', pressed: !!img.radius, onClick: function () {
            var l = L();
            c.patch(id, { radius: l.radius ? 0 : Math.round(Math.min(l.w, l.h) * 0.08) }, c.gesture());
          } }]
      });
    }
    if (selected && (P._cmds || {}).art) card(c, row2, { id: 'art', title: 'Turn into art', icon: 'sparkle', half: true, drill: true, help: 'apps.art', sub: img.art ? 'Applied. Edit again' : 'Sketch, painting, cartoon', onOpen: function () { mine(c, id); c.cmd('art'); } });
    if (!phone(c) && typeof c.mode === 'function') {
      var xp = function (tool) { return function () { Promise.resolve(c.mode('expert')).then(function () { if (LE.expert && LE.expert.links) LE.expert.links({ tool: tool }); }); }; };
      cards.retouch = card(c, row2, {
        id: 'retouch', title: 'Retouch', icon: 'ph-heal', half: true, help: 'photo.retouch', sub: 'Heal, in Expert',
        onOpen: xp('heal'), qLabel: 'Retouch tools',
        quick: [{ label: 'Red-eye', icon: 'ph-redeye', title: 'Fix red eyes (Expert)', onClick: xp('redeye') }, { label: 'Patch', icon: 'ph-patch', title: 'Patch out a spot (Expert)', onClick: xp('patch') }]
      });
    }
    if (!row2.children.length) row2.remove();
    else if (row2.children.length === 1) row2.classList.add('is-one');

    /* Everything else this photo can do, one tap each: no hunting through the toolbar's More, the right-click menu or Apps. */
    if (img.src) moreTools(c, wrap, body, o, img);

    /* Where the photo came from (a free or stock photo keeps its credit and licence), and its full size when there is one. */
    sourceLine(c, wrap, img);

    /* The photo itself: three quiet rows. */
    var acts = el('div', 'ph-acts-row');
    acts.setAttribute('role', 'group');
    acts.setAttribute('aria-label', 'Photo');
    var empty = !img.src;
    [['replace', empty ? 'Add photo' : 'Replace', empty ? 'Add a photo' : 'Replace photo', function () { mine(c, id); if (c.openReplace) c.openReplace(); else c.pickFiles('replace'); }],
      ['background', 'As background', 'Use this photo as the page background', function () { mine(c, id); c.setAsBackground(); }],
      ['reset', 'Reset', 'Reset photo edits', function () { c.resetLayer(c.L(id)); }]].forEach(function (x) {
      var b = btnEl('ph-act', c.ic(x[0]) + '<span></span>', x[2]);
      b.querySelector('span').textContent = x[1];
      b.setAttribute('data-le-help', 'edit.' + x[0]);
      b.setAttribute('data-le-help-at', 'none');
      b.onclick = x[3];
      acts.appendChild(b);
    });
    if (!selected) acts.querySelector('[data-le-help="edit.background"]').remove();
    wrap.appendChild(acts);

    /* Undo, quick taps and edits made on a page keep the status lines and pressed states true. */
    ST.homeSync = function () {
      if (!wrap.isConnected) return;
      var l = c.L(id);
      if (!l) return;
      var k = adjustCount(l);
      cards.adjust.sub(k ? k + (k === 1 ? ' change' : ' changes') : 'Light, colour and detail');
      cards.filters.sub(list(filterNames(l), 'One-tap colour presets'));
      var r = recipeOf(l);
      cards.looks.sub(r ? 'Applied: ' + (r.name || r.id) : 'Several edits in one tap');
      if (cards.effects) {
        cards.effects.sub(list(effectNames(l), 'Shadow, frame'));
        var qs = cards.effects.quick;
        qs.querySelector('[data-id=shadow]').setAttribute('aria-pressed', String(!!l.shadow));
        qs.querySelector('[data-id=round]').setAttribute('aria-pressed', String(!!l.radius));
      }
      cards.remove.sub(removeSub(l));
      cards.crop.sub(cropSub(l));
      cards.remove.head.classList.toggle('is-on', removeOn(l));
      cards.crop.head.classList.toggle('is-on', isCropped(l));
      var cutT = cards.remove.head.querySelector('b'), cutL = l.cutout ? 'Cut-out options' : 'Remove background';
      if (cutT.textContent !== cutL) cutT.textContent = cutL;
      cards.remove.quick.querySelector('[data-id=plain]').setAttribute('aria-pressed', String(!!l.removeBg));
      cards.crop.quick.querySelector('[data-id=flip]').setAttribute('aria-pressed', String(!!l.flipX));
      [].forEach.call(cards.filters.quick ? cards.filters.quick.children : [], function (b) { b.setAttribute('aria-pressed', String(!!(l.filter && l.filter.name === b.getAttribute('data-id')))); });
      [].forEach.call(cards.looks.quick ? cards.looks.quick.children : [], function (b) { b.setAttribute('aria-pressed', String(!!(r && r.id === b.getAttribute('data-id')))); });
    };
    var off = c.scene.on ? c.scene.on('change', function () { if (!wrap.isConnected) { if (off) off(); return; } ST.homeSync(); }) : null;
    hold('home', off, wrap);
    return wrap;
  }

  /* ---------- Pages ---------- */
  function openPage(c, body, o, id, quiet) {
    if (!pk() || !pk().drill) return;
    o.page = id;
    if (SEG.some(function (s) { return s[0] === id; })) o.tab = id; else delete o.tab;
    var before = document.activeElement;
    var api = pk().drill(body, {
      id: 'photo-' + id, title: PAGES[id],
      render: function (pg, a) { drawPage(c, body, pg, a, o, id); },
      onBack: function () { delete o.page; delete o.tab; ST.sync = null; var r = recipes(); if (r && r.close) r.close(c); if (ST.homeSync) ST.homeSync(); }
    });
    if (!api) return;
    if (quiet) {
      /* A redraw, not a step: no slide, and focus stays where the person had it (the canvas, a field outside the panel). */
      api.page.classList.remove('is-in');
      if (before && before.isConnected && before !== document.body && !(c.E.panel && c.E.panel.contains(before))) try { before.focus({ preventScroll: true }); } catch (e) {}
    } else if (phone(c) && c.sheet && c.sheet() === 'peek') c.sheet('half');
  }
  function drawPage(c, body, pg, api, o, id) {
    var st = api.sticky();
    var seg = SEG.some(function (s) { return s[0] === id; });
    if (seg) {
      var row = el('div', 'ph-segrow');
      pk().seg(row, SEG.map(function (t) { return { id: t[0], label: t[1] }; }), { value: id, label: 'Edit photo', onChange: function (t) { show(t); } });
      row.appendChild(holdBtn(c));
      st.appendChild(row);
    }
    var tools = el('div', 'ph-tools');
    tools.hidden = true;
    st.appendChild(tools);
    /* The tune bar: in the sticky region on desktop, pinned to the bottom of the sheet on phones (thumb reach). */
    var tuneMount = el('div', 'ph-tunebox');
    tuneMount.hidden = true;
    var host = el('div', 'ph-host');
    pg.appendChild(host);
    if (phone(c)) { var dock = el('div', 'ph-dock'); dock.appendChild(tuneMount); pg.appendChild(dock); }
    else st.appendChild(tuneMount);
    if (!seg && !st.children.length) st.remove();

    function show(t) {
      var tk = ++ST.token;
      ST.sync = null;
      if (t !== 'looks' && recipes() && recipes().close) recipes().close(c);
      o.page = t;
      if (seg) { o.tab = t; c.S.panelOpts.tab = t; setTitle(c, PAGES[t]); try { c.lsSet('le-studio-photo-tab', t); } catch (e) {} }
      host.innerHTML = ''; tools.innerHTML = ''; tuneMount.innerHTML = '';
      tools.hidden = true; tuneMount.hidden = true;
      host.className = 'ph-host ph-' + t;
      var cur = c.targetImage();
      if (!cur) return;
      if (t === 'adjust') { renderAdjust(c, host, cur); return; }
      if (t === 'effects') {
        if (P.effects && P.effects.render) P.effects.render(c, host, o);
        /* Opened from a tile for one effect (Shape, Blur background): that part opens and comes into view. */
        if (o.focus) {
          var f0 = o.focus === 'photo' ? host.querySelector('[data-le-help^="effects.photo"]') : host.querySelector('details[data-le-fold="effects.' + o.focus + '"]');
          delete o.focus;
          if (f0) { if (f0.tagName === 'DETAILS') f0.open = true; setTimeout(function () { try { f0.scrollIntoView({ block: 'start', behavior: c.reduced && c.reduced() ? 'auto' : 'smooth' }); } catch (e) {} }, 80); }
        }
        return;
      }
      if (t === 'plain') {
        /* Remove a plain colour, on this photo (the Background panel used to host it, which left Edit photo). */
        if (P._u && P._u.removeBg) P._u.removeBg(c, host, {});
        var h3 = host.querySelector('.sx-sec-head h3, .sx-sec > h3');
        if (h3 && /Remove flat background/.test(h3.textContent)) h3.textContent = 'Plain colour';
        return;
      }
      if (t === 'filters') {
        var tune = tuneBar(c, tuneMount);
        needModule('looks', host, tk, function () {
          var f = P._filtersTab || (P._classic && P._classic.filters && P._classic.filters.render);
          if (f) f(c, host, Object.assign({}, o, { tune: P._filtersTab ? tune : null, tuneFocus: o.tuneFocus }));
          bgfxRow(c, host);
          delete o.tuneFocus;
          if (pk().refresh) pk().refresh(body);
        }, function () { failed(c, host, 'Filters', function () { show(t); }); });
        return;
      }
      needModule('recipes', host, tk, function () {
        if (recipes()) recipes().render(c, host, Object.assign({}, o, { stickyHost: tools, appliedHost: tuneMount }));
        tools.hidden = !tools.children.length;
        tuneMount.hidden = !tuneMount.children.length;
        if (pk().refresh) pk().refresh(body);
      }, function () { failed(c, host, 'Looks', function () { show(t); }); });
    }
    show(id);
  }

  var spec = P.photo = {
    _real: true,
    title: function (c, o) { var r = recipes(); return o && o.view === 'edit' && tabOf(o) === 'looks' && r && typeof r.title === 'function' ? r.title(c, o) : 'Edit photo'; },
    eyebrow: 'Adjust, filters, looks',
    select: true,
    /* Phone sheet: half shows the home's first cards, or a page's list with its tune bar; a canvas pick still opens at peek. */
    sheet: function () { return 'half'; },
    render: function (c, body, o) {
      o = o || {};
      icons(c);
      ++ST.token;
      ST.sync = null; ST.homeSync = null;
      /* The recipe editor is a page of its own (New recipe), without the home. */
      if (o.view === 'edit' && pageOf(o) === 'looks' && recipes()) { recipes().render(c, body, o); return; }
      var img = c.targetImage();
      if (!img) {
        var photos = c.S.project;
        body.appendChild(pk().empty(null, { title: 'Select a photo', text: 'Tap a photo on the canvas to edit it.', action: { label: photos ? 'Add a photo' : 'Open photo', onClick: function () { c.pickFiles('add'); } } }));
        return;
      }
      headThumb(c, img);
      if (o.crop && c.scene.tool() !== 'crop') { o.crop = false; c.startCrop(img.id); }
      if (pk().refresh) pk().refresh(body);   /* a redraw emptied the body: drop the old page stack first */
      home(c, body, img, o);
      var pg = pageOf(o);
      if (pg === 'effects' && !(c.one() && c.one().id === img.id)) { delete o.page; pg = null; }
      if (pg) openPage(c, body, o, pg, true);
    },
    doc: function (c) {
      var o = c.S.panelOpts || {}, pg = pageOf(o);
      if (pg === 'looks') { var r = recipes(); if (r && r.doc) r.doc(c); }
      else if (pg === 'adjust' && ST.sync) ST.sync();
      if (ST.homeSync) ST.homeSync();
    },
    close: function (c) { var r = recipes(); if (r && r.close) r.close(c); }
  };

  /* The earlier panel ids open this panel on the matching page. The shell's panel id becomes "photo", so the rail, the sheet
     and a later redraw all agree on one panel. */
  [['adjust', 'adjust'], ['filters', 'filters'], ['recipes', 'looks']].forEach(function (a) {
    P[a[0]] = Object.assign({}, spec, {
      /* le-studio.js openPanel: the state names "photo" before anything is drawn (the render below is what did that
         before, and still does for a redraw that reaches this spec) */
      alias: function (o) { return ['photo', Object.assign({}, o, { tab: (o && o.tab) || a[1] })]; },
      render: function (c, body, o) {
        c.S.panel = 'photo';
        c.S.panelSpec = spec;
        c.S.panelOpts = Object.assign({}, o, { tab: (o && o.tab) || a[1] });
        try { var r = document.getElementById('sx'); if (r) r.setAttribute('data-panel', 'photo'); } catch (e) { /* attribute only */ }
        return spec.render(c, body, c.S.panelOpts);
      }
    });
  });

  /* Selecting a photo on the canvas opens Edit (le-studio.js autoPanel): for a photo it is this home. 3D objects keep theirs. */
  function photoEdit(c) { var l = c.one && c.one(); return !!(l && l.type === 'image' && !l.model3d); }
  if (P.edit && !P.edit._photoHome) {
    var edit0 = P.edit.render, editDoc0 = P.edit.doc;
    P.edit._photoHome = true;
    P.edit.render = function (c, body, o) { if (photoEdit(c)) return spec.render(c, body, o || c.S.panelOpts || {}); return edit0.apply(this, arguments); };
    P.edit.doc = function (c, body) {
      if (photoEdit(c)) return spec.doc(c, body);
      if (typeof editDoc0 === 'function') return editDoc0.apply(this, arguments);
      if (editDoc0) c.renderPanel(true);
    };
  }
})();
