/* JustEdit studio: the premium looks in the Filters panel (Portrait, Scene, Product), with live thumbnails of the selected
   photo, and the photo's "Applied" stack. Loaded through the loader map (le-studio-lazy.js, module "looks") before the Filters
   panel renders; it wraps LEStudioPanels.filters.render and keeps the classic filters under a "Classic" heading.

   Several looks and one classic filter stack on a photo. The classic filter is drawn first (it is part of the photo's own
   pipeline); the looks follow in the order of the stack. Each item has a preview of the photo with only that item, its name,
   its strength, a show/hide switch, up/down (or drag) and remove. Selecting a row and tapping another look switches it in
   place. Every change is one scene update, so one undo step.

   Data: the catalogue is LE.looks (le-looks.js). A look is a run of ordinary entries in layer.fx with ids "look.<id>.<n>"
   (strength = their amount, show/hide = their `on`); the classic filter is layer.filter as before. Hiding the classic filter
   takes it off the photo and keeps it in this panel for the session (the document has no switch for it). */
(function () {
  'use strict';
  var LE = window.LE, P = window.LEStudioPanels;
  /* The classic Filters panel (kept as P._classic.filters when Edit photo took over its id, le-studio-lazy.js). */
  var BASE = (P && P._classic && P._classic.filters) || (P && P.filters);
  if (!LE || !P || !BASE || BASE._looks) return;
  var LK = function () { return LE.looks; };
  var lastOff = null;   /* the live scene listener of the last panel drawn */
  var THUMB = { high: 220, mid: 180, low: 140 };
  var cache = new Map(), CACHE_MAX = 200;
  var queue = [], busy = false;
  var hiddenFilter = {};   /* layer id → { name, intensity } of a classic filter switched off in this session */
  var FILTER_NAMES = { vivid: 'Vivid', warm: 'Warm', cool: 'Cool', cinematic: 'Cinematic', mono: 'Mono', film: 'Film', fade: 'Fade', golden: 'Golden', noir: 'Noir', portrait: 'Portrait', vintage: 'Vintage' };

  function perf() { try { return (LE.perf && LE.perf.level && LE.perf.level()) || 'high'; } catch (e) { return 'high'; } }
  function remember(k, v) { cache.delete(k); cache.set(k, v); while (cache.size > CACHE_MAX) cache.delete(cache.keys().next().value); return v; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (ch) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]; }); }
  function filterName(n) { return FILTER_NAMES[n] || (n ? n.charAt(0).toUpperCase() + n.slice(1) : 'Original'); }
  var EYE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2.5 12s3.5-6.5 9.5-6.5S21.5 12 21.5 12s-3.5 6.5-9.5 6.5S2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/></svg>';
  var EYE_OFF = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 3l18 18"/><path d="M10.6 5.6A9.6 9.6 0 0 1 12 5.5c6 0 9.5 6.5 9.5 6.5a17 17 0 0 1-3.2 3.9M6.1 7.4A16.6 16.6 0 0 0 2.5 12s3.5 6.5 9.5 6.5c1.6 0 3-.4 4.3-1"/></svg>';
  var UP = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 14.5l5-5 5 5"/></svg>';
  var DOWN = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 9.5l5 5 5-5"/></svg>';
  var X = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/></svg>';
  var GRIP = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01"/></svg>';

  /* The selected photo, cropped, at thumbnail size (the same picture the classic thumbnails use). */
  function sourceOf(c, img, side) {
    var m = c.mem && c.mem[img.src];
    if (!m || !m.canvas) return null;
    var cr = img.crop || { x: 0, y: 0, w: 1, h: 1 };
    var sw = m.canvas.width * cr.w, sh = m.canvas.height * cr.h;
    var s = Math.min(1, side / Math.max(sw, sh));
    var cv = document.createElement('canvas');
    cv.width = Math.max(1, Math.round(sw * s));
    cv.height = Math.max(1, Math.round(sh * s));
    var x = cv.getContext('2d');
    x.imageSmoothingQuality = 'high';
    x.drawImage(m.canvas, m.canvas.width * cr.x, m.canvas.height * cr.y, sw, sh, 0, 0, cv.width, cv.height);
    return cv;
  }

  /* One render at a time, in idle time, so scrolling and the canvas stay smooth. */
  function pump() {
    if (busy || !queue.length) return;
    busy = true;
    var job = queue.shift();
    var later = window.requestIdleCallback ? function (fn) { requestIdleCallback(fn, { timeout: 400 }); } : function (fn) { setTimeout(fn, 16); };
    later(function () { Promise.resolve().then(job).catch(function () {}).then(function () { busy = false; pump(); }); });
  }
  /* A preview of `src` with one item only: { look, strength } or { filter, intensity }. Calls show(url). */
  function preview(c, ctx, item, key, show, front) {
    if (cache.has(key)) { show(cache.get(key)); return; }
    var job = function () {
      if (!ctx.alive()) return null;
      if (item.filter) {
        return LE.applySteps(ctx.src, [{ operation: 'filter', parameters: { name: item.filter, intensity: item.intensity == null ? 100 : item.intensity } }]).then(function (r) { show(remember(key, r.canvas.toDataURL('image/jpeg', 0.82))); });
      }
      return LE.fxBoot.load(c.scene).then(function (FX) {
        if (!ctx.alive()) return null;
        var ents = LK().entries(item.look, { strength: item.strength, box: ctx.box });
        return Promise.resolve(FX.needs ? FX.needs(ents) : null).then(function () {
          var out = FX.apply(ctx.src, { fx: ents, box: ctx.box, preview: true });
          show(remember(key, out.toDataURL('image/jpeg', 0.82)));
          if (FX.status && !FX.status().available) ctx.slow();
        });
      });
    };
    if (front) queue.unshift(job); else queue.push(job);
    pump();
  }

  /* ---------- Writing to the photo: one scene update per change ---------- */
  function write(c, layerId, patch, key) { c.patch(layerId, patch, key || c.gesture()); }
  function addLook(c, layerId, lookId) {
    var l = c.L(layerId), m = LK().get(lookId);
    if (!l || !m) return;
    write(c, layerId, { fx: LK().add(l.fx, lookId, { strength: m.strength, box: { w: l.w, h: l.h } }) });
  }
  function removeAll(c, layerId) {
    var l = c.L(layerId);
    if (!l) return;
    delete hiddenFilter[layerId];
    write(c, layerId, { fx: LK().strip(l.fx), filter: null });
  }

  /* ---------- The panel ---------- */
  var render0 = BASE.render;
  BASE._looks = true;
  /* Edit photo's Filters tab calls this (le-studio-photo.js); the classic panel is drawn first, the looks go above it. */
  /* o.tune (Edit photo's tune bar, le-studio-photo.js): the picked item's name and intensity stay in view there, so the
     classic panel's own Intensity row is dropped. o.tuneFocus: the item picked on the home ('filter' or 'look:<id>'). */
  P._filtersTab = function (c, body, o) {
    o = o || {};
    var tune = o.tune || null;
    var before = body.childNodes.length;
    render0.apply(BASE, arguments);
    var img = c.targetImage && c.targetImage();
    if (!img || !LK() || body.childNodes.length === before) return;
    var id = img.id;
    var first = body.childNodes[before];
    var dead = false;
    var L = function () { return c.L(id); };
    var ctx = {
      src: sourceOf(c, img, THUMB[perf()] || 180), box: { w: img.w, h: img.h },
      key: img.src + '|' + JSON.stringify(img.crop || null) + '|' + Math.round(img.w) + 'x' + Math.round(img.h) + '|v' + LK().version + '|' + perf(),
      alive: function () { return !dead && wrap.isConnected; },
      slow: function () {
        if (ctx.slowNote) return;
        ctx.slowNote = c.h('<p class="sx-note lk-slow">This device draws a simpler version of these looks: tone and colour only, without the graphics chip.</p>');
        wrap.insertBefore(ctx.slowNote, stackBox.nextSibling);
      }
    };
    var sel = null;   /* the selected stack row: 'look:<id>' or 'filter' */

    /* Classic filters: their own heading; they stack with the looks (one classic filter at a time). */
    var head = c.h('<div class="sx-sec-head lk-classic-head"><h3>Classic</h3><span class="lk-sub">One at a time, drawn first.</span></div>');
    body.insertBefore(head, first);
    var cgrid = body.querySelector('.sx-filters');
    if (tune && first && first !== cgrid && first.querySelector && first.querySelector('input[type=range]')) first.remove();
    var lastPick = o.tuneFocus || null;   /* the item the tune bar shows when no row is selected */
    function pickClassic(name) {
      var l = L(), key = c.gesture();
      if (!l) return;
      if (!name) { removeAll(c, id); sel = null; refresh(); return; }
      var it = l.filter ? (l.filter.intensity == null ? 100 : l.filter.intensity) : (hiddenFilter[id] ? hiddenFilter[id].intensity : 100);
      var patch = { filter: { name: name, intensity: it } };
      /* A selected look row is switched for this classic filter. */
      if (sel && sel.indexOf('look:') === 0) { patch.fx = LK().remove(l.fx, sel.slice(5)); sel = 'filter'; }
      delete hiddenFilter[id];
      lastPick = 'filter';
      write(c, id, patch, key);
      refresh();
    }
    if (cgrid) [].slice.call(cgrid.querySelectorAll('.sx-filter')).forEach(function (b) {
      b.onclick = function () { pickClassic(b.getAttribute('data-lazy') || ''); };
    });

    var wrap = c.h('<div class="lk-wrap"></div>');
    if (tune) wrap.classList.add('is-tuned');   /* strength lives in the tune bar; a row is selected to tune it */
    body.insertBefore(wrap, head);
    var stackBox = c.h('<section class="lk-stack" data-le-help="looks.stack" aria-label="Applied looks"></section>');
    wrap.appendChild(stackBox);
    stackBox.addEventListener('focusout', function () { setTimeout(refresh, 0); });
    stackBox.addEventListener('pointerup', function () { setTimeout(function () { if (document.activeElement && document.activeElement.blur && stackBox.contains(document.activeElement) && document.activeElement.type === 'range') document.activeElement.blur(); }, 0); });

    /* ---------- Look cards ---------- */
    var cards = [];
    LK().groups().forEach(function (g) {
      var list = LK().list(g.id), top = list.filter(function (l) { return l.popular; }), rest = list.filter(function (l) { return !l.popular; });
      var sec = c.h('<section class="lk-group" data-le-help="looks.' + g.id + '" aria-label="' + esc(g.name) + ' looks"><div class="sx-sec-head"><h3>' + esc(g.name) + '</h3><span class="lk-sub">' + esc(g.summary) + '</span></div></section>');
      var grid = function (items) {
        var gr = c.h('<div class="sx-grid sx-grid-3 lk-grid"></div>');
        items.forEach(function (m) {
          var b = c.h('<button type="button" class="lk-card" data-look="' + m.id + '" data-le-help="look.' + m.id + '" aria-pressed="false" title="' + esc(m.summary) + '"><span class="lk-art" aria-hidden="true"></span><small>' + esc(m.name) + '</small></button>');
          b.onclick = function () { pickLook(m.id); };
          cards.push(b);
          gr.appendChild(b);
        });
        return gr;
      };
      sec.appendChild(grid(top));
      if (rest.length) {
        var fold = c.h('<details class="le-fold" data-le-fold="looks-' + g.id + '"><summary>More ' + esc(g.name.toLowerCase()) + ' looks <span class="lk-count">' + rest.length + '</span></summary></details>');
        fold.appendChild(grid(rest));
        sec.appendChild(fold);
      }
      wrap.appendChild(sec);
    });
    /* A card adds its look on top of the stack; with a row selected it switches that row; a look already there is selected. */
    function pickLook(lookId) {
      var l = L(), m = LK().get(lookId);
      if (!l || !m) return;
      var box = { w: l.w, h: l.h }, key = c.gesture();
      var on = LK().applied(l.fx).map(function (a) { return a.id; });
      if (sel && sel !== 'look:' + lookId) {
        if (sel === 'filter') {
          if (l.filter) hiddenFilter[id] = null;
          delete hiddenFilter[id];
          write(c, id, { filter: null, fx: LK().add(LK().remove(l.fx, lookId), lookId, { strength: m.strength, box: box, index: 0 }) }, key);
        } else write(c, id, { fx: LK().replace(l.fx, sel.slice(5), lookId, { strength: m.strength, box: box }) }, key);
        sel = 'look:' + lookId;
      } else if (on.indexOf(lookId) >= 0) {
        sel = sel === 'look:' + lookId ? null : 'look:' + lookId;
      } else {
        write(c, id, { fx: LK().add(l.fx, lookId, { strength: m.strength, box: box }) }, key);
      }
      lastPick = 'look:' + lookId;
      refresh();
    }

    /* ---------- The Applied stack ---------- */
    function items() {
      var l = L() || {}, out = [];
      if (l.filter && l.filter.name) { delete hiddenFilter[id]; out.push({ key: 'filter', filter: l.filter.name, intensity: l.filter.intensity == null ? 100 : l.filter.intensity, on: true, name: filterName(l.filter.name), kind: 'Classic filter' }); }
      else if (hiddenFilter[id]) out.push({ key: 'filter', filter: hiddenFilter[id].name, intensity: hiddenFilter[id].intensity, on: false, name: filterName(hiddenFilter[id].name), kind: 'Classic filter' });
      LK().applied(l.fx).forEach(function (a) { var m = LK().get(a.id); out.push({ key: 'look:' + a.id, look: a.id, strength: a.strength, on: a.on, name: m.name, kind: m.group === 'portrait' ? 'Portrait look' : m.group === 'scene' ? 'Scene look' : 'Product look', def: m.strength }); });
      return out;
    }
    var shown = null, dragKey = null;
    /* Strength (a look's amount, a classic filter's intensity); a drag is one undo step (its key). */
    function strengthOf(it, v, key) {
      var l = L();
      if (!l) return;
      if (it.look) c.patch(id, { fx: LK().setStrength(l.fx, it.look, v) }, key);
      else if (l.filter) c.patch(id, { filter: { name: l.filter.name, intensity: v } }, key);
      else if (hiddenFilter[id]) hiddenFilter[id].intensity = v;
    }
    /* The tune bar shows the selected row, else the last pick, else the look drawn last. */
    function showTune(list, keys) {
      var k = sel && keys.indexOf(sel) >= 0 ? sel : lastPick && keys.indexOf(lastPick) >= 0 ? lastPick : keys[keys.length - 1];
      var it = list.filter(function (x) { return x.key === k; })[0];
      if (!it) { tune.hide(); return; }
      tune.show({ key: id + '|' + it.key, name: it.name, kind: it.kind + (it.on ? '' : ' · hidden'), value: it.look ? it.strength : it.intensity, def: it.look ? it.def : 100,
        help: it.look ? 'look.' + it.look : 'photo.tune', onInput: function (v, key) { strengthOf(it, v, key); } });
    }
    if (tune) tune.onSettle(function () { refresh(); });
    function refresh() {
      if (dead) return;
      var list = items(), keys = list.map(function (x) { return x.key; });
      if (sel && keys.indexOf(sel) < 0) sel = null;
      var looks = list.filter(function (x) { return x.look; }).map(function (x) { return x.look; });
      cards.forEach(function (b) { b.setAttribute('aria-pressed', String(looks.indexOf(b.getAttribute('data-look')) >= 0)); });
      if (cgrid) {
        var fl = (L() || {}).filter;
        cgrid.querySelectorAll('.sx-filter').forEach(function (x) { var n = x.getAttribute('data-lazy') || ''; x.setAttribute('aria-pressed', String(n ? !!fl && fl.name === n : !list.length)); });
      }
      if (tune) showTune(list, keys);
      var sig = JSON.stringify(list.map(function (x) { return [x.key, x.on, x.look ? x.strength : x.intensity]; })) + '|' + sel;
      if (sig === shown) return;
      /* A strength being dragged or typed: rebuild once it lets go, so the control keeps the pointer and the focus. */
      var ae = document.activeElement;
      if (ae && (stackBox.contains(ae) || (tune && tune.el.contains(ae))) && (ae.type === 'range' || ae.classList.contains('sx-val-in') || ae.classList.contains('pk-slider-v'))) return;
      shown = sig;
      stackBox.innerHTML = '';
      stackBox.hidden = !list.length;
      if (!list.length) return;
      var head = c.h('<div class="sx-sec-head lk-stack-head"><h3>Applied <span class="lk-count">' + list.length + '</span></h3></div>');
      var all = c.h('<button type="button" class="btn btn-ghost btn-sm lk-clear">Remove all</button>');
      all.onclick = function () { removeAll(c, id); sel = null; refresh(); };
      head.appendChild(all);
      stackBox.appendChild(head);
      var ol = c.h('<ol class="lk-rows"></ol>');
      var lookCount = looks.length;
      list.forEach(function (it) {
        var li = c.h('<li class="lk-row' + (it.on ? '' : ' is-off') + (sel === it.key ? ' is-selected' : '') + '" data-item="' + esc(it.key) + '">' +
          '<div class="lk-row-main">' +
          (it.look ? '<span class="lk-grip" aria-hidden="true">' + GRIP + '</span>' : '<span class="lk-grip lk-pin" aria-hidden="true"></span>') +
          '<button type="button" class="lk-row-pick" aria-pressed="' + (sel === it.key) + '" aria-label="Select ' + esc(it.name) + ' to switch it for another look"><span class="lk-row-art" aria-hidden="true"></span><span class="lk-row-txt"><strong>' + esc(it.name) + '</strong><small>' + esc(it.kind) + (it.on ? '' : ' · hidden') + '</small></span></button>' +
          '<span class="lk-row-tools">' +
          '<button type="button" class="lk-ic lk-eye" aria-pressed="' + it.on + '" aria-label="' + (it.on ? 'Hide ' : 'Show ') + esc(it.name) + '" title="' + (it.on ? 'Hide' : 'Show') + '">' + (it.on ? EYE : EYE_OFF) + '</button>' +
          (it.look ? '<button type="button" class="lk-ic lk-up" aria-label="Move ' + esc(it.name) + ' up" title="Move up">' + UP + '</button><button type="button" class="lk-ic lk-down" aria-label="Move ' + esc(it.name) + ' down" title="Move down">' + DOWN + '</button>' : '') +
          '<button type="button" class="lk-ic lk-x" aria-label="Remove ' + esc(it.name) + '" title="Remove">' + X + '</button>' +
          '</span></div></li>');
        var art = li.querySelector('.lk-row-art');
        if (ctx.src) preview(c, ctx, it.look ? { look: it.look, strength: it.strength } : { filter: it.filter, intensity: it.intensity }, ctx.key + '|row|' + it.key + '|' + (it.look ? it.strength : it.intensity), function (u) { art.style.backgroundImage = 'url(' + u + ')'; }, true);
        li.querySelector('.lk-row-pick').onclick = function () { sel = sel === it.key ? null : it.key; refresh(); };
        li.querySelector('.lk-eye').onclick = function () {
          var l = L();
          if (!l) return;
          if (it.look) write(c, id, { fx: LK().setOn(l.fx, it.look, !it.on) });
          else if (it.on) { hiddenFilter[id] = { name: it.filter, intensity: it.intensity }; write(c, id, { filter: null }); }
          else { var f = hiddenFilter[id]; delete hiddenFilter[id]; write(c, id, { filter: { name: f.name, intensity: f.intensity } }); }
          refresh();
        };
        li.querySelector('.lk-x').onclick = function () {
          var l = L();
          if (!l) return;
          if (it.look) write(c, id, { fx: LK().remove(l.fx, it.look) });
          else { delete hiddenFilter[id]; write(c, id, { filter: null }); }
          if (sel === it.key) sel = null;
          refresh();
        };
        if (it.look) {
          var pos = looks.indexOf(it.look);
          var up = li.querySelector('.lk-up'), dn = li.querySelector('.lk-down');
          up.disabled = pos === 0; dn.disabled = pos === lookCount - 1;
          up.onclick = function () { var l = L(); if (l) { write(c, id, { fx: LK().move(l.fx, it.look, pos - 1) }); refresh(); } };
          dn.onclick = function () { var l = L(); if (l) { write(c, id, { fx: LK().move(l.fx, it.look, pos + 1) }); refresh(); } };
          /* Drag a look row onto another to move it there. */
          li.draggable = true;
          li.addEventListener('dragstart', function (e) { dragKey = it.look; li.classList.add('is-drag'); try { e.dataTransfer.setData('text/plain', it.look); e.dataTransfer.effectAllowed = 'move'; } catch (x) {} });
          li.addEventListener('dragend', function () { dragKey = null; li.classList.remove('is-drag'); });
          li.addEventListener('dragover', function (e) { if (dragKey && dragKey !== it.look) { e.preventDefault(); li.classList.add('is-over'); } });
          li.addEventListener('dragleave', function () { li.classList.remove('is-over'); });
          li.addEventListener('drop', function (e) {
            e.preventDefault(); li.classList.remove('is-over');
            var l = L(), from = dragKey;
            dragKey = null;
            if (l && from && from !== it.look) { write(c, id, { fx: LK().move(l.fx, from, pos) }); refresh(); }
          });
        }
        /* Strength (a look's amount, a classic filter's intensity): a drag is one undo step. */
        var sl = c.ui.slider({ label: it.name + ' strength', min: 0, max: 100, value: it.look ? it.strength : it.intensity, reset: it.look ? it.def : 100, fmt: function (v) { return v + '%'; }, onInput: function (v, key) { strengthOf(it, v, key); } });
        sl.classList.add('lk-strength');
        var lab = sl.querySelector('label');
        if (lab) lab.textContent = 'Strength';
        li.appendChild(sl);
        ol.appendChild(li);
      });
      stackBox.appendChild(ol);
      stackBox.appendChild(c.h('<p class="sx-note lk-hint">' + (sel ? 'Tap a look below to switch it in this place.' : tune ? 'Looks run top to bottom. Select one to tune it, or to switch it for another.' : 'Looks run top to bottom. Select one to switch it for another.') + '</p>'));
    }
    refresh();

    /* Undo, redo and edits made elsewhere: keep the stack in step while the panel is open. */
    var onChange = function () { if (!wrap.isConnected) { dead = true; off(); return; } refresh(); };
    var off = (c.scene && c.scene.on) ? (c.scene.on('change', onChange) || function () {}) : function () {};
    /* One live listener: the previous panel's goes now, not at the next change of the design (it kept that panel alive). */
    if (lastOff && !lastOff.node.isConnected) try { lastOff.off(); } catch (e) {}
    lastOff = { off: off, node: wrap };

    /* Thumbnails for the cards on screen (a closed fold's cards are not on screen until it opens). */
    if (ctx.src) {
      var show = function (b) {
        var art = b.querySelector('.lk-art'), lid = b.getAttribute('data-look'), m = LK().get(lid);
        preview(c, ctx, { look: lid, strength: m.strength }, ctx.key + '|' + lid, function (u) { art.style.backgroundImage = 'url(' + u + ')'; b.classList.add('is-ready'); });
      };
      if ('IntersectionObserver' in window) {
        var io = new IntersectionObserver(function (es) { es.forEach(function (en) { if (en.isIntersecting) { io.unobserve(en.target); show(en.target); } }); }, { rootMargin: '160px 0px' });
        cards.forEach(function (b) { io.observe(b); });
      } else cards.forEach(show);
    }
  };

  /* For tests and agents: the panel's own writes. */
  window.LEStudioLooks = { add: addLook, removeAll: removeAll, cacheSize: function () { return cache.size; } };
})();
