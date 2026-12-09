/* JustEdit Design Studio: pages (docs/PANEL-UX.md "Pages").
   The page strip under the canvas (live thumbnails, numbers, titles, the current page marked), the Pages panel (the grid
   view; on a phone it is the bottom sheet), one menu per page (right-click, the "…" button, a long press, Shift+F10),
   reordering by drag (mouse at once, touch after a long press) or Alt+arrows, several pages at once (Shift, Ctrl / Cmd),
   and Undo for every page operation, shared with the canvas Undo (Ctrl+Z and the header button).
   Loaded by le-studio-lazy.js with the first page shown. Pages stay plain project pages: a title is page.name, a hidden page
   has page.hidden (left out of "all pages" downloads, see ctx.exportPages); the strip's key (page._k) is not enumerable,
   so it is never saved. */
(function () {
  'use strict';
  var P = window.LEStudioPanels = window.LEStudioPanels || {};
  var LE = window.LE;
  var H = P._hooks = P._hooks || {};
  var CMDS = P._cmds = P._cmds || {};
  function hook(n, f) { (H[n] = H[n] || []).push(f); }

  var C = null;
  var PREF = 'le-studio-strip';            /* 'auto' (shown with 2+ pages), 'on', 'off' (desktop) */
  var seq = 0;
  var SEL = { keys: [], anchor: '', focus: '' };
  var HIST = { undo: [], redo: [], pid: '', busy: false, redoing: false, last: 0 };
  var TH = {};                              /* key -> { sig, url } */
  var SIGS = typeof WeakMap === 'function' ? new WeakMap() : null;
  var LISTS = [];                           /* { el, mode: 'strip' | 'grid', scroller, bar, shown } */
  var STRIP = null, LIVE = null, RENAMING = '', D = null, ORIGIN = null, SEEN = '';

  /* ---------- Basics ---------- */
  function proj() { return C && C.S.project; }
  function pages() { var p = proj(); return p ? p.pages : []; }
  function keyOf(pg) {
    if (!pg) return '';
    if (!pg._k) Object.defineProperty(pg, '_k', { value: 'pg' + (++seq), configurable: true, writable: true });
    return pg._k;
  }
  function idxOf(k) { var ps = pages(); for (var i = 0; i < ps.length; i++) if (ps[i] && ps[i]._k === k) return i; return -1; }
  function active() { var p = proj(); return p ? Math.max(0, Math.min(p.activePage || 0, p.pages.length - 1)) : 0; }
  function activeKey() { return keyOf(pages()[active()]); }
  function sync() { if (proj()) C.syncProject(); }
  function esc(s) { return C.esc(String(s == null ? '' : s)); }
  function ic(n) { return C.ic(n); }
  function asc(a, b) { return a - b; }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function phone() { return C.isPhone(); }
  function mac() { return /Mac|iPhone|iPad/.test(navigator.platform || ''); }
  function kbd(k) { return (mac() ? '⌘' : 'Ctrl ') + k; }
  function reduced() { return C.reduced ? C.reduced() : false; }
  function announce(msg) { if (!LIVE) return; LIVE.textContent = ''; setTimeout(function () { if (LIVE) LIVE.textContent = msg; }, 30); }
  function nameOf(i) { var pg = pages()[i]; return 'Page ' + (i + 1) + (pg && pg.name ? ' (' + pg.name + ')' : ''); }

  /* ---------- Selection (page keys; the current page is marked on its own) ---------- */
  function cleanSel() {
    SEL.keys = SEL.keys.filter(function (k) { return idxOf(k) >= 0; });
    if (!SEL.keys.length) SEL.keys = [activeKey()];
    if (idxOf(SEL.anchor) < 0) SEL.anchor = SEL.keys[0];
    if (idxOf(SEL.focus) < 0) SEL.focus = activeKey();
  }
  function sortedSel() { cleanSel(); return SEL.keys.slice().sort(function (a, b) { return idxOf(a) - idxOf(b); }); }
  function selectOnly(k) { SEL.keys = [k]; SEL.anchor = k; SEL.focus = k; }
  function toggleSel(k) {
    cleanSel();
    var at = SEL.keys.indexOf(k);
    if (at >= 0 && SEL.keys.length > 1) SEL.keys.splice(at, 1); else if (at < 0) SEL.keys.push(k);
    SEL.anchor = k; SEL.focus = k;
  }
  function rangeSel(k) {
    cleanSel();
    var a = idxOf(SEL.anchor), b = idxOf(k);
    if (a < 0) a = b;
    var lo = Math.min(a, b), hi = Math.max(a, b), ps = pages();
    SEL.keys = [];
    for (var i = lo; i <= hi; i++) SEL.keys.push(keyOf(ps[i]));
    SEL.focus = k;
  }
  /* The pages a menu or key acts on: the selection when the page is part of it, else that page alone. */
  function targets(k) { cleanSel(); return SEL.keys.indexOf(k) >= 0 ? sortedSel() : [k]; }

  /* ---------- Undo: page operations interleave with the scene's own history ----------
     Each entry remembers how deep the scene's undo stack was when it happened; Undo takes the page entry once the scene has
     nothing newer. Entries find their pages by key, so a page changed or moved since is still the right one. */
  function depth() { var hh = C.scene._hist; return hh ? hh.undo.length : 0; }
  function push(e) {
    e.depth = depth();
    HIST.undo.push(e);
    if (HIST.undo.length > 100) HIST.undo.shift();
    HIST.redo.length = 0;
    histChanged();
    return e;
  }
  function histChanged() { HIST.last = depth(); C.onHistory({ canUndo: C.scene.canUndo(), canRedo: C.scene.canRedo() }); }
  function undoDue() { var t = HIST.undo[HIST.undo.length - 1]; return !!t && depth() <= t.depth; }
  function redoDue() { return HIST.redo.length > 0 && !C.scene.canRedo(); }
  function runEntry(e, which) {
    HIST.busy = true;
    var ok = false;
    try { ok = e[which]() !== false; } catch (err) { console.error(err); }
    HIST.busy = false;
    return ok;
  }
  function undo() {
    var e = HIST.undo.pop();
    if (!e) return false;
    if (runEntry(e, 'undo')) { HIST.redo.push(e); announce('Undid ' + e.label.toLowerCase()); }
    else C.toast('That page change can no longer be undone.');
    histChanged();
    return true;
  }
  function redo() {
    var e = HIST.redo.pop();
    if (!e) return false;
    if (runEntry(e, 'redo')) { e.depth = depth(); HIST.undo.push(e); announce('Redid ' + e.label.toLowerCase()); }
    histChanged();
    return true;
  }
  function wrapScene() {
    var sc = C.scene;
    if (sc.__lePages) return;
    sc.__lePages = true;
    var u0 = sc.undo, r0 = sc.redo;
    sc.undo = function () { if (!sc._crop && !sc._editing && undoDue()) { undo(); return; } return u0.apply(sc, arguments); };
    sc.redo = function () {
      if (!sc._crop && !sc._editing && redoDue()) { redo(); return; }
      HIST.redoing = true;
      try { return r0.apply(sc, arguments); } finally { HIST.redoing = false; }
    };
  }

  /* ---------- Structural primitives (every caller has synced the scene into the project first) ---------- */
  function removeKeys(keys) {
    var ps = pages(), out = [];
    keys.forEach(function (k) { var i = idxOf(k); if (i >= 0) out.push({ i: i, page: ps[i] }); });
    out.sort(function (a, b) { return a.i - b.i; });
    for (var j = out.length - 1; j >= 0; j--) ps.splice(out[j].i, 1);
    return out;
  }
  function insertPages(list) {
    var ps = pages();
    list.slice().sort(function (a, b) { return a.i - b.i; }).forEach(function (r) { ps.splice(Math.min(r.i, ps.length), 0, r.page); });
  }
  function orderKeys() { return pages().map(keyOf); }
  function applyOrder(keys) {
    var ps = pages(), byK = {}, out = [];
    ps.forEach(function (pg) { byK[keyOf(pg)] = pg; });
    keys.forEach(function (k) { if (byK[k]) { out.push(byK[k]); delete byK[k]; } });
    ps.forEach(function (pg) { if (byK[pg._k]) out.push(pg); });
    ps.length = 0;
    out.forEach(function (pg) { ps.push(pg); });
  }
  /* Make page k current. `shown` is the page the scene holds: when it is still k, only the index moves (no reload, so the
     canvas keeps its zoom and its own Undo); otherwise the page loads. */
  function land(k, shown) {
    var p = proj();
    if (!p || !p.pages.length) return;
    var i = idxOf(k);
    if (i < 0) i = Math.min(p.activePage || 0, p.pages.length - 1);
    if (p.pages[i]._k === shown) {
      p.activePage = i;
      C.renderFoot();
      if (C.paintChips) C.paintChips();
      refresh();
    } else C.loadPage(i);
    C.markDirty();
  }
  function remap(d) {
    var map = {};
    (d.layers || []).forEach(function (l) { map[l.id] = C.newId('l'); });
    (d.layers || []).forEach(function (l) { l.id = map[l.id]; if (l.groupId) l.groupId = map[l.groupId] || null; });
    return d;
  }

  /* ---------- Operations ---------- */
  function recordInsert(label, keys) {
    var removed = null;
    return push({
      label: label,
      undo: function () {
        sync();
        var shown = activeKey();
        removed = removeKeys(keys);
        if (!removed.length) return false;
        var ps = pages();
        land(idxOf(shown) >= 0 ? shown : keyOf(ps[Math.max(0, Math.min(removed[0].i - 1, ps.length - 1))]), shown);
        return true;
      },
      redo: function () {
        if (!removed) return false;
        sync();
        var shown = activeKey();
        insertPages(removed);
        land(keys[0], shown);
        return true;
      }
    });
  }
  function addBlank(after, label) {
    if (!proj()) return null;
    sync();
    var ps = pages(), shown = activeKey();
    after = Math.max(-1, Math.min(after, ps.length - 1));
    var ref = ps[Math.max(0, after)] || ps[0];
    var bg = ref && ref.background && ref.background.type === 'color' ? clone(ref.background) : { type: 'color', color: '#ffffff' };
    var pg = LE.project.blankPage(ref ? ref.width : 1080, ref ? ref.height : 1080, bg);
    var k = keyOf(pg);
    ps.splice(after + 1, 0, pg);
    selectOnly(k);
    land(k, shown);
    recordInsert(label || 'Add page', [k]);
    announce('Added page ' + (after + 2));
    return k;
  }
  function duplicate(keys) {
    if (!proj()) return;
    sync();
    var ps = pages(), shown = activeKey();
    var idx = keys.map(idxOf).filter(function (i) { return i >= 0; }).sort(asc);
    if (!idx.length) return;
    var made = [];
    for (var j = idx.length - 1; j >= 0; j--) {
      var d = remap(clone(ps[idx[j]]));
      delete d.id;   /* a page id names one page; the copy starts without one */
      var k = keyOf(d);
      ps.splice(idx[j] + 1, 0, d);
      made.unshift(k);
    }
    SEL.keys = made.slice(); SEL.anchor = made[0]; SEL.focus = made[0];
    land(made[0], shown);
    recordInsert(made.length > 1 ? 'Duplicate ' + made.length + ' pages' : 'Duplicate page', made);
    announce(made.length > 1 ? 'Duplicated ' + made.length + ' pages' : 'Duplicated page ' + (idx[0] + 1));
  }
  function del(keys, opts) {
    opts = opts || {};
    if (!proj()) return false;
    sync();
    var ps = pages();
    keys = keys.filter(function (k) { return idxOf(k) >= 0; });
    if (!keys.length) return false;
    if (keys.length >= ps.length) { C.toast(ps.length < 2 ? 'A design needs at least one page.' : 'A design needs at least one page: keep one of them.'); return false; }
    var shown = activeKey();
    var first = Math.min.apply(null, keys.map(idxOf));
    var removed = removeKeys(keys);
    var next = idxOf(shown) >= 0 ? shown : keyOf(ps[Math.min(first, ps.length - 1)]);
    selectOnly(next);
    land(next, shown);
    var entry = {
      label: keys.length > 1 ? 'Delete ' + keys.length + ' pages' : 'Delete page',
      undo: function () {
        sync();
        var sh = activeKey();
        insertPages(removed);
        SEL.keys = keys.slice(); SEL.anchor = keys[0]; SEL.focus = keys[0];
        land(keys.indexOf(shown) >= 0 ? shown : sh, sh);
        return true;
      },
      redo: function () {
        sync();
        var sh = activeKey();
        var again = removeKeys(keys);
        if (!again.length) return false;
        removed = again;
        var ps2 = pages();
        land(idxOf(sh) >= 0 ? sh : keyOf(ps2[Math.min(again[0].i, ps2.length - 1)]), sh);
        return true;
      }
    };
    push(entry);
    var msg = keys.length > 1 ? keys.length + ' pages deleted' : 'Page ' + (first + 1) + ' deleted';
    announce(msg);
    if (!opts.quiet) C.toast(msg, { action: { label: 'Undo', fn: function () { if (HIST.undo[HIST.undo.length - 1] === entry) { HIST.undo.pop(); if (runEntry(entry, 'undo')) HIST.redo.push(entry); histChanged(); } } } });
    return true;
  }
  /* Insert ready-made pages (another module's: le-studio-resizecopy.js) after index `after`, current and selected, as one
     undo step. Returns { keys, undo() } where undo() takes the step back only while it is still the newest page step. */
  function insertMade(list, after, label) {
    if (!proj() || !list || !list.length) return null;
    sync();
    var ps = pages(), shown = activeKey();
    after = Math.max(-1, Math.min(after == null ? active() : after, ps.length - 1));
    var keys = list.map(function (pg) { delete pg.id; return keyOf(pg); });
    Array.prototype.splice.apply(ps, [after + 1, 0].concat(list));
    SEL.keys = keys.slice(); SEL.anchor = keys[0]; SEL.focus = keys[0];
    land(keys[0], shown);
    var e = recordInsert(label || (list.length > 1 ? 'Add ' + list.length + ' pages' : 'Add page'), keys);
    announce(list.length > 1 ? 'Added ' + list.length + ' pages' : 'Added page ' + (after + 2));
    return { keys: keys, undo: function () {
      if (HIST.undo[HIST.undo.length - 1] !== e) return false;
      HIST.undo.pop();
      if (runEntry(e, 'undo')) HIST.redo.push(e);
      histChanged();
      return true;
    } };
  }
  /* Move `keys` (kept in their order) so they sit before the page now at index `to` (0..n; n is the end). */
  function moveTo(keys, to) {
    if (!proj()) return false;
    sync();
    var before = orderKeys();
    var moving = before.filter(function (k) { return keys.indexOf(k) >= 0; });
    if (!moving.length) return false;
    var rest = before.filter(function (k) { return keys.indexOf(k) < 0; });
    var at = before.slice(0, to).filter(function (k) { return keys.indexOf(k) < 0; }).length;
    var after = rest.slice(0, at).concat(moving, rest.slice(at));
    if (after.join() === before.join()) return false;
    var shown = activeKey();
    applyOrder(after);
    land(shown, shown);
    var lbl = moving.length > 1 ? 'Move ' + moving.length + ' pages' : 'Move page';
    push({
      label: lbl,
      undo: function () { sync(); var sh = activeKey(); applyOrder(before); land(sh, sh); return true; },
      redo: function () { sync(); var sh = activeKey(); applyOrder(after); land(sh, sh); return true; }
    });
    var ni = idxOf(moving[0]) + 1;
    announce((moving.length > 1 ? moving.length + ' pages moved to position ' : 'Page moved to position ') + ni + ' of ' + after.length);
    return true;
  }
  function moveBy(keys, delta) {
    var idx = keys.map(idxOf).filter(function (i) { return i >= 0; }).sort(asc), n = pages().length;
    if (!idx.length) return false;
    if (delta < 0) { if (idx[0] === 0) return false; return moveTo(keys, Math.max(0, idx[0] + delta)); }
    if (idx[idx.length - 1] >= n - 1) return false;
    return moveTo(keys, Math.min(n, idx[idx.length - 1] + 1 + delta));
  }
  function metaOf(pg) { return { name: pg.name || '', hidden: !!pg.hidden }; }
  function applyMeta(map) {
    Object.keys(map).forEach(function (k) {
      var i = idxOf(k);
      if (i < 0) return;
      var pg = pages()[i], m = map[k];
      if (m.name) pg.name = m.name; else delete pg.name;
      if (m.hidden) pg.hidden = true; else delete pg.hidden;
    });
    C.markDirty();
    refresh();
  }
  function setMeta(keys, fn, label) {
    if (!proj()) return;
    sync();
    var before = {}, after = {}, changed = false;
    keys.forEach(function (k) {
      var i = idxOf(k);
      if (i < 0) return;
      var pg = pages()[i];
      before[k] = metaOf(pg);
      var m = metaOf(pg);
      fn(m, i);
      after[k] = m;
      if (m.name !== before[k].name || m.hidden !== before[k].hidden) changed = true;
    });
    if (!changed) return;
    applyMeta(after);
    push({ label: label, undo: function () { sync(); applyMeta(before); return true; }, redo: function () { sync(); applyMeta(after); return true; } });
  }
  function setHidden(keys, on) {
    setMeta(keys, function (m) { m.hidden = on; }, (on ? 'Hide ' : 'Show ') + (keys.length > 1 ? keys.length + ' pages' : 'page'));
    var n = keys.length;
    C.toast(on ? (n > 1 ? n + ' pages hidden' : 'Page ' + (idxOf(keys[0]) + 1) + ' hidden') + ': left out of downloads of every page' : (n > 1 ? n + ' pages' : 'Page ' + (idxOf(keys[0]) + 1)) + ' shown again', { ms: 3200 });
  }
  function setName(k, v) {
    v = String(v || '').replace(/[<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 80);
    setMeta([k], function (m) { m.name = v; }, 'Rename page');
  }
  function go(k) {
    var i = idxOf(k);
    if (i < 0) return;
    if (i !== active()) C.switchPage(i);
  }
  function copyPicture(k) {
    var i = idxOf(k);
    if (i < 0) return;
    if (!navigator.clipboard || !navigator.clipboard.write || !window.ClipboardItem) { C.toast('This browser cannot copy pictures. Use Download instead.'); return; }
    sync();
    var pg = pages()[i];
    var scale = Math.min(1, C.maxScale ? C.maxScale() : 1, 4096 / Math.max(pg.width, pg.height));
    var blob = (i === active() ? C.scene.render(scale, { includeBackground: true }) : C.hiddenRender(pg, scale, {})).then(function (cv) { return LE.toBlob(cv, 'image/png'); });
    try {
      navigator.clipboard.write([new window.ClipboardItem({ 'image/png': blob })]).then(function () {
        C.toast('Copied page ' + (i + 1) + ' as a picture', { done: true });
      }, function (err) {
        C.toast('Could not copy: ' + (err && err.name === 'NotAllowedError' ? 'the browser blocked clipboard access' : 'this browser refused the picture') + '. Use Download instead.');
      });
    } catch (e) { C.toast('This browser cannot copy pictures. Use Download instead.'); }
  }
  function resizePage(k) { go(k); setTimeout(function () { C.cmd('resize'); }, 0); }
  function fromTemplate(after) {
    addBlank(after, 'Add page');
    C.openPanel('templates');
    C.toast('New page added: pick a template for it', { ms: 3200 });
  }
  function exportAll(fmt) {
    var n = C.exportPages ? C.exportPages().length : pages().length;
    C.toast(fmt === 'pdf' ? 'Building your PDF…' : 'Preparing ' + n + ' images…');
    C.exportImage({ format: fmt, pages: 'all', scale: Math.min(C.S.exportOpts.scale || 1, C.maxScale()) }).then(function (b) { if (b) C.toast('Downloaded ' + C.fmtBytes(b.size)); });
  }

  /* ---------- Thumbnails: one render at a time, cached by page content ---------- */
  var TQ = [], tBusy = false, pending = {};
  function sigOf(pg, live) {
    if (!live && SIGS && SIGS.has(pg)) return SIGS.get(pg);
    var json = JSON.stringify({ w: pg.width, h: pg.height, b: pg.background, l: pg.layers, c: pg.collage, v: pg.values });
    var s = LE.project && LE.project.fingerprint ? LE.project.fingerprint(json) : String(json.length);
    if (!live && SIGS) SIGS.set(pg, s);
    return s;
  }
  function want(k, sig, live) {
    if (TH[k] && TH[k].sig === sig) return;
    if (pending[k] === sig) return;
    pending[k] = sig;
    TQ = TQ.filter(function (j) { return j.k !== k; });
    TQ[live ? 'unshift' : 'push']({ k: k, sig: sig, live: live });
    pump();
  }
  function pump() {
    if (tBusy || !TQ.length || !C) return;
    var job = TQ.shift();
    var i = idxOf(job.k);
    if (i < 0) { delete pending[job.k]; pump(); return; }
    tBusy = true;
    var cur = i === active();
    var d = cur ? C.doc() : pages()[i];
    var sc = Math.min(1, 240 / Math.max(d.width, d.height));
    var r;
    try { r = cur ? C.scene.render(sc, { includeBackground: true }) : C.hiddenRender(d, sc, { small: true }); } catch (e) { r = Promise.reject(e); }
    Promise.resolve(r).then(function (cv) {
      var url = cv.toDataURL('image/jpeg', 0.82);
      try { cv.width = 1; cv.height = 1; } catch (e) {}
      TH[job.k] = { sig: job.sig, url: url };
      paintThumb(job.k);
    }).catch(function () {}).then(function () {
      if (pending[job.k] === job.sig) delete pending[job.k];
      tBusy = false;
      setTimeout(pump, 16);
    });
  }
  function paintThumb(k) {
    var t = TH[k];
    if (!t) return;
    LISTS.forEach(function (L) {
      var it = L.el.querySelector('[data-k="' + k + '"]');
      if (!it) return;
      var img = it.querySelector('.sxp-img');
      if (img && img.getAttribute('src') !== t.url) { img.src = t.url; img.hidden = false; }
      var sk = it.querySelector('.sxp-skel');
      if (sk) sk.remove();
    });
  }
  function queueThumbs() {
    var ps = pages(), a = active();
    if (!ps.length || !anyVisible()) return;
    var order = ps.map(function (x, i) { return i; }).sort(function (x, y) { return Math.abs(x - a) - Math.abs(y - a); });
    order.forEach(function (i) {
      var pg = ps[i], live = i === a;
      want(keyOf(pg), live ? sigOf(C.doc(), true) : sigOf(pg), live);
    });
  }
  function anyVisible() { return LISTS.some(function (L) { return L.el.isConnected && L.el.getClientRects().length; }); }

  /* ---------- Drawing ---------- */
  function itemHtml(i, mode) {
    var ps = pages(), pg = ps[i], k = keyOf(pg), cur = i === active(), on = SEL.keys.indexOf(k) >= 0;
    var t = TH[k], name = pg.name || '';
    var label = 'Page ' + (i + 1) + (name ? ', ' + name : '') + (cur ? ', current page' : '') + (pg.hidden ? ', hidden from downloads' : '');
    return '<li class="sxp-item' + (cur ? ' is-current' : '') + (on ? ' is-sel' : '') + (pg.hidden ? ' is-hidden' : '') + '" role="option" data-k="' + k + '" aria-selected="' + on + '"' + (cur ? ' aria-current="page"' : '') +
      ' tabindex="' + (SEL.focus === k ? 0 : -1) + '" aria-label="' + esc(label) + '">' +
      '<span class="sxp-thumb" style="aspect-ratio:' + pg.width + ' / ' + pg.height + '">' +
        '<img class="sxp-img" alt="" draggable="false"' + (t ? ' src="' + t.url + '"' : ' hidden') + '>' + (t ? '' : '<span class="sxp-skel skel"></span>') +
        (pg.hidden ? '<span class="sxp-hid" aria-hidden="true" title="Hidden from downloads">' + ic('eyeOff') + '</span>' : '') +
        '<span class="sxp-num" aria-hidden="true">' + (i + 1) + '</span>' +
      '</span>' +
      '<span class="sxp-meta" aria-hidden="true"><span class="sxp-name' + (name ? '' : ' is-empty') + '">' + esc(name || (mode === 'grid' ? 'Add a title' : '')) + '</span>' +
        (mode === 'grid' ? '<small class="sxp-size">' + pg.width + ' × ' + pg.height + '</small>' : '') + '</span>' +
      '<button type="button" class="sxp-more" tabindex="-1" aria-hidden="true" title="Page actions">' + ic('more') + '</button>' +
    '</li>';
  }
  function drawList(L) {
    if (!L.el.isConnected) return;
    var ae = document.activeElement;
    var hadFocus = !!(ae && L.el.contains(ae) && ae.classList.contains('sxp-item'));
    L.el.innerHTML = pages().map(function (pg, i) { return itemHtml(i, L.mode); }).join('');
    L.el.setAttribute('aria-label', 'Pages, ' + pages().length + ' in all');
    if (hadFocus) focusItem(L, SEL.focus);
    var a = activeKey();
    if (L.shown !== a) { L.shown = a; reveal(L, a); }
    if (L.bar) paintBar(L);
  }
  function paintSel() {
    cleanSel();
    LISTS.forEach(function (L) {
      [].forEach.call(L.el.querySelectorAll('.sxp-item'), function (it) {
        var k = it.getAttribute('data-k'), on = SEL.keys.indexOf(k) >= 0;
        it.classList.toggle('is-sel', on);
        it.setAttribute('aria-selected', String(on));
        it.tabIndex = SEL.focus === k ? 0 : -1;
      });
      if (L.bar) paintBar(L);
    });
  }
  function focusItem(L, k) {
    var it = L.el.querySelector('[data-k="' + k + '"]') || L.el.querySelector('.sxp-item');
    if (!it) return;
    try { it.focus({ preventScroll: true }); } catch (e) { it.focus(); }
    reveal(L, it.getAttribute('data-k'));
  }
  function reveal(L, k) {
    var it = L.el.querySelector('[data-k="' + k + '"]');
    var sc = L.scroller;
    if (!it || !sc || !sc.getClientRects().length) return;
    var sr = sc.getBoundingClientRect(), r = it.getBoundingClientRect(), pad = 12;
    var beh = reduced() ? 'auto' : 'smooth';
    if (L.mode === 'strip') {
      var dx = r.left < sr.left + pad ? r.left - sr.left - pad : r.right > sr.right - pad ? r.right - sr.right + pad : 0;
      if (dx) try { sc.scrollBy({ left: dx, behavior: beh }); } catch (e) { sc.scrollLeft += dx; }
    } else {
      var top = sr.top + (parseFloat(getComputedStyle(sc).scrollPaddingTop) || 0);
      var dy = r.top < top + pad ? r.top - top - pad : r.bottom > sr.bottom - pad ? r.bottom - sr.bottom + pad : 0;
      if (dy) try { sc.scrollBy({ top: dy, behavior: beh }); } catch (e) { sc.scrollTop += dy; }
    }
  }
  var rq = 0;
  function refresh() { if (rq) return; rq = requestAnimationFrame(function () { rq = 0; doRefresh(); }); }
  function doRefresh() {
    if (!C) return;
    LISTS = LISTS.filter(function (L) { return L.el.isConnected; });
    paintStrip();
    if (D && D.on) return;
    LISTS.forEach(function (L) { if (!RENAMING || !L.el.querySelector('.sxp-rename')) drawList(L); });
    queueThumbs();
  }

  /* ---------- The strip ---------- */
  function stripOn() {
    var p = proj();
    if (!p || !STRIP) return false;
    var n = p.pages.length, pref = C.lsGet(PREF, 'auto');
    if (phone()) return n > 1;
    /* once shown for a design it stays (deleting down to one page does not pull it from under the pointer) */
    var on = pref === 'on' || (pref !== 'off' && (n > 1 || SEEN === p.id));
    if (on) SEEN = p.id;
    return on;
  }
  function paintStrip() {
    if (!STRIP) return;
    var on = stripOn();
    STRIP.hidden = !on;
    C.S.stripOn = on;
    var root = document.getElementById('sx');
    if (root) root.classList.toggle('sxp-on', on);
    var fb = C.E.foot && C.E.foot.querySelector('[data-cmd="pages"]');
    if (fb) fb.setAttribute('aria-expanded', String(on && C.S.panel !== 'pages'));
    var add = STRIP.querySelector('.sxp-add');
    if (add) add.title = 'Add a blank page after page ' + (active() + 1);
  }
  function buildStrip() {
    if (STRIP || !C.E.main) return;
    STRIP = C.h('<div class="sxp-strip" id="sx-pages" role="region" aria-label="Pages" hidden>' +
      '<div class="sxp-scroll">' +
        '<ol class="sxp-list" role="listbox" aria-label="Pages" aria-multiselectable="true" aria-orientation="horizontal" data-pk-own-keys></ol>' +
        '<div class="sxp-addwrap">' +
          '<button type="button" class="sxp-add" aria-label="Add page">' + ic('plus') + '</button>' +
          '<button type="button" class="sxp-addmore" aria-label="More ways to add a page" aria-haspopup="menu" title="Blank, duplicate or from a template">' + ic('chev') + '</button>' +
        '</div>' +
      '</div>' +
      '<div class="sxp-tools">' +
        '<button type="button" class="sxp-tool sxp-present" data-cmd="present" aria-label="Present" title="Present: the pages full screen (' + (mac() ? '⌘⌥P' : 'Ctrl Alt P') + ')">' + ic('present') + '</button>' +
        '<button type="button" class="sxp-tool" data-act="grid" aria-label="Grid view" title="Grid view: every page">' + ic('grid') + '</button>' +
        '<button type="button" class="sxp-tool sxp-hide" data-act="hide" aria-label="Hide the page strip" title="Hide the page strip (the Page button below brings it back)">' + ic('chev') + '</button>' +
      '</div>' +
      '<div class="sr-only sxp-live" aria-live="polite"></div>' +
    '</div>');
    C.E.main.insertBefore(STRIP, C.E.foot || null);
    C.E.strip = STRIP;
    LIVE = STRIP.querySelector('.sxp-live');
    var L = { el: STRIP.querySelector('.sxp-list'), mode: 'strip', scroller: STRIP.querySelector('.sxp-scroll') };
    bindList(L);
    LISTS.push(L);
    STRIP.querySelector('.sxp-add').addEventListener('click', function () { addBlank(active()); });
    STRIP.querySelector('.sxp-addmore').addEventListener('click', function (e) { addMenu(e.currentTarget); });
    STRIP.querySelector('[data-act="grid"]').addEventListener('click', function () { C.openPanel('pages'); });
    STRIP.querySelector('[data-act="hide"]').addEventListener('click', function () {
      C.lsSet(PREF, 'off');
      refresh();
      var fb = C.E.foot && C.E.foot.querySelector('[data-cmd="pages"]');
      if (fb) setTimeout(function () { try { fb.focus(); } catch (e) {} }, 30);
      C.toast('Page strip hidden. The Page button brings it back.', { ms: 2600 });
    });
    /* the wheel scrolls the strip sideways */
    L.scroller.addEventListener('wheel', function (e) {
      if (Math.abs(e.deltaY) > Math.abs(e.deltaX) && !e.ctrlKey) { L.scroller.scrollLeft += e.deltaY; e.preventDefault(); }
    }, { passive: false });
  }
  function addMenu(anchor) {
    var a = active();
    LE.pk.popover(anchor, LE.pk.menu([
      { label: 'Blank page', icon: ic('plus'), onClick: function () { addBlank(a); } },
      { label: 'Duplicate page ' + (a + 1), icon: ic('copy'), kbd: kbd('D'), onClick: function () { duplicate([activeKey()]); } },
      { label: 'From a template…', icon: ic('design'), onClick: function () { fromTemplate(a); } }
    ]), { title: 'Add a page' });
  }

  /* ---------- One page's menu ---------- */
  function openMenu(k, anchor, L) {
    var i = idxOf(k);
    if (i < 0) return;
    cleanSel();
    if (SEL.keys.indexOf(k) < 0) { selectOnly(k); paintSel(); }
    ORIGIN = L || ORIGIN;
    var ks = targets(k), n = ks.length, one = n === 1, total = pages().length;
    var idx = ks.map(idxOf).sort(asc);
    var allHidden = ks.every(function (x) { return pages()[idxOf(x)].hidden; });
    var word = one ? 'page' : n + ' pages';
    var after = function (fn) { return function () { fn(); restoreFocus(); }; };
    var items = [
      one ? { label: 'Add page after', icon: ic('plus'), onClick: after(function () { addBlank(i); }) } : null,
      { label: one ? 'Duplicate' : 'Duplicate ' + word, icon: ic('copy'), kbd: kbd('D'), onClick: after(function () { duplicate(ks); }) },
      one ? { label: 'Copy as picture', icon: ic('clip'), onClick: function () { copyPicture(k); } } : null,
      one ? { label: 'Rename', icon: ic('text'), kbd: 'F2', onClick: function () { setTimeout(function () { rename(k, L); }, 0); } } : null,
      { label: (allHidden ? 'Show ' : 'Hide ') + word, icon: ic(allHidden ? 'eye' : 'eyeOff'), onClick: after(function () { setHidden(ks, !allHidden); }) },
      { sep: true },
      { label: 'Move left', icon: ic('back'), kbd: 'Alt ←', disabled: idx[0] === 0, onClick: after(function () { moveBy(ks, -1); }) },
      { label: 'Move right', icon: ic('right'), kbd: 'Alt →', disabled: idx[idx.length - 1] >= total - 1, onClick: after(function () { moveBy(ks, 1); }) },
      one ? { label: 'Change size of this page…', icon: ic('resize'), onClick: function () { resizePage(k); } } : null,
      { sep: true },
      { label: one ? 'Delete page' : 'Delete ' + word, icon: ic('trash'), kbd: 'Del', danger: true, disabled: n >= total, onClick: after(function () { del(ks); }) }
    ].filter(Boolean);
    LE.pk.popover(anchor, LE.pk.menu(items), { title: one ? nameOf(i) + ' actions' : n + ' pages actions' });
  }
  function restoreFocus() {
    var L = ORIGIN && ORIGIN.el.isConnected ? ORIGIN : null;
    if (!L) return;
    setTimeout(function () { doRefresh(); focusItem(L, SEL.focus); }, 0);
  }

  /* ---------- Rename in place ---------- */
  function rename(k, L) {
    L = L && L.el.isConnected && L.el.getClientRects().length ? L : LISTS.filter(function (x) { return x.el.isConnected && x.el.getClientRects().length; }).pop();
    if (!L) return;
    drawList(L);
    var it = L.el.querySelector('[data-k="' + k + '"]');
    if (!it) return;
    var i = idxOf(k), pg = pages()[i];
    RENAMING = k;
    it.classList.add('is-renaming');
    var meta = it.querySelector('.sxp-meta');
    var inp = C.h('<input class="sxp-rename" type="text" maxlength="80" enterkeyhint="done" autocomplete="off" spellcheck="false" aria-label="Title of page ' + (i + 1) + '" placeholder="Page ' + (i + 1) + '">');
    inp.value = pg.name || '';
    meta.removeAttribute('aria-hidden');
    meta.innerHTML = '';
    meta.appendChild(inp);
    var done = false;
    function finish(keep) {
      if (done) return;
      done = true;
      RENAMING = '';
      var v = inp.value;
      if (keep) setName(k, v);
      SEL.focus = k;
      doRefresh();
      focusItem(L, k);
    }
    inp.addEventListener('keydown', function (e) {
      e.stopPropagation();
      if (e.key === 'Enter') { e.preventDefault(); finish(true); }
      else if (e.key === 'Escape') { e.preventDefault(); finish(false); }
    });
    inp.addEventListener('blur', function () { finish(true); });
    ['pointerdown', 'click', 'dblclick'].forEach(function (t) { inp.addEventListener(t, function (e) { e.stopPropagation(); }); });
    setTimeout(function () { try { inp.focus(); inp.select(); } catch (e) {} }, 0);
  }

  /* ---------- Pointer and keys on a list ---------- */
  function itemOf(e) { var it = e.target.closest && e.target.closest('.sxp-item'); return it && it.getAttribute('data-k') ? it : null; }
  function bindList(L) {
    var el = L.el;
    el.addEventListener('click', function (e) {
      if (e.target.closest('.sxp-rename')) return;
      var it = itemOf(e);
      if (!it) return;
      var k = it.getAttribute('data-k');
      if (L.suppress) { L.suppress = false; return; }
      if (e.target.closest('.sxp-more')) { e.stopPropagation(); openMenu(k, e.target.closest('.sxp-more'), L); return; }
      ORIGIN = L;
      if (e.shiftKey) { rangeSel(k); paintSel(); return; }
      if (e.ctrlKey || e.metaKey) { toggleSel(k); paintSel(); return; }
      selectOnly(k);
      paintSel();
      go(k);
      if (L.mode === 'grid' && phone()) setTimeout(function () { C.closePanel(); }, 120);   /* the sheet steps aside to show the page */
    });
    el.addEventListener('dblclick', function (e) {
      var it = itemOf(e);
      if (!it || e.target.closest('.sxp-more') || e.target.closest('.sxp-rename')) return;
      if (e.target.closest('.sxp-meta') || L.mode === 'strip') rename(it.getAttribute('data-k'), L);
    });
    el.addEventListener('contextmenu', function (e) {
      var it = itemOf(e);
      if (!it) return;
      e.preventDefault();
      if (D && D.type !== 'mouse') return;   /* a long press opens the menu on release */
      openMenu(it.getAttribute('data-k'), it, L);
    });
    el.addEventListener('focusin', function (e) {
      var it = itemOf(e);
      if (!it) return;
      ORIGIN = L;
      var k = it.getAttribute('data-k');
      if (SEL.focus !== k) { SEL.focus = k; [].forEach.call(el.querySelectorAll('.sxp-item'), function (n) { n.tabIndex = n === it ? 0 : -1; }); }
    });
    el.addEventListener('keydown', function (e) { onKey(e, L); });
    el.addEventListener('pointerdown', function (e) { onDown(e, L); });
    el.addEventListener('touchmove', function (e) { if (D && (D.armed || D.on)) e.preventDefault(); }, { passive: false });
  }
  function columns(L) {
    var items = L.el.querySelectorAll('.sxp-item');
    if (L.mode !== 'grid' || items.length < 2) return items.length || 1;
    var top = items[0].offsetTop, n = 0;
    for (var i = 0; i < items.length && items[i].offsetTop === top; i++) n++;
    return Math.max(1, n);
  }
  function onKey(e, L) {
    if (e.target.closest('.sxp-rename')) return;
    var it = itemOf(e);
    if (!it) return;
    var k = it.getAttribute('data-k'), i = idxOf(k), n = pages().length, mod = e.ctrlKey || e.metaKey, key = e.key;
    if (i < 0) return;
    var grid = L.mode === 'grid', cols = columns(L), step = null;
    if (key === 'ArrowLeft') step = -1;
    else if (key === 'ArrowRight') step = 1;
    else if (key === 'ArrowUp') step = grid ? -cols : -1;
    else if (key === 'ArrowDown') step = grid ? cols : 1;
    ORIGIN = L;
    if (step !== null && e.altKey && !mod) {
      var ks = targets(k);
      if (moveBy(ks, step)) { SEL.focus = k; doRefresh(); focusItem(L, k); }
    } else if ((step !== null || key === 'Home' || key === 'End') && !e.altKey) {
      var j = key === 'Home' ? 0 : key === 'End' ? n - 1 : Math.max(0, Math.min(n - 1, i + step));
      var kj = keyOf(pages()[j]);
      if (e.shiftKey) rangeSel(kj);
      else if (mod) SEL.focus = kj;
      else selectOnly(kj);
      SEL.focus = kj;
      paintSel();
      focusItem(L, kj);
    } else if (key === 'Enter') { selectOnly(k); paintSel(); go(k); if (grid && phone()) C.closePanel(); }
    else if (key === ' ' || key === 'Spacebar') { if (mod) toggleSel(k); else if (e.shiftKey) rangeSel(k); else selectOnly(k); paintSel(); }
    else if ((key === 'Delete' || key === 'Backspace') && !mod && !e.altKey) { if (del(targets(k))) { doRefresh(); focusItem(L, SEL.focus); } }
    else if (mod && !e.altKey && (key === 'd' || key === 'D')) { duplicate(targets(k)); doRefresh(); focusItem(L, SEL.focus); }
    else if (mod && !e.altKey && (key === 'a' || key === 'A')) { SEL.keys = orderKeys(); SEL.anchor = SEL.keys[0]; paintSel(); }
    else if (key === 'F2') rename(k, L);
    else if ((e.shiftKey && key === 'F10') || key === 'ContextMenu') openMenu(k, it, L);
    else if (key === 'Escape' && SEL.keys.length > 1) { selectOnly(k); paintSel(); }
    else return;   /* Ctrl+Z, Tab and the rest go on to the studio */
    e.preventDefault();
    e.stopPropagation();
  }

  /* Drag: a mouse drags after 5 px; a finger after a long press (a press without moving opens the menu instead). */
  function onDown(e, L) {
    var it = itemOf(e);
    if (!it || e.button > 0 || e.target.closest('.sxp-more') || e.target.closest('.sxp-rename')) return;
    endDrag(true);
    var k = it.getAttribute('data-k');
    D = { L: L, k: k, it: it, x: e.clientX, y: e.clientY, id: e.pointerId, type: e.pointerType || 'mouse', on: false, armed: false, lp: 0 };
    if (D.type !== 'mouse') {
      D.lp = setTimeout(function () {
        if (!D || D.k !== k) return;
        D.armed = true;
        it.classList.add('is-lift');
        try { if (navigator.vibrate) navigator.vibrate(8); } catch (er) {}
      }, 380);
    }
    window.addEventListener('pointermove', onMove, true);
    window.addEventListener('pointerup', onUp, true);
    window.addEventListener('pointercancel', onCancel, true);
    window.addEventListener('keydown', onDragKey, true);
  }
  function onMove(e) {
    if (!D || e.pointerId !== D.id) return;
    var dist = Math.hypot(e.clientX - D.x, e.clientY - D.y);
    if (!D.on) {
      if (D.type === 'mouse') { if (dist > 5) startDrag(); }
      else if (D.armed) { if (dist > 4) startDrag(); }
      else if (dist > 8) { endDrag(true); return; }   /* a swipe: the list scrolls */
    }
    if (!D || !D.on) return;
    e.preventDefault();
    D.px = e.clientX; D.py = e.clientY;
    trackDrag();
  }
  function startDrag() {
    var k = D.k;
    cleanSel();
    if (SEL.keys.indexOf(k) < 0) { selectOnly(k); paintSel(); }
    D.keys = sortedSel();
    D.on = true;
    D.L.el.classList.add('is-dragging');
    D.keys.forEach(function (x) { var n = D.L.el.querySelector('[data-k="' + x + '"]'); if (n) n.classList.add('is-drag'); });
    var img = D.it.querySelector('.sxp-img');
    D.ghost = C.h('<div class="sxp-ghost" aria-hidden="true">' + (img && img.src ? '<img alt="" src="' + img.src + '">' : '<span class="sxp-ghost-blank"></span>') + (D.keys.length > 1 ? '<b>' + D.keys.length + '</b>' : '') + '</div>');
    D.line = C.h('<div class="sxp-dropline" aria-hidden="true"></div>');
    document.body.appendChild(D.ghost);
    document.body.appendChild(D.line);
    document.documentElement.classList.add('sxp-grabbing');
    try { D.it.setPointerCapture(D.id); } catch (er) {}
    (function loop() {
      if (!D || !D.on) return;
      var sc = D.L.scroller, r = sc.getBoundingClientRect(), edge = 36, v = 0;
      if (D.L.mode === 'strip') { if (D.px < r.left + edge) v = -14; else if (D.px > r.right - edge) v = 14; if (v) { sc.scrollLeft += v; trackDrag(); } }
      else { if (D.py < r.top + edge) v = -14; else if (D.py > r.bottom - edge) v = 14; if (v) { sc.scrollTop += v; trackDrag(); } }
      D.raf = requestAnimationFrame(loop);
    })();
  }
  function dropIndex(L, x, y) {
    var items = L.el.querySelectorAll('.sxp-item');
    for (var i = 0; i < items.length; i++) {
      var r = items[i].getBoundingClientRect();
      if (L.mode === 'strip') { if (x < r.left + r.width / 2) return i; }
      else if (y < r.top || (y < r.bottom && x < r.left + r.width / 2)) return i;
    }
    return items.length;
  }
  function trackDrag() {
    if (!D || !D.on || D.px == null) return;
    D.ghost.style.transform = 'translate(' + Math.round(D.px + 12) + 'px,' + Math.round(D.py + 12) + 'px)';
    var to = dropIndex(D.L, D.px, D.py);
    D.to = to;
    var items = D.L.el.querySelectorAll('.sxp-item');
    var ref = items[Math.min(to, items.length - 1)];
    if (!ref) return;
    var r = ref.getBoundingClientRect(), x = to < items.length ? r.left - 5 : r.right + 4;
    D.line.style.cssText = 'left:' + Math.round(x) + 'px;top:' + Math.round(r.top) + 'px;height:' + Math.round(r.height) + 'px';
  }
  function onUp(e) {
    if (!D || e.pointerId !== D.id) return;
    var d = D;
    if (d.on) {
      var to = d.to == null ? dropIndex(d.L, e.clientX, e.clientY) : d.to;
      d.L.suppress = true;
      setTimeout(function () { d.L.suppress = false; }, 350);
      endDrag(false);
      ORIGIN = d.L;
      if (moveTo(d.keys, to)) { SEL.focus = d.k; }
      doRefresh();
      return;
    }
    if (d.armed) {
      d.L.suppress = true;
      setTimeout(function () { d.L.suppress = false; }, 350);
      endDrag(false);
      openMenu(d.k, d.it.isConnected ? d.it : d.L.el, d.L);
      return;
    }
    endDrag(false);
  }
  function onCancel(e) { if (D && e.pointerId === D.id) endDrag(true); }
  function onDragKey(e) { if (D && D.on && e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); D.L.suppress = true; setTimeout(function () { if (D) D.L.suppress = false; }, 350); endDrag(true); doRefresh(); } }
  function endDrag() {
    window.removeEventListener('pointermove', onMove, true);
    window.removeEventListener('pointerup', onUp, true);
    window.removeEventListener('pointercancel', onCancel, true);
    window.removeEventListener('keydown', onDragKey, true);
    if (!D) return;
    clearTimeout(D.lp);
    cancelAnimationFrame(D.raf);
    if (D.ghost) D.ghost.remove();
    if (D.line) D.line.remove();
    if (D.it) D.it.classList.remove('is-lift');
    D.L.el.classList.remove('is-dragging');
    [].forEach.call(D.L.el.querySelectorAll('.is-drag'), function (n) { n.classList.remove('is-drag'); });
    document.documentElement.classList.remove('sxp-grabbing');
    D = null;
  }

  /* ---------- The Pages panel: the grid view (the phone's bottom sheet) ---------- */
  function paintBar(L) {
    var bar = L.bar;
    cleanSel();
    var n = SEL.keys.length, total = pages().length;
    var key = n + '/' + total + '/' + SEL.keys.map(function (x) { var pg = pages()[idxOf(x)]; return x + (pg && pg.hidden ? 'h' : ''); }).join();
    if (bar._key === key) return;
    bar._key = key;
    bar.innerHTML = '';
    bar.classList.toggle('is-multi', n > 1);
    if (n > 1) {
      var ks = sortedSel();
      var hid = ks.every(function (x) { return pages()[idxOf(x)].hidden; });
      bar.appendChild(C.h('<span class="sxp-count" role="status">' + n + ' selected</span>'));
      [['copy', 'Duplicate', function () { duplicate(sortedSel()); }],
       [hid ? 'eye' : 'eyeOff', hid ? 'Show' : 'Hide', function () { setHidden(sortedSel(), !hid); }],
       ['trash', 'Delete', function () { del(sortedSel()); }, n >= total],
       ['x', 'Clear', function () { selectOnly(activeKey()); paintSel(); }]].forEach(function (a) {
        var lbl = a[1] + (a[0] === 'x' ? ' selection' : ' ' + n + ' pages');
        var b = C.h('<button type="button" class="sxp-barbtn' + (a[0] === 'trash' ? ' is-danger' : '') + '"' + (a[3] ? ' disabled' : '') + ' aria-label="' + lbl + '" title="' + lbl + '">' + ic(a[0]) + '<span>' + a[1] + '</span></button>');
        b.addEventListener('click', a[2]);
        bar.appendChild(b);
      });
    } else {
      var add = C.h('<button type="button" class="sxp-barbtn sxp-baradd">' + ic('plus') + '<span>Add page</span></button>');
      add.addEventListener('click', function () { addBlank(active()); });
      var more = C.h('<button type="button" class="sxp-barbtn" aria-label="More ways to add a page" title="More ways to add a page" aria-haspopup="menu">' + ic('chev') + '<span>More</span></button>');
      more.addEventListener('click', function (e) { addMenu(e.currentTarget); });
      var dup = C.h('<button type="button" class="sxp-barbtn">' + ic('copy') + '<span>Duplicate</span></button>');
      dup.addEventListener('click', function () { duplicate([activeKey()]); });
      var show = C.h('<button type="button" class="sxp-barbtn sxp-present" data-cmd="present" title="Show the pages full screen (' + (mac() ? '⌘⌥P' : 'Ctrl Alt P') + ')">' + ic('present') + '<span>Present</span></button>');
      /* More (other ways to add a page) goes last, after the everyday actions. */
      bar.appendChild(add); bar.appendChild(dup); bar.appendChild(show); bar.appendChild(more);
      bar.appendChild(C.h('<span class="sxp-count">' + total + ' page' + (total === 1 ? '' : 's') + '</span>'));
    }
  }
  P.pages = {
    title: 'Pages', eyebrow: 'Add, reorder and download every page', doc: false,
    render: function (c, body) {
      init(c);
      if (P._u && P._u.needProject && P._u.needProject(c, body)) return;
      sync();
      cleanSel();
      var st = LE.pk && LE.pk.sticky ? LE.pk.sticky(body) : body;
      var bar = c.h('<div class="sxp-bar" role="toolbar" aria-label="Page actions"></div>');
      st.appendChild(bar);
      var list = c.h('<ol class="sxp-list sxp-gridlist" role="listbox" aria-label="Pages" aria-multiselectable="true" data-pk-own-keys></ol>');
      body.appendChild(list);
      body.appendChild(c.h('<p class="sx-note is-muted sxp-hint">' + esc(c.say ? c.say('Click a page to open it. Shift or Ctrl picks several. Drag, or Alt + arrows, to reorder. Right-click for more.', 'Tap a page to open it. Long-press for more, or long-press and drag to reorder.') : '') + ' Hidden pages are left out of downloads of every page.</p>'));
      var L = { el: list, mode: 'grid', scroller: body, bar: bar };
      LISTS = LISTS.filter(function (x) { return x.mode !== 'grid' || x.el.isConnected; });
      LISTS.push(L);
      bindList(L);
      drawList(L);
      if (LE.pk && LE.pk.footer) LE.pk.footer(body, { label: 'Download all as PDF', icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 4v11M7.5 10.5L12 15l4.5-4.5"/><path d="M5 20h14"/></svg>', onClick: function () { exportAll('pdf'); } }, { label: 'PNGs (ZIP)', onClick: function () { exportAll('png'); } });
      paintStrip();
      queueThumbs();
      setTimeout(function () { reveal(L, activeKey()); }, 60);
    }
  };

  /* ---------- Commands, hooks, start ---------- */
  CMDS.pages = function (c, arg) {
    init(c);
    c.closePop();
    if (c.isPhone() || arg === 'grid') { c.openPanel('pages'); return; }
    if (c.S.panel === 'pages') { c.closePanel(); C.lsSet(PREF, 'on'); refresh(); return; }
    var on = stripOn();
    C.lsSet(PREF, on ? 'off' : 'on');
    doRefresh();
    if (!on) { var L = LISTS[0]; if (L) setTimeout(function () { focusItem(L, activeKey()); }, 40); }
  };
  function init(c) {
    if (C === c && STRIP) return;
    C = c;
    wrapScene();
    c.S.pageHist = { canUndo: function () { return HIST.undo.length > 0; }, canRedo: function () { return HIST.redo.length > 0; } };
    /* The studio's own entry points (toolbar, menus, other modules) get the undoable versions. */
    c.addPage = function (dup) { if (!proj()) return; if (dup) duplicate([activeKey()]); else addBlank(active()); };
    c.deletePage = function (i) {
      var ps = pages();
      if (ps.length < 2) { c.toast('A design needs at least one page.'); return; }
      del([keyOf(ps[Math.max(0, Math.min(i, ps.length - 1))])], { quiet: true });
    };
    c.pages = api;
    if (proj() && !HIST.pid) HIST.pid = proj().id;
    buildStrip();
    histChanged();
    refresh();
  }
  hook('init', init);
  hook('page', function (c) {
    if (!C) init(c);
    var p = proj();
    if (!p) return;
    if (HIST.pid !== p.id) { HIST.pid = p.id; HIST.undo = []; HIST.redo = []; TH = {}; TQ = []; pending = {}; SEL = { keys: [], anchor: '', focus: '' }; histChanged(); }
    cleanSel();
    if (SEL.keys.length <= 1) selectOnly(activeKey());
    refresh();
  });
  /* The live thumbnail of the current page follows edits (after a pause). */
  var liveT = 0;
  hook('change', function () {
    if (!C || !proj()) return;
    /* Whether a page list is on screen is asked after the pause, not on every edit: it forces a layout, which a slider drag feels. */
    clearTimeout(liveT);
    liveT = setTimeout(function () { if (!proj() || !anyVisible()) return; want(activeKey(), sigOf(C.doc(), true), true); }, 600);
  });
  /* A new edit on the canvas ends the chance to redo a page change (as any new step does). */
  hook('history', function () {
    if (!C) return;
    var d = depth();
    if (d > HIST.last && !HIST.busy && !HIST.redoing && HIST.redo.length) HIST.redo.length = 0;
    HIST.last = d;
  });
  hook('resize', function () { refresh(); });
  window.addEventListener('resize', function () { if (C) refresh(); });

  /* For tests and other modules: the same operations the strip uses, by page index. */
  var api = {
    state: function () {
      cleanSel();
      return { pages: pages().map(function (pg, i) { return { i: i, name: pg.name || '', hidden: !!pg.hidden, w: pg.width, h: pg.height }; }), active: active(),
        selected: sortedSel().map(idxOf), strip: stripOn(), undo: HIST.undo.map(function (e) { return e.label; }), redo: HIST.redo.map(function (e) { return e.label; }) };
    },
    select: function (list) { var ps = pages(); SEL.keys = (list || []).map(function (i) { return keyOf(ps[i]); }).filter(Boolean); SEL.anchor = SEL.keys[0] || ''; SEL.focus = SEL.keys[0] || ''; paintSel(); },
    add: function (after) { return addBlank(after == null ? active() : after); },
    insert: function (list, after, label) { return insertMade(list, after, label); },
    duplicate: function (list) { duplicate((list || [active()]).map(function (i) { return keyOf(pages()[i]); })); },
    remove: function (list) { return del((list || [active()]).map(function (i) { return keyOf(pages()[i]); })); },
    move: function (list, to) { return moveTo(list.map(function (i) { return keyOf(pages()[i]); }), to); },
    rename: function (i, name) { setName(keyOf(pages()[i]), name); },
    hide: function (list, on) { setHidden(list.map(function (i) { return keyOf(pages()[i]); }), on !== false); },
    undo: undo, redo: redo, refresh: doRefresh,
    /* A page's thumbnail picture (a data URL) when one is made already, else null (Present's All pages reuses them). */
    thumb: function (i) { var pg = pages()[i], t = pg && TH[keyOf(pg)]; return t && t.url ? t.url : null; },
    forget: function () { HIST.undo = []; HIST.redo = []; histChanged(); }
  };
})();
