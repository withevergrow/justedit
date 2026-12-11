/* JustEdit PDF Studio: find in the document and the settings popover (top bar). Deferred (docs/LOADING.md):
   le-pdf-studio-lazy.js loads it at the first Find (button, Ctrl+F) or settings tap, or when idle after a document opens.
   Moved out of le-pdf-studio-panels.js unchanged, to keep the first load inside its budget. */
(function (global) {
  'use strict';

  var LE = global.LE = global.LE || {};
  var PS = global.PS;
  if (!PS || !PS.S || !PS.geom) return;
  var d = document;
  var S = PS.S;
  var $ = PS.$, $$ = PS.$$, el = PS.el, say = PS.say, clamp = PS.clamp;
  var btn = PS.ui.btn;
  var rotateBox = PS.geom.rotateBox, baseSize = PS.geom.baseSize, pct = PS.geom.pct;

  /* ---------- find ---------- */

  var F = { q: '', hits: [], idx: -1, cache: {}, token: 0 };
  PS.overlays.find = function (slot, ref) {
    var mine = F.hits.filter(function (h) { return h.uid === ref.uid; });
    var key = F.q + '|' + F.idx + '|' + mine.length + '|' + ref.rotation;
    if (slot._key === key) return;
    slot._key = key;
    slot.innerHTML = '';
    if (!mine.length) return;
    var size = PS.refSize(ref), base = baseSize(ref);
    mine.forEach(function (h) {
      var b = rotateBox(h.box, ref, base);
      var m = el('i', 'pv-hit' + (F.hits[F.idx] === h ? ' is-current' : ''));
      m.setAttribute('style', pct({ x: b.x - 1, y: b.y - 1, w: b.w + 2, h: b.h + 2 }, size));
      slot.appendChild(m);
    });
  };
  function textOf(ref) {
    var k = ref.docId + ':' + ref.pageIndex;
    if (F.cache[k]) return Promise.resolve(F.cache[k]);
    return S.docs[ref.docId].text(ref.pageIndex).then(function (t) { F.cache[k] = t; return t; });
  }
  async function runFind(q) {
    var tok = ++F.token;
    F.q = q;
    F.hits = [];
    F.idx = -1;
    var count = $('#ps-find-count');
    if (!q) { count.textContent = ''; PS.refreshOverlays(); return; }
    var low = q.toLowerCase();
    count.textContent = 'Searching…';
    var order = S.pages.map(function (r, i) { return i; });
    order = order.slice(S.current).concat(order.slice(0, S.current));
    var found = [];
    for (var n = 0; n < order.length; n++) {
      var ref = S.pages[order[n]];
      if (!ref.docId || !S.docs[ref.docId]) continue;
      var t;
      try { t = await textOf(ref); } catch (e) { continue; }
      if (tok !== F.token) return;
      t.items.forEach(function (it) {
        var s = it.str.toLowerCase();
        var from = 0, at;
        while ((at = s.indexOf(low, from)) >= 0) {
          var len = it.str.length || 1;
          found.push({ uid: ref.uid, page: order[n], box: { x: it.x + it.w * at / len, y: it.y, w: Math.max(2, it.w * low.length / len), h: it.h } });
          from = at + low.length;
        }
      });
      if (n % 3 === 2) { F.hits = found.slice().sort(byPage); count.textContent = found.length + ' found…'; await PS.frame(); }
    }
    if (tok !== F.token) return;
    F.hits = found.sort(byPage);
    count.textContent = F.hits.length ? '' : 'No matches';
    if (F.hits.length) {
      for (var j = 0; j < F.hits.length; j++) if (F.hits[j].page >= S.current) { F.idx = j; break; }
      if (F.idx < 0) F.idx = 0;
      showHit();
    }
    PS.refreshOverlays();
  }
  function byPage(a, b) { return a.page - b.page || a.box.y - b.box.y || a.box.x - b.box.x; }
  function showHit() {
    var h = F.hits[F.idx];
    if (!h) return;
    $('#ps-find-count').textContent = (F.idx + 1) + ' of ' + F.hits.length;
    var i = PS.refIndex(h.uid);
    if (i < 0) return;
    var p = PS.pageEls[h.uid];
    var ref = S.pages[i];
    var b = rotateBox(h.box, ref, baseSize(ref));
    var v = PS.E.viewer;
    if (p) {
      var y = p.offsetTop + b.y * S.zoom - v.clientHeight * 0.35;
      v.scrollTo({ top: Math.max(0, y), behavior: 'auto' });
      var x = p.offsetLeft + b.x * S.zoom - v.clientWidth / 2;
      if (v.scrollWidth > v.clientWidth) v.scrollLeft = Math.max(0, x);
    }
    PS.refreshOverlays();
  }
  function stepFind(dir) {
    if (!F.hits.length) return;
    F.idx = (F.idx + dir + F.hits.length) % F.hits.length;
    showHit();
  }
  PS.openFind = function () {
    var bar = $('#ps-find');
    bar.hidden = false;
    d.body.classList.add('ps-finding');
    var i = $('#ps-find-input');
    i.focus();
    i.select();
  };
  PS.closeFind = function () {
    var bar = $('#ps-find');
    if (bar.hidden) return false;
    bar.hidden = true;
    d.body.classList.remove('ps-finding');
    F.q = '';
    F.hits = [];
    PS.refreshOverlays();
    return true;
  };
  function bindFind() {
    var i = $('#ps-find-input');
    var t = 0;
    i.addEventListener('input', function () { clearTimeout(t); t = setTimeout(function () { runFind(i.value.trim()); }, 220); });
    i.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); if (F.q !== i.value.trim()) runFind(i.value.trim()); else stepFind(e.shiftKey ? -1 : 1); }
      if (e.key === 'Escape') { e.preventDefault(); PS.closeFind(); }
    });
    $('#ps-find').addEventListener('click', function (e) {
      var b = e.target.closest('[data-find]');
      if (!b) return;
      var a = b.getAttribute('data-find');
      if (a === 'next') stepFind(1);
      else if (a === 'prev') stepFind(-1);
      else PS.closeFind();
    });
  }

  /* ---------- settings ---------- */

  PS.openSettings = function (anchor) {
    var pop = $('#ps-settings');
    if (!pop.hidden) { pop.hidden = true; return; }
    pop.innerHTML = '';
    pop.appendChild(el('h3', 'ps-sec-title', 'Performance'));
    var mode = LE.perf ? LE.perf.mode() : 'auto';
    var opts = [['auto', 'Auto', 'Matches this device'], ['quality', 'Best quality', 'Sharpest pages, more memory'], ['saver', 'Battery saver', 'Lighter rendering for older phones']];
    opts.forEach(function (o) {
      var b = btn('ps-opt', '<strong>' + o[1] + '</strong><small>' + o[2] + '</small>', { role: 'radio', 'aria-checked': String(mode === o[0]) });
      b.addEventListener('click', function () {
        LE.perf.set(o[0]);
        $$('.ps-opt', pop).forEach(function (x) { x.setAttribute('aria-checked', String(x === b)); });
        Object.keys(PS.pageEls).forEach(function (k) { PS.pageEls[k]._scale = 0.0001; });
        PS.scheduleRender();
        say(o[1] + ' on');
      });
      pop.appendChild(b);
    });
    pop.appendChild(el('h3', 'ps-sec-title', 'Appearance'));
    var theme = btn('ps-opt', '<strong>Switch light / dark</strong><small>Pages stay white so colors stay true</small>', { 'data-theme-toggle': '' });
    pop.appendChild(theme);
    if (LE.appearance) {
      var more = btn('ps-opt', '<strong>Theme and mode…</strong><small>Clear, Lapis, Graphite, Paper or Contrast · light, dark or auto</small>', { 'data-ps-appearance': '' });
      more.addEventListener('click', function () { pop.hidden = true; LE.appearance.open(); });
      pop.appendChild(more);
    }
    /* Business profile (le-profile.js; the loader map opens it for [data-le-profile-open]). */
    pop.appendChild(el('h3', 'ps-sec-title', 'Your business'));
    if (LE.modules && LE.modules.has && LE.modules.has('profile')) {
      /* The profile switcher chip (LE.profile.mountSwitcher): which business Documents fill in for. */
      var swh = el('div', 'ps-opt-sw', '');
      swh.style.cssText = 'display:flex;padding:4px 8px 6px;min-width:0';
      pop.appendChild(swh);
      LE.modules.need('profile').then(function () { if (LE.profile.mountSwitcher) LE.profile.mountSwitcher(swh, { where: 'pdf' }); }).catch(function () {});
    }
    pop.appendChild(btn('ps-opt', '<strong>Business profile…</strong><small>Name, logo, colours, address, tax numbers, bank · on this device</small>', { 'data-le-profile-open': '', 'data-le-help': 'profile-open' }));
    /* The first-run welcome (le-welcome.js), on request. */
    if (global.LEWelcome) {
      pop.appendChild(el('h3', 'ps-sec-title', 'Help'));
      var wel = btn('ps-opt', '<strong>Show the welcome again</strong><small>Where files go and how to use it offline</small>', { 'data-ps-welcome': '' });
      wel.addEventListener('click', function () { pop.hidden = true; global.LEWelcome.open({ from: 'menu' }); });
      pop.appendChild(wel);
    }
    pop.hidden = false;
    var r = anchor.getBoundingClientRect();
    pop.style.top = Math.max(8, Math.min(global.innerHeight - pop.offsetHeight - 8, r.bottom + 8)) + 'px';   /* never above the screen (a phone on its side): it scrolls instead, pdf-studio.css */
    pop.style.left = clamp(r.right - pop.offsetWidth, 8, global.innerWidth - pop.offsetWidth - 8) + 'px';
    setTimeout(function () {
      d.addEventListener('pointerdown', function off(e) {
        if (pop.contains(e.target) || anchor.contains(e.target)) return;
        pop.hidden = true;
        d.removeEventListener('pointerdown', off);
      });
    }, 0);
  };

  /* The panels' close hook clears the text cache through this; the find bar is wired once, on arrival. */
  PS.find = { reset: function () { F.cache = {}; } };
  if ($('#ps-find-input')) bindFind();
})(window);
