/* JustEdit Gallery: the virtualised photo grid (G.Grid). Contract in docs/GALLERY.md.
   Built for 10,000+ photos on a budget phone: only the rows near the screen have elements, those elements are
   recycled from a pool and moved with transforms, and all scroll work happens once per animation frame.
   Structure inside the scroll element the page gives us:
     .gg-stick   zero-height sticky holder for the one overlay section header (pointer-events none)
     .gg-sizer   role=listbox, the full height of every row; tiles and headers are absolutely placed inside it
   Focus is one roving "active" tile named by aria-activedescendant on the sizer, because a real tabindex would be
   lost each time a tile element is recycled. The active tile is always kept rendered. */
(function () {
  'use strict';
  var G = window.LEGallery = window.LEGallery || {};
  if (G.Grid) return;

  var HEAD = 44, CAP = 24, MIN_TILE = 72, MAX_TILE = 360, LONG_PRESS = 450, SLOP = 10, TILE_BUDGET = 320, POOL_MAX = 160;
  var FAIL = { raw: 'RAW', heic: 'HEIC', big: 'Too big', bad: "Can't show" };
  var gridCount = 0;

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function mk(tag, cls) { var e = document.createElement(tag); if (cls) e.className = cls; return e; }
  function now() { return window.performance && performance.now ? performance.now() : Date.now(); }
  function closest(t, sel) { return t && t.closest ? t.closest(sel) : null; }

  function Grid(scrollEl, options) {
    if (!(this instanceof Grid)) return new Grid(scrollEl, options);
    var self = this;
    var o = options || {};
    var tile = clamp(+o.tile || 168, MIN_TILE, MAX_TILE), gap = o.gap == null ? 4 : Math.max(0, +o.gap || 0);
    var fit = o.fit === 'contain' ? 'contain' : 'cover', captions = !!o.captions;
    var idBase = 'gg' + (++gridCount) + '-';
    var destroyed = false;

    /* ---------- data ---------- */
    var sections = [], flat = [], keyIndex = new Map();
    var secStart = [], secRow = [], secHead = [];
    /* Row tables. A row is a section header (rowCount 0) or a line of tiles. rowTop has one extra entry: the end. */
    var nRows = 0, rowTop = new Float64Array(1), rowStart = new Int32Array(0), rowCount = new Int16Array(0), rowSec = new Int32Array(0);
    var W = 0, viewH = 0, sizerOff = 0, cols = 2, cellH = tile, tileH = tile, rowH = tile + gap, colX = [], colW = [], totalH = 0;

    /* ---------- state ---------- */
    var sel = new Set(), anchorKey = null, fi = -1, focusKey = null;
    var selMode = false, autoMode = false;     /* autoMode: entered by a long press, left when the selection empties */
    var st = 0, raf = 0, lastT = 0, dir = 1, fast = false, paused = false, idleT = 0, deferred = 0;
    var live = new Map(), pool = [], heads = new Map(), headPool = [], tok = 0;
    var lr0 = -1, lr1 = -1, lfi = -2, lva = -1, lvb = -1, stickSec = -2, stickY = 0, lastTileOut = Math.round(tile);
    var lastType = 'mouse', swallow = false, swallowT = 0, press = null, mq = null, pinch = null;
    var ptX = 0, ptY = 0, autoRaf = 0, dirty = false, ctxAt = 0;

    /* ---------- elements ---------- */
    var stick = mk('div', 'gg-stick'); stick.setAttribute('aria-hidden', 'true');
    var stickIn = mk('div', 'gg-head gg-stick-in'), stickT = mk('span', 'gg-head-t'), stickS = mk('span', 'gg-head-s');
    stickIn.appendChild(stickT); stickIn.appendChild(stickS); stick.appendChild(stickIn);
    var sizer = mk('div', 'gg-sizer');
    sizer.setAttribute('role', 'listbox'); sizer.setAttribute('aria-multiselectable', 'true'); sizer.tabIndex = 0;
    if (o.ariaLabel) sizer.setAttribute('aria-label', o.ariaLabel);
    var marquee = mk('div', 'gg-marquee'); marquee.setAttribute('aria-hidden', 'true');
    sizer.appendChild(marquee);
    scrollEl.classList.add('gg-scroll');
    scrollEl.appendChild(stick); scrollEl.appendChild(sizer);
    applyClasses();

    function applyClasses() {
      sizer.classList.toggle('gg-fit-contain', fit === 'contain');
      sizer.classList.toggle('gg-caps', captions);
      sizer.style.setProperty('--gg-cap', (captions ? CAP : 0) + 'px');
    }
    function thumbs() { return window.LEGallery && window.LEGallery.thumbs; }
    function labelOf(item) { var l = o.label ? o.label(item) : item.name; return l == null ? '' : String(l); }

    /* ---------- layout ---------- */
    function colsFor(px, width) {
      /* Phones always get at least two columns; a wide window may show one very large tile per row. */
      return Math.max(width < 600 ? 2 : 1, Math.floor((width + gap) / (px + gap)));
    }
    function measure() {
      var sr = scrollEl.getBoundingClientRect(), zr = sizer.getBoundingClientRect();
      st = scrollEl.scrollTop;
      W = zr.width || scrollEl.clientWidth; viewH = scrollEl.clientHeight;
      /* Where the sizer starts inside the scrolled content (the page may give the scroll element padding). */
      sizerOff = zr.top - (sr.top + scrollEl.clientTop) + st;
    }
    function layout() {
      cols = colsFor(tile, W);
      var c, s, r, n, k, y = 0, pitch = (W + gap) / cols;
      colX = []; colW = [];
      /* Whole-pixel columns: no blurred seams, and the last column ends exactly at the right edge. */
      for (c = 0; c < cols; c++) { colX[c] = Math.round(c * pitch); colW[c] = Math.max(1, Math.round((c + 1) * pitch) - gap - colX[c]); }
      cellH = Math.max(1, Math.round(pitch - gap)); tileH = cellH + (captions ? CAP : 0); rowH = tileH + gap;
      n = 0;
      for (s = 0; s < sections.length; s++) n += (sections[s].title ? 1 : 0) + Math.ceil(sections[s].items.length / cols);
      nRows = n;
      rowTop = new Float64Array(n + 1); rowStart = new Int32Array(n); rowCount = new Int16Array(n); rowSec = new Int32Array(n);
      secRow = []; secHead = [];
      r = 0;
      for (s = 0; s < sections.length; s++) {
        var len = sections[s].items.length, start = secStart[s];
        if (sections[s].title) { secHead[s] = y; rowTop[r] = y; rowStart[r] = start; rowCount[r] = 0; rowSec[r] = s; r++; y += HEAD; }
        else secHead[s] = -1;
        secRow[s] = r;
        for (k = 0; k < len; k += cols) { rowTop[r] = y; rowStart[r] = start + k; rowCount[r] = Math.min(cols, len - k); rowSec[r] = s; r++; y += rowH; }
      }
      rowTop[n] = y;
      totalH = Math.max(0, y - (n && rowCount[n - 1] ? gap : 0));
      /* At least the height of the view, so empty space below the last row can start a marquee or clear the selection. */
      sizer.style.height = Math.max(totalH, viewH - sizerOff, 0) + 'px';
      lr0 = lr1 = -1; lva = lvb = -1; stickSec = -2;
    }
    /* The last row that starts at or above y. */
    function rowAt(y) {
      var lo = 0, hi = nRows - 1, mid;
      if (hi < 0 || y <= 0) return 0;
      while (lo < hi) { mid = (lo + hi + 1) >> 1; if (rowTop[mid] <= y) lo = mid; else hi = mid - 1; }
      return lo;
    }
    function secOf(i) {
      var lo = 0, hi = secStart.length - 1, mid;
      while (lo < hi) { mid = (lo + hi + 1) >> 1; if (secStart[mid] <= i) lo = mid; else hi = mid - 1; }
      return lo;
    }
    function rowOf(i) { var s = secOf(i); return secRow[s] + ((i - secStart[s]) / cols | 0); }
    function tileRow(r, step) { for (r += step; r >= 0 && r < nRows; r += step) if (rowCount[r]) return r; return -1; }
    function maxScroll() { return Math.max(0, scrollEl.scrollHeight - scrollEl.clientHeight); }
    function setScroll(v) { scrollEl.scrollTop = clamp(v, 0, maxScroll()); st = scrollEl.scrollTop; }

    /* The item under a point of the screen, or -1. loose: snap to the nearest tile (gaps, headers, past the row end). */
    function itemAt(cx, cy, loose) {
      if (!nRows || !flat.length) return -1;
      var zr = sizer.getBoundingClientRect(), x = cx - zr.left, y = cy - zr.top;
      if (!loose && (y < 0 || y >= rowTop[nRows] || x < 0 || x > W)) return -1;
      var r = rowAt(y), c;
      if (!rowCount[r]) { if (!loose) return -1; var r2 = tileRow(r, 1); r = r2 >= 0 ? r2 : tileRow(r, -1); if (r < 0) return -1; }
      else if (!loose && y > rowTop[r] + tileH) return -1;
      c = clamp(Math.floor(x / ((W + gap) / cols)), 0, cols - 1);
      if (!loose && (x < colX[c] || x > colX[c] + colW[c])) return -1;
      if (c >= rowCount[r]) { if (!loose) return -1; c = rowCount[r] - 1; }
      return rowStart[r] + c;
    }

    /* ---------- keeping a photo in place across a new layout ---------- */
    function capture(cx, cy) {
      if (!nRows || !flat.length) return null;
      var y = st - sizerOff, i, r, vy, frac = 0;
      if (cy != null) {
        var sr = scrollEl.getBoundingClientRect();
        vy = cy - (sr.top + scrollEl.clientTop);
        i = itemAt(cx, cy, true); if (i < 0) return null;
        r = rowOf(i);
        frac = clamp((y + vy - rowTop[r]) / rowH, 0, 1);
      } else {
        if (y <= 0) return null;                 /* at the very top: stay at the top */
        if (fi >= 0 && isVisible(fi)) i = fi;
        else { r = rowAt(y); if (!rowCount[r]) r = tileRow(r, 1); if (r < 0) return null; i = rowStart[r]; }
        r = rowOf(i); vy = rowTop[r] - y;
      }
      /* A few followers too: when the anchor photo is gone after setData, the next one that survived stands in. */
      var next = [], k;
      for (k = i + 1; k < flat.length && next.length < 60; k++) next.push(flat[k].key);
      return { key: flat[i].key, next: next, frac: frac, vy: vy };
    }
    function restore(a) {
      if (!a) { setScroll(st); return; }
      var i = keyIndex.get(a.key), k;
      for (k = 0; i == null && k < a.next.length; k++) i = keyIndex.get(a.next[k]);
      if (i == null) { setScroll(st); return; }
      setScroll(rowTop[rowOf(i)] + a.frac * rowH - a.vy + sizerOff);
    }
    function isVisible(i) {
      var r = rowOf(i), y = st - sizerOff;
      return rowTop[r] + tileH > y && rowTop[r] < y + viewH;
    }
    function relayout(anchor) {
      measure();
      var a = anchor === undefined ? capture() : anchor;
      layout(); restore(a); render(true);
    }

    /* ---------- tiles ---------- */
    function newTile() {
      var t = mk('div', 'gg-tile'); t.setAttribute('role', 'option'); t.setAttribute('aria-selected', 'false');
      var pic = mk('div', 'gg-pic'), img = mk('img', 'gg-img'), ph = mk('span', 'gg-ph'), b = mk('span', 'gg-badges');
      var chk = mk('span', 'gg-check'), cap = mk('span', 'gg-cap');
      img.decoding = 'async'; img.draggable = false; img.alt = '';
      /* The fade starts only when the picture has arrived, so a slow thumbnail never shows half drawn. */
      img.addEventListener('load', function () { img.classList.add('is-in'); });
      img.addEventListener('error', function () { if (t._key != null && img.getAttribute('src')) fail(t, flat[t._i], 'bad'); });
      ph.appendChild(mk('b')); ph.appendChild(mk('i'));
      chk.setAttribute('aria-hidden', 'true'); b.setAttribute('aria-hidden', 'true'); cap.setAttribute('aria-hidden', 'true');
      pic.appendChild(img); pic.appendChild(ph); pic.appendChild(b);
      t.appendChild(pic); t.appendChild(chk); t.appendChild(cap);
      t._img = img; t._ph = ph; t._badges = b; t._cap = cap;
      t._key = null; t._i = -1; t._cancel = null; t._tok = 0; t._sel = false; t._act = false; t._want = false; t._bs = ''; t._x = t._y = t._w = t._h = -1; t._off = false;
      sizer.appendChild(t);
      return t;
    }
    function place(t, i) {
      var r = rowOf(i), c = i - rowStart[r], x = colX[c], y = rowTop[r], w = colW[c];
      if (t._x !== x || t._y !== y) { t.style.transform = 'translate3d(' + x + 'px,' + y + 'px,0)'; t._x = x; t._y = y; }
      if (t._w !== w) { t.style.width = w + 'px'; t._w = w; }
      if (t._h !== tileH) { t.style.height = tileH + 'px'; t._h = tileH; }
    }
    function dropThumb(t) {
      t._tok = ++tok;
      if (t._want) { t._want = false; deferred--; }
      var c = t._cancel; t._cancel = null;
      if (c) { try { c(); } catch (e) { /* a cancel that throws must not stop the scroll */ } }
    }
    function release(t) {
      dropThumb(t);
      t._key = null; t._i = -1;
      pool.push(t);
    }
    function wantThumb(t) {
      if (!o.thumb) return;
      if (fast) { if (!t._want) { t._want = true; deferred++; } return; }
      loadThumb(t);
    }
    function loadThumb(t) {
      var item = flat[t._i], mine = t._tok, sync = true, settled = false;
      if (t._want) { t._want = false; deferred--; }
      var cancel = o.thumb(item, function (url, reason) {
        if (t._tok !== mine) return;             /* the tile now shows another photo */
        settled = true;
        if (url) show(t, url, sync); else fail(t, item, reason);
      });
      sync = false;
      if (t._tok === mine) t._cancel = typeof cancel === 'function' ? cancel : null;
    }
    function show(t, url, sync) {
      var img = t._img;
      if (t._failed) { t._failed = false; t.classList.remove('gg-failed'); }
      if (img.getAttribute('src') === url) return;
      /* A thumbnail that was ready at once (already in memory) appears with no fade: scrolling back looks instant. */
      img.classList.toggle('gg-now', !!sync);
      img.src = url;
    }
    function fail(t, item, reason) {
      var img = t._img;
      img.removeAttribute('src'); img.classList.remove('is-in');
      t._failed = true; t.classList.add('gg-failed');
      t._ph.firstChild.textContent = FAIL[reason] || FAIL.bad;
      var ext = String((item && (item.ext || G.util && G.util.ext && G.util.ext(item.name))) || '').toUpperCase();
      /* "RAW" over "DNG" tells more than "HEIC" over "HEIC". */
      t._ph.lastChild.textContent = ext && ext !== FAIL[reason] ? ext : '';
    }
    function bind(t, i, keep) {
      var item = flat[i], label = labelOf(item), img = t._img, list, sig = '', names = '', k;
      dropThumb(t);
      if (!keep && window.LE && LE.fb) LE.fb.work(t.firstChild, false);   /* a wave left by a bulk edit of the photo it showed */
      t._i = i; t._key = item.key;
      t.id = idBase + i; t.setAttribute('data-key', item.key);
      place(t, i);
      if (!keep) {
        /* Clear the last photo at once: a recycled tile must never flash somebody else's picture. */
        if (img.getAttribute('src')) img.removeAttribute('src');
        img.className = 'gg-img';
        if (t._failed) { t._failed = false; t.classList.remove('gg-failed'); }
      }
      if (img.alt !== label) img.alt = label;
      list = o.badges ? (o.badges(item) || []) : [];
      for (k = 0; k < list.length; k++) { sig += list[k].text + '\u0001' + (list[k].kind || '') + '\u0002'; names += ', ' + list[k].text; }
      if (sig !== t._bs) {
        t._bs = sig; t._badges.textContent = '';
        for (k = 0; k < list.length; k++) {
          var b = mk('span', 'gg-badge' + (list[k].kind ? ' gg-badge-' + String(list[k].kind).replace(/[^a-z0-9-]/gi, '') : ''));
          b.textContent = list[k].text; t._badges.appendChild(b);
        }
      }
      if (t._cap.textContent !== label) t._cap.textContent = label;
      /* The name a screen reader says: the label and its badges; aria-selected carries the selected state. */
      t.setAttribute('aria-label', label + names);
      t.setAttribute('aria-posinset', i + 1); t.setAttribute('aria-setsize', flat.length);
      state(t);
      wantThumb(t);
    }
    function state(t) {
      var s = sel.has(t._key), a = t._i === fi;
      if (s !== t._sel) { t._sel = s; t.setAttribute('aria-selected', s ? 'true' : 'false'); }
      if (a !== t._act) { t._act = a; t.classList.toggle('gg-active', a); }
    }
    function sync() {
      live.forEach(state);
      sizer.classList.toggle('gg-selecting', selMode || autoMode || sel.size > 0);
      var t = fi >= 0 ? live.get(fi) : null;
      if (t) sizer.setAttribute('aria-activedescendant', t.id); else sizer.removeAttribute('aria-activedescendant');
    }

    /* ---------- section headers ---------- */
    function bindHead(r) {
      var h = headPool.pop(), s = sections[rowSec[r]];
      if (!h) {
        h = mk('div', 'gg-head'); h.setAttribute('aria-hidden', 'true');
        h.appendChild(mk('span', 'gg-head-t')); h.appendChild(mk('span', 'gg-head-s'));
        sizer.appendChild(h);
      }
      h.style.display = '';
      h.style.transform = 'translate3d(0,' + rowTop[r] + 'px,0)';
      h.firstChild.textContent = s.title; h.lastChild.textContent = s.sub || '';
      heads.set(r, h);
    }
    function sticky(y) {
      var s = -1, ty = 0, k;
      if (nRows && y > 0) {
        s = rowSec[rowAt(y)];
        if (!sections[s].title || y <= secHead[s]) s = -1;
        else {
          /* The next header pushes the overlay up and out, the way sticky headers do. */
          for (k = s + 1; k < sections.length; k++) if (secHead[k] >= 0) { if (secHead[k] - y < HEAD) ty = secHead[k] - y - HEAD; break; }
        }
      }
      if (s !== stickSec) {
        stickSec = s;
        stickIn.classList.toggle('is-on', s >= 0);
        if (s >= 0) { stickT.textContent = sections[s].title; stickS.textContent = sections[s].sub || ''; }
      }
      if (ty !== stickY) { stickY = ty; stickIn.style.transform = ty ? 'translate3d(0,' + ty + 'px,0)' : ''; }
    }

    /* ---------- the render pass ---------- */
    function render(force) {
      if (destroyed) return;
      var y = st - sizerOff, n = flat.length;
      sticky(y);
      var a = 0, b = 0, r0 = 0, r1 = -1, r, i, t;
      if (nRows) {
        /* About one screen of rows above and below, fewer when the tiles are tiny, so the element count stays bounded. */
        var visRows = Math.ceil(viewH / rowH) + 1;
        var over = clamp(Math.floor((TILE_BUDGET - visRows * cols) / (2 * cols)), 1, visRows) * rowH;
        r0 = rowAt(y - over); r1 = rowAt(y + viewH + over);
        a = rowStart[r0]; b = rowStart[r1] + rowCount[r1];
      }
      if (force || r0 !== lr0 || r1 !== lr1 || fi !== lfi) {
        lr0 = r0; lr1 = r1; lfi = fi;
        var keepFi = fi >= 0 && fi < n ? fi : -1, old = live, ni;
        live = new Map();
        old.forEach(function (t, idx) {
          /* After new data or a new layout a tile follows its photo to the new place, keeping its picture. */
          ni = force ? keyIndex.get(t._key) : idx;
          if (ni != null && ((ni >= a && ni < b) || ni === keepFi) && !live.has(ni)) {
            live.set(ni, t);
            if (force) { if (ni !== t._i) { t._i = ni; t.id = idBase + ni; t.setAttribute('aria-posinset', ni + 1); } t.setAttribute('aria-setsize', n); place(t, ni); }
          } else release(t);
        });
        for (i = a; i < b; i++) if (!live.has(i)) take(i);
        if (keepFi >= 0 && !live.has(keepFi)) take(keepFi);
        /* Tiles left in the pool stay in the document, hidden: no element is added or removed while scrolling. */
        for (i = 0; i < pool.length; i++) {
          t = pool[i];
          if (i >= POOL_MAX) { if (t.parentNode) t.parentNode.removeChild(t); }
          else if (!t._off) { t._off = true; t.style.display = 'none'; }
        }
        if (pool.length > POOL_MAX) pool.length = POOL_MAX;
        var oh = heads; heads = new Map();
        oh.forEach(function (h, hr) { if (!force && hr >= r0 && hr <= r1) heads.set(hr, h); else { h.style.display = 'none'; headPool.push(h); } });
        for (r = r0; r <= r1 && r < nRows; r++) if (!rowCount[r] && !heads.has(r)) bindHead(r);
        sync();
      }
      if (deferred && !fast) live.forEach(function (t) { if (t._want) loadThumb(t); });
      tellThumbs(y, a, b, force);
    }
    function take(i) {
      var t = pool.pop() || newTile();
      if (t._off) { t._off = false; t.style.display = ''; }
      live.set(i, t); bind(t, i, false);
    }
    /* Tell the thumbnail maker what is on screen, nearest first: the screen, then ahead of the scroll, then behind. */
    function tellThumbs(y, a, b, force) {
      var T = thumbs(); if (!T || !T.focus || !nRows) return;
      var v0 = rowAt(y), v1 = rowAt(y + viewH), va = rowStart[v0], vb = rowStart[v1] + rowCount[v1], keys = [], i;
      if (!force && va === lva && vb === lvb) return;
      lva = va; lvb = vb;
      for (i = va; i < vb; i++) keys.push(flat[i].key);
      if (dir >= 0) { for (i = vb; i < b; i++) keys.push(flat[i].key); for (i = va - 1; i >= a; i--) keys.push(flat[i].key); }
      else { for (i = va - 1; i >= a; i--) keys.push(flat[i].key); for (i = vb; i < b; i++) keys.push(flat[i].key); }
      try { T.focus(keys); } catch (e) { /* the thumbnail module is not ours to break on */ }
    }

    /* ---------- scrolling ---------- */
    function onScroll() { if (!raf) raf = requestAnimationFrame(frame); }
    function frame() {
      raf = 0; if (destroyed) return;
      var t = now(), nst = scrollEl.scrollTop, dy = nst - st, dt = t - lastT;
      lastT = t; st = nst;
      if (dy) dir = dy < 0 ? -1 : 1;
      /* Flying past photos: ask for no thumbnails until it slows down, and let the maker rest. */
      fast = dt > 0 && dt < 120 && Math.abs(dy) / dt * 1000 > Math.max(2400, viewH * 3);
      if (fast && !paused) { paused = true; var T = thumbs(); if (T && T.pause) { try { T.pause(); } catch (e) {} } }
      clearTimeout(idleT); idleT = setTimeout(settle, 120);
      render(false);
    }
    function settle() {
      if (destroyed) return;
      fast = false;
      if (paused) { paused = false; var T = thumbs(); if (T && T.resume) { try { T.resume(); } catch (e) {} } }
      if (deferred) live.forEach(function (t) { if (t._want) loadThumb(t); });
    }
    function reveal(i, center) {
      if (i < 0 || i >= flat.length) return;
      var r = rowOf(i), top = rowTop[r], y = st - sizerOff, headPad = sections[rowSec[r]].title ? HEAD : 0;
      if (center && (top < y + headPad || top + tileH > y + viewH)) setScroll(top + sizerOff - Math.max(headPad, (viewH - tileH) / 2));
      else if (top < y + headPad) setScroll(top + sizerOff - headPad - (r > 0 && !rowCount[r - 1] ? 0 : gap));
      else if (top + tileH > y + viewH) setScroll(top + tileH - viewH + sizerOff + gap);
    }

    /* ---------- selection ---------- */
    function emit(pruned) {
      if (!pruned) selection.picks++;   /* a change someone asked for; pruning after a refresh does not count */
      if (autoMode && !sel.size) { autoMode = false; modeChanged(); }
      sync();
      if (o.onSelect) o.onSelect(sel);
    }
    function modeChanged() { if (o.onSelectMode) o.onSelectMode(selMode || autoMode); }
    function selRange(i0, i1, add, base) {
      var a = Math.min(i0, i1), b = Math.max(i0, i1), i;
      if (!add) sel.clear();
      if (base) base.forEach(function (k) { sel.add(k); });
      for (i = Math.max(0, a); i <= b && i < flat.length; i++) sel.add(flat[i].key);
    }
    function anchorIdx(fallback) { var i = anchorKey != null ? keyIndex.get(anchorKey) : null; return i == null ? fallback : i; }
    function toggle(key) { if (sel.has(key)) sel.delete(key); else sel.add(key); }
    var selection = {
      keys: sel,
      has: function (k) { return sel.has(k); },
      /* picks counts every change asked for (a click, a key, a script), not the pruning after a refresh */
      picks: 0,
      set: function (keys) { sel.clear(); (keys || []).forEach(function (k) { if (keyIndex.has(k)) sel.add(k); }); emit(); },
      add: function (keys) { (keys || []).forEach(function (k) { if (keyIndex.has(k)) sel.add(k); }); emit(); },
      toggle: function (k) { if (!keyIndex.has(k)) return; toggle(k); anchorKey = k; emit(); },
      clear: function () { if (!sel.size) return; sel.clear(); emit(); },
      all: function () { flat.forEach(function (it) { sel.add(it.key); }); emit(); },
      /* Replaces the selection with everything between the two photos in display order; add = true keeps the rest. */
      range: function (fromKey, toKey, add) {
        var a = keyIndex.get(fromKey), b = keyIndex.get(toKey); if (a == null || b == null) return;
        selRange(a, b, !!add); anchorKey = fromKey; emit();
      }
    };
    Object.defineProperty(selection, 'size', { get: function () { return sel.size; } });

    function setFocus(i, scroll, quiet) {
      if (i < 0 || i >= flat.length) return;
      var changed = i !== fi;
      fi = i; focusKey = flat[i].key;
      if (scroll) reveal(i);
      render(false); sync();
      if (changed && !quiet && o.onFocus) o.onFocus(flat[i]);
    }
    function open(i) { if (o.onOpen && flat[i]) o.onOpen(flat[i], i); }
    function context(i, e) {
      if (i < 0 || !flat[i]) return;
      /* A menu acts on the selection; a photo outside it becomes the selection first, as in a file manager. */
      if (!sel.has(flat[i].key)) { sel.clear(); sel.add(flat[i].key); anchorKey = flat[i].key; emit(); }
      var t = live.get(i);
      if (o.onContext) o.onContext(flat[i], e, t ? t.getBoundingClientRect() : null);
    }

    /* ---------- mouse and touch ---------- */
    function tileOf(target) { var t = closest(target, '.gg-tile'); return t && t._key != null ? t : null; }
    function eat() { swallow = true; clearTimeout(swallowT); swallowT = setTimeout(function () { swallow = false; }, 350); }
    function cancelPress() { if (press) { clearTimeout(press.timer); press = null; } }

    function onPointerDown(e) {
      lastType = e.pointerType || 'mouse';
      swallow = false;
      sizer.classList.remove('gg-kb');
      if (lastType === 'touch') {
        if (!e.isPrimary) { cancelPress(); return; }
        var t = tileOf(e.target);
        cancelPress();
        if (t) press = { id: e.pointerId, x: e.clientX, y: e.clientY, i: t._i, key: t._key, fired: false, moved: false, last: t._i, base: null, timer: setTimeout(longPress, LONG_PRESS) };
        return;
      }
      if (e.button !== 0 || tileOf(e.target)) return;
      /* Empty space: maybe the start of a rubber band. Nothing shows until the pointer has really moved. */
      var zr = sizer.getBoundingClientRect(), add = e.shiftKey || e.ctrlKey || e.metaKey;
      mq = { id: e.pointerId, sx: e.clientX - zr.left, sy: e.clientY - zr.top, cx: e.clientX, cy: e.clientY, active: false, add: add, base: null, sig: '' };
      try { sizer.setPointerCapture(e.pointerId); } catch (err) { /* capture is a nicety */ }
      e.preventDefault();                          /* no text selection, no drag image */
      try { sizer.focus({ preventScroll: true }); } catch (err) { sizer.focus(); }
    }
    function longPress() {
      var p = press; if (!p || destroyed || keyIndex.get(p.key) !== p.i) { press = null; return; }
      p.fired = true;
      if (!selMode && !autoMode) { autoMode = true; modeChanged(); }
      p.base = new Set(sel);
      sel.add(p.key); anchorKey = p.key;
      setFocus(p.i, false, true);
      try { if (navigator.vibrate) navigator.vibrate(8); } catch (e) { /* no haptics here */ }
      emit();
      ptX = p.x; ptY = p.y; startAuto();
    }
    function onPointerMove(e) {
      if (press && e.pointerId === press.id) {
        var far = Math.abs(e.clientX - press.x) > SLOP || Math.abs(e.clientY - press.y) > SLOP;
        if (!press.fired) { if (far) cancelPress(); return; }
        if (far) press.moved = true;
        ptX = e.clientX; ptY = e.clientY; dirty = true;
        return;
      }
      if (mq && e.pointerId === mq.id) {
        ptX = e.clientX; ptY = e.clientY;
        if (!mq.active) {
          if (Math.abs(ptX - mq.cx) < 4 && Math.abs(ptY - mq.cy) < 4) return;
          mq.active = true; mq.base = mq.add ? new Set(sel) : new Set();
          marquee.style.display = 'block';
          startAuto();
        }
        dirty = true;
      }
    }
    function onPointerUp(e) {
      if (press && e.pointerId === press.id) {
        if (press.fired) { if (dirty) dragExtend(); eat(); }
        cancelPress();
      }
      if (mq && e.pointerId === mq.id) {
        if (mq.active) { ptX = e.clientX; ptY = e.clientY; if (e.type === 'pointerup') marqueeUpdate(); marquee.style.display = ''; eat(); }
        try { sizer.releasePointerCapture(e.pointerId); } catch (err) { /* already released */ }
        mq = null;
      }
    }
    /* While a rubber band or a finger drag is live: scroll when the pointer nears the top or bottom edge. */
    function startAuto() { if (!autoRaf) autoRaf = requestAnimationFrame(autoLoop); }
    function autoLoop() {
      autoRaf = 0;
      var band = mq && mq.active, drag = press && press.fired;
      if (destroyed || (!band && !drag)) return;
      if (band || press.moved) {
        var r = scrollEl.getBoundingClientRect(), zone = Math.min(56, r.height / 4), v = 0;
        if (ptY < r.top + zone) v = -Math.min(1, (r.top + zone - ptY) / zone);
        else if (ptY > r.bottom - zone) v = Math.min(1, (ptY - (r.bottom - zone)) / zone);
        if (v) { var before = scrollEl.scrollTop; scrollEl.scrollTop = before + v * 26; if (scrollEl.scrollTop !== before) dirty = true; }
      }
      if (dirty) { dirty = false; if (band) marqueeUpdate(); else dragExtend(); }
      autoRaf = requestAnimationFrame(autoLoop);
    }
    function marqueeUpdate() {
      var m = mq; if (!m || !m.active) return;
      var zr = sizer.getBoundingClientRect(), cx = clamp(ptX - zr.left, 0, W), cy = clamp(ptY - zr.top, 0, zr.height);
      var x0 = Math.min(m.sx, cx), x1 = Math.max(m.sx, cx), y0 = Math.min(m.sy, cy), y1 = Math.max(m.sy, cy), r, c;
      marquee.style.transform = 'translate3d(' + x0 + 'px,' + y0 + 'px,0)';
      marquee.style.width = (x1 - x0) + 'px'; marquee.style.height = (y1 - y0) + 'px';
      var cA = -1, cB = -1, rA = -1, rB = -1;
      for (c = 0; c < cols; c++) if (colX[c] + colW[c] >= x0 && colX[c] <= x1) { if (cA < 0) cA = c; cB = c; }
      if (cA >= 0 && nRows) {
        for (r = rowAt(y0); r < nRows && rowTop[r] <= y1; r++) {
          if (!rowCount[r] || rowTop[r] + tileH < y0 || cA >= rowCount[r]) continue;
          if (rA < 0) rA = r; rB = r;
        }
      }
      var sig = rA + ':' + rB + ':' + cA + ':' + cB;
      if (sig === m.sig) return;
      m.sig = sig;
      sel.clear(); m.base.forEach(function (k) { sel.add(k); });
      if (rA >= 0) for (r = rA; r <= rB; r++) for (c = cA; c <= cB && c < rowCount[r]; c++) sel.add(flat[rowStart[r] + c].key);
      emit();
    }
    /* After a long press the finger keeps selecting: everything between the pressed photo and the one under it. */
    function dragExtend() {
      var p = press; if (!p || !p.fired || !p.moved) return;
      var i = itemAt(ptX, ptY, true); if (i < 0 || i === p.last) return;
      p.last = i;
      selRange(p.i, i, false, p.base);
      emit();
    }
    function onClick(e) {
      if (swallow) { swallow = false; return; }
      var t = tileOf(e.target), mod = e.ctrlKey || e.metaKey;
      if (!t) {
        if (closest(e.target, '.gg-head')) return;
        if (!mod && !e.shiftKey && sel.size) { sel.clear(); emit(); }
        return;
      }
      var i = t._i, key = t._key, onCheck = !!closest(e.target, '.gg-check');
      setFocus(i, false);
      if (lastType === 'touch') {
        if (onCheck || selMode || autoMode) { toggle(key); anchorKey = key; emit(); } else open(i);
        return;
      }
      if (e.shiftKey && !onCheck) { selRange(anchorIdx(i), i, mod); emit(); return; }
      if (onCheck || mod || selMode) toggle(key);
      else {
        if (sel.size === 1 && sel.has(key)) { anchorKey = key; return; }
        sel.clear(); sel.add(key);
      }
      anchorKey = key; emit();
    }
    function onDblClick(e) {
      var t = tileOf(e.target);
      if (!t || lastType === 'touch' || selMode || closest(e.target, '.gg-check')) return;
      open(t._i);
    }
    function onContextMenu(e) {
      /* On a phone a long press is "select", never the browser's own menu. */
      if (lastType === 'touch') { e.preventDefault(); return; }
      if (now() - ctxAt < 400) { e.preventDefault(); return; }     /* the key press already opened it */
      var t = tileOf(e.target), i = t ? t._i : (e.target === sizer && e.button !== 2 ? fi : -1);
      if (i < 0) return;
      if (o.onContext) e.preventDefault();
      setFocus(i, false);
      context(i, e);
    }

    /* Two fingers: change the tile size around the point between them. touch-action pan-y leaves pinch to us. */
    function dist(a, b) { var dx = a.clientX - b.clientX, dy = a.clientY - b.clientY; return Math.sqrt(dx * dx + dy * dy) || 1; }
    function onTouchStart(e) {
      if (e.touches.length === 2) { cancelPress(); pinch = { d: dist(e.touches[0], e.touches[1]), t: tile }; }
    }
    function onTouchMove(e) {
      if (pinch && e.touches.length === 2) {
        if (e.cancelable) e.preventDefault();
        var a = e.touches[0], b = e.touches[1];
        zoomTo(pinch.t * dist(a, b) / pinch.d, (a.clientX + b.clientX) / 2, (a.clientY + b.clientY) / 2);
      } else if (press && press.fired && e.cancelable) e.preventDefault();   /* the finger selects; the page must not scroll */
    }
    function onTouchEnd(e) { if (pinch && e.touches.length < 2) { pinch = null; eat(); } }
    function onWheel(e) {
      if (!(e.ctrlKey || e.metaKey)) return;
      e.preventDefault();
      var dy = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
      zoomTo(tile * Math.exp(-dy * 0.0025), e.clientX, e.clientY);
    }
    function zoomTo(px, cx, cy) {
      px = clamp(px, MIN_TILE, MAX_TILE);
      if (px === tile) return;
      /* Tiles stretch to fill the row, so nothing moves until the number of columns changes. */
      if (colsFor(px, W) !== cols) { measure(); var a = capture(cx, cy); tile = px; layout(); restore(a); render(true); }
      else tile = px;
      var out = Math.round(tile);
      if (out !== lastTileOut) { lastTileOut = out; if (o.onTile) o.onTile(out); }
    }

    /* ---------- keyboard ---------- */
    function moveRows(i, n) {
      var r = rowOf(i), c = i - rowStart[r], step = n < 0 ? -1 : 1, left = Math.abs(n), r2;
      while (left-- > 0) { r2 = tileRow(r, step); if (r2 < 0) break; r = r2; }
      return rowStart[r] + Math.min(c, rowCount[r] - 1);
    }
    function onKeyDown(e) {
      var n = flat.length, k = e.key, mod = e.ctrlKey || e.metaKey, cur = fi, t = -1;
      if (!n || e.altKey) return;
      if (cur < 0 || cur >= n) {
        /* No photo has focus yet: start at the first one on screen. */
        var r = rowAt(st - sizerOff); if (!rowCount[r]) r = tileRow(r, 1);
        cur = r >= 0 ? rowStart[r] : 0;
      }
      var first = fi < 0, page = Math.max(1, Math.floor(viewH / rowH));
      if (k === 'ArrowRight') t = first ? cur : cur + 1;
      else if (k === 'ArrowLeft') t = first ? cur : cur - 1;
      else if (k === 'ArrowDown') t = first ? cur : moveRows(cur, 1);
      else if (k === 'ArrowUp') t = first ? cur : moveRows(cur, -1);
      else if (k === 'PageDown') t = moveRows(cur, page);
      else if (k === 'PageUp') t = moveRows(cur, -page);
      else if (k === 'Home') t = 0;
      else if (k === 'End') t = n - 1;
      if (t !== -1) {
        e.preventDefault();
        t = clamp(t, 0, n - 1);
        sizer.classList.add('gg-kb');
        if (e.shiftKey) { var from = anchorIdx(cur); if (anchorKey == null) anchorKey = flat[cur].key; selRange(from, t, false); setFocus(t, true); emit(); }
        else { anchorKey = flat[t].key; setFocus(t, true); }
        return;
      }
      if (k === ' ' || k === 'Spacebar') {
        e.preventDefault(); sizer.classList.add('gg-kb');
        setFocus(cur, true); toggle(flat[cur].key); anchorKey = flat[cur].key; emit();
      } else if (k === 'Enter') {
        if (fi >= 0) { e.preventDefault(); open(fi); }
      } else if (mod && (k === 'a' || k === 'A')) {
        e.preventDefault(); selection.all();
      } else if (k === 'Escape') {
        /* Only claim Escape when it did something, so the page's own Escape (close a panel) still works. */
        if (!sel.size && !selMode && !autoMode) return;
        e.preventDefault();
        var hadMode = selMode || autoMode; selMode = false; autoMode = false;
        sel.clear(); if (hadMode) modeChanged();
        emit();
      } else if (k === 'ContextMenu' || (k === 'F10' && e.shiftKey)) {
        if (fi < 0) return;
        e.preventDefault(); ctxAt = now();
        reveal(fi); render(false);
        context(fi, e);
      }
    }

    /* ---------- wiring ---------- */
    function onResize() {
      if (destroyed) return;
      var w0 = W, h0 = viewH, y = st;
      var zr = sizer.getBoundingClientRect();
      if (Math.abs((zr.width || scrollEl.clientWidth) - w0) >= 0.5) relayout();
      else if (scrollEl.clientHeight !== h0) { measure(); st = y = scrollEl.scrollTop; sizer.style.height = Math.max(totalH, viewH - sizerOff, 0) + 'px'; lr0 = -1; render(false); }
    }
    var ro = null;
    if (typeof ResizeObserver === 'function') { ro = new ResizeObserver(onResize); ro.observe(scrollEl); }
    else window.addEventListener('resize', onResize);
    scrollEl.addEventListener('scroll', onScroll, { passive: true });
    scrollEl.addEventListener('wheel', onWheel, { passive: false });
    sizer.addEventListener('pointerdown', onPointerDown);
    sizer.addEventListener('pointermove', onPointerMove);
    sizer.addEventListener('pointerup', onPointerUp);
    sizer.addEventListener('pointercancel', onPointerUp);
    sizer.addEventListener('click', onClick);
    sizer.addEventListener('dblclick', onDblClick);
    sizer.addEventListener('contextmenu', onContextMenu);
    sizer.addEventListener('keydown', onKeyDown);
    sizer.addEventListener('touchstart', onTouchStart, { passive: true });
    sizer.addEventListener('touchmove', onTouchMove, { passive: false });
    sizer.addEventListener('touchend', onTouchEnd, { passive: true });
    sizer.addEventListener('touchcancel', onTouchEnd, { passive: true });

    /* ---------- the contract ---------- */
    self.el = sizer;
    self.selection = selection;
    self.setData = function (secs) {
      measure();
      var a = capture();
      sections = (secs || []).map(function (s) { return { id: s.id, title: s.title || '', sub: s.sub || '', items: s.items || [] }; });
      flat = []; keyIndex = new Map(); secStart = [];
      sections.forEach(function (s, si) {
        secStart[si] = flat.length;
        for (var k = 0; k < s.items.length; k++) { keyIndex.set(s.items[k].key, flat.length); flat.push(s.items[k]); }
      });
      /* Selection, focus and the shift anchor follow their photos by key; photos that are gone drop out. */
      var dropped = false;
      sel.forEach(function (k) { if (!keyIndex.has(k)) { sel.delete(k); dropped = true; } });
      if (anchorKey != null && !keyIndex.has(anchorKey)) anchorKey = null;
      var nf = focusKey != null ? keyIndex.get(focusKey) : null;
      fi = nf == null ? -1 : nf; if (fi < 0) focusKey = null;
      cancelPress(); mq = null; marquee.style.display = '';
      layout(); restore(a); render(true);
      if (dropped) emit(true);
    };
    self.setTile = function (px) {
      px = clamp(+px || tile, MIN_TILE, MAX_TILE);
      if (px === tile) return;
      tile = px; lastTileOut = Math.round(px);
      measure();
      if (colsFor(tile, W) !== cols) { var a = capture(); layout(); restore(a); render(true); }
    };
    self.tile = function () { return Math.round(tile); };
    self.setFit = function (f) { fit = f === 'contain' ? 'contain' : 'cover'; applyClasses(); };
    self.setCaptions = function (on) { on = !!on; if (on === captions) return; measure(); var a = capture(); captions = on; applyClasses(); layout(); restore(a); render(true); };
    self.selectMode = function (on) {
      on = !!on; if (on === selMode && !(autoMode && !on)) return;
      selMode = on; if (!on) autoMode = false;
      sync();
      /* The page's Select button follows this, so it hears about the mode through onSelect too. */
      if (o.onSelect) o.onSelect(sel);
    };
    /* Read-only: true while taps toggle (the page turned select mode on, or a long press did). */
    Object.defineProperty(self, 'inSelectMode', { get: function () { return selMode || autoMode; } });
    self.items = function () { return flat.slice(); };
    self.scrollTo = function (key) { var i = keyIndex.get(key); if (i == null) return; measure(); reveal(i, true); render(false); };
    self.focus = function (key) {
      var i = key == null ? fi : keyIndex.get(key);
      if (i != null && i >= 0) { measure(); anchorKey = flat[i].key; setFocus(i, true); }
      try { sizer.focus({ preventScroll: true }); } catch (e) { sizer.focus(); }
    };
    self.refresh = function (keys) {
      /* In place: the old picture stays until the new one is ready, so a changed thumbnail never blinks. */
      var want = keys ? new Set(keys) : null;
      live.forEach(function (t, i) { if (!want || want.has(t._key)) bind(t, i, true); });
      sync();
    };
    /* For the page (and the tests): the numbers the layout settled on. */
    self.metrics = function () { return { cols: cols, cell: cellH, rowH: rowH, rows: nRows, height: totalH, tile: Math.round(tile), rendered: live.size }; };
    self.destroy = function () {
      if (destroyed) return;
      destroyed = true;
      if (raf) cancelAnimationFrame(raf); if (autoRaf) cancelAnimationFrame(autoRaf);
      clearTimeout(idleT); clearTimeout(swallowT); cancelPress();
      if (paused) { var T = thumbs(); if (T && T.resume) { try { T.resume(); } catch (e) {} } }
      if (ro) ro.disconnect(); else window.removeEventListener('resize', onResize);
      scrollEl.removeEventListener('scroll', onScroll); scrollEl.removeEventListener('wheel', onWheel);
      live.forEach(dropThumb); live.clear(); pool.length = 0;
      if (sizer.parentNode) sizer.parentNode.removeChild(sizer);
      if (stick.parentNode) stick.parentNode.removeChild(stick);
      scrollEl.classList.remove('gg-scroll');
    };

    measure(); layout(); render(true);
  }

  Grid.MIN_TILE = MIN_TILE; Grid.MAX_TILE = MAX_TILE;
  G.Grid = Grid;
})();
