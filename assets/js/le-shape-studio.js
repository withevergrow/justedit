/* JustEdit: the Shape studio. One UI for two homes, built on the studio dialog shell (LE.lab, le-studio-lab.js and
   studio-lab.css, docs/STUDIO-LAB.md):
   - the page /svg-shape-generator/studio/ (mounts itself on #ss with its own header and footer), and
   - the Design Studio's big dialog (le-studio-shapelab.js passes the panes LE.lab.open made: mount(null, { lab })).

   Layout: Library (Presets | Style mixes | Saved, search, group chips, picture tiles) | Stage (the drawing on a checker or
   its backdrop, a quiet caption with the formula, a floating bar: Randomise, Undo, Redo, Save to favourites, Zoom in, Fit) |
   Settings (the key "Shape family" picker that opens every family as pictures, then Shape, Colours, Backdrop, Outline,
   More settings). Footer: Copy SVG and Download (format and size) on the left, Add to design on the right.
   Phone: the stage on top, then Library | Settings tabs.

   Model: one shape spec ({ family, p, seed, style }) or a mix ({ kind: 'mix', w, h, bg, bgOn, layers: [...] }). The settings
   always edit the "target": the shape, or the selected layer of the mix. Ctrl/Cmd+Z and Shift+Ctrl/Cmd+Z (or Ctrl+Y) undo
   and redo inside the studio; R randomises; Escape closes the family picker (then the dialog).
   Pictures (library, families, options) are drawn lazily as they scroll near (IntersectionObserver) by a small scheduler in
   short slices, cached for the session, so tiles fill in promptly and never block the stage.
   Nothing leaves the device. localStorage: "le-shape-studio" (last state), "le-shape-favs" (saved, up to 200).
   Deep links: ?preset=<id> or ?mix=<id> (the landing page uses them).

   window.LEShapeLab = { get(), set(specOrMix), svg(), png(px), copy(), toStudio(), favs(), state(), undo(), redo(), randomise() }
   (page only, for tests); mount() returns the same object plus add() and destroy(). */
(function (global) {
  'use strict';
  var doc = document, IT = global.IT || {}, S = null;

  function el(tag, cls, text) { var e = doc.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function isMix(x) { return !!(x && x.kind === 'mix'); }
  function dataUrl(svg) { return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg); }
  function kb(n) { return n < 1024 ? n + ' B' : (n / 1024).toFixed(n < 10240 ? 1 : 0) + ' KB'; }
  function store(k, v) { try { if (v === undefined) return JSON.parse(localStorage.getItem(k) || 'null'); localStorage.setItem(k, JSON.stringify(v)); } catch (e) { return null; } return v; }

  /* ---------- Icons (24 px, stroked) ---------- */
  var ICON = {
    dice: '<rect x="4" y="4" width="16" height="16" rx="4"/><circle cx="9" cy="9" r="1.2" fill="currentColor" stroke="none"/><circle cx="15" cy="15" r="1.2" fill="currentColor" stroke="none"/><circle cx="15" cy="9" r="1.2" fill="currentColor" stroke="none"/><circle cx="9" cy="15" r="1.2" fill="currentColor" stroke="none"/>',
    undo: '<path d="M9 14L4 9l5-5"/><path d="M4 9h11a5 5 0 0 1 0 10h-3"/>',
    redo: '<path d="M15 14l5-5-5-5"/><path d="M20 9H9a5 5 0 0 0 0 10h3"/>',
    star: '<path d="m12 3.2 2.7 5.5 6 .9-4.35 4.25 1 6L12 17l-5.35 2.85 1-6L3.3 9.6l6-.9z"/>',
    zoom: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4M8 11h6M11 8v6"/>',
    fit: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
    copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/>',
    download: '<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    layers: '<path d="M12 3l9 5-9 5-9-5 9-5z"/><path d="M3 13l9 5 9-5"/>',
    up: '<path d="m6 15 6-6 6 6"/>', down: '<path d="m6 9 6 6 6-6"/>',
    trash: '<path d="M5 7h14M10 7V5h4v2M7 7l1 12h8l1-12"/>',
    library: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>',
    close: '<path d="M6 6l12 12M18 6L6 18"/>',
    moon: '<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>',
    refresh: '<path d="M4 12a8 8 0 1 0 2.4-5.7"/><path d="M4 4v4.5h4.5"/>',
    grid: '<path d="M9 18l6-6-6-6"/>'
  };
  function icon(n) { return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (ICON[n] || '') + '</svg>'; }
  function button(label, o) {
    o = o || {};
    var b = el('button', 'sx-lab-btn' + (o.kind ? ' is-' + o.kind : '') + (o.size ? ' is-' + o.size : '') + (o.cls ? ' ' + o.cls : ''));
    b.type = 'button';
    if (o.id) b.id = o.id;
    b.innerHTML = (o.icon ? icon(o.icon) : '') + '<span class="ss-bl">' + esc(label) + '</span>' + (o.short ? '<span class="ss-bs">' + esc(o.short) + '</span>' : '');
    if (o.title) b.title = o.title;
    if (o.run) b.addEventListener('click', function (e) { o.run(e, b); });
    return b;
  }
  function setLabel(b, t) { var s = b.querySelector('.ss-bl'); if (s) s.textContent = t; }

  /* ---------- Pictures: a session cache and a scheduler that draws in short slices ---------- */
  var CACHE = new Map(), JOBS = [], running = false, sorted = true, seq = 0;
  function tkey(x) { return JSON.stringify(x); }
  function tput(k, v) { if (CACHE.size >= 900) CACHE.delete(CACHE.keys().next().value); CACHE.set(k, v); }
  function heavyOf(x) { try { return isMix(x) ? x.layers.some(function (l) { return S.byId[l.spec.family].heavy; }) : !!S.byId[x.family].heavy; } catch (e) { return false; } }
  /* a drawing without its backdrop sits on its palette's backdrop colour, so it reads on any theme (light lines on a dark
     theme, dark gears on a dark theme) and looks the way the palette was designed */
  function picBg(pic, x) {
    if (!pic) return;
    var c = '';
    try { if (isMix(x)) { if (!x.bgOn) c = x.bg; } else if (!x.style.bgOn) c = x.style.bg; } catch (e) { /* plain tile */ }
    pic.style.background = c;
  }
  function thumbUrl(x) { var k = tkey(x), u = CACHE.get(k); if (u) return u; u = dataUrl(S.svg(x, { fast: true, size: 200 })); tput(k, u); return u; }
  function showPic(img, url) {
    var pic = img.parentNode;
    if (img.getAttribute('src') === url) { if (pic) pic.classList.remove('is-loading'); img.classList.add('is-in'); return; }
    img.onload = function () { img.classList.add('is-in'); if (img.parentNode) img.parentNode.classList.remove('is-loading'); };
    img.src = url;
  }
  /* want(img, x, pri): the picture of x on img now if it is cached, else queued (lower pri first; heavy families last) */
  function want(img, x, pri) {
    var k = tkey(x), u = CACHE.get(k);
    picBg(img.parentNode, x);
    img._k = k;
    if (u) { showPic(img, u); return; }
    if (img.parentNode) img.parentNode.classList.add('is-loading');
    JOBS.push({ img: img, k: k, x: x, pri: (pri || 0) + (heavyOf(x) ? 40 : 0), t: seq++ });
    sorted = false; run();
  }
  function warm(x, pri) { var k = tkey(x); if (CACHE.has(k)) return; JOBS.push({ img: null, k: k, x: x, pri: (pri == null ? 100 : pri) + (heavyOf(x) ? 40 : 0), t: seq++ }); sorted = false; run(); }
  function run() { if (running) return; running = true; setTimeout(step, 0); }
  function step() {
    if (!sorted) { JOBS.sort(function (a, b) { return a.pri - b.pri || a.t - b.t; }); sorted = true; }
    var t0 = Date.now();
    while (JOBS.length && Date.now() - t0 < 12) {
      var j = JOBS.shift();
      if (j.img && (!j.img.isConnected || j.img._k !== j.k)) continue;
      var u = null;
      try { u = thumbUrl(j.x); } catch (e) { /* a picture that cannot be drawn stays a plain tile */ }
      if (j.img && u) showPic(j.img, u);
    }
    if (JOBS.length) setTimeout(step, 0); else running = false;
  }
  /* lazy(pane): pictures drawn as they come within 240 px of the pane's visible area */
  function lazy(pane) {
    if (!global.IntersectionObserver) return { watch: want, stop: function () {} };
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (!e.isIntersecting) return; io.unobserve(e.target); var img = e.target; if (img._lx) want(img, img._lx, img._lp); });
    }, { root: pane, rootMargin: '240px 0px' });
    return {
      watch: function (img, x, pri) {
        var k = tkey(x), u = CACHE.get(k);
        picBg(img.parentNode, x);
        if (u) { img._k = k; showPic(img, u); return; }
        img._lx = x; img._lp = pri || 0; img._k = k;
        if (img.parentNode) img.parentNode.classList.add('is-loading');
        io.observe(img);
      },
      stop: function () { io.disconnect(); }
    };
  }

  /* ---------- The page's own shell (the dialog gets the same panes from LE.lab.open) ---------- */
  function pageShell(host) {
    host.innerHTML = '';
    host.classList.add('ss-page');
    var top = el('header', 'ss-top');
    top.innerHTML = '<a class="ss-brand" href="../../" aria-label="JustEdit home"><img src="../../assets/icons/icon.svg" alt="" width="28" height="28"></a>' +
      '<nav class="ss-crumb" aria-label="Breadcrumb"><a href="../">Shape generator</a><span aria-hidden="true">/</span><b class="ss-title">Shape studio</b></nav>' +
      '<p class="ss-top-sub">Shapes made from maths. Pick one, change it, then download it or add it to a design.</p><span class="ss-grow"></span>';
    var theme = button('Dark theme', { icon: 'moon', kind: 'ghost', cls: 'ss-theme' });
    theme.setAttribute('data-theme-toggle', '');
    theme.querySelector('.ss-bl').setAttribute('data-theme-label', '');
    var acts = el('div', 'ss-top-acts');
    acts.appendChild(theme);
    top.appendChild(acts);
    var root = el('div', 'sx-lab');
    var tabs = el('div', 'sx-lab-tabs'); tabs.setAttribute('role', 'tablist');
    var lib = el('aside', 'sx-lab-lib'); lib.setAttribute('aria-label', 'Library');
    var stage = el('section', 'sx-lab-stage'); stage.setAttribute('aria-label', 'Preview');
    var canvas = el('div', 'sx-lab-stage-canvas is-checker');
    var stagebar = el('div', 'sx-lab-stagebar');
    var insp = el('aside', 'sx-lab-insp'); insp.setAttribute('aria-label', 'Settings');
    stage.appendChild(canvas); stage.appendChild(stagebar);
    root.appendChild(lib); root.appendChild(stage); root.appendChild(tabs); root.appendChild(insp);
    function tab(name) {
      root.dataset.tab = name;
      Array.prototype.forEach.call(tabs.children, function (b) { b.setAttribute('aria-selected', String(b.dataset.tab === name)); });
    }
    [['library', 'Library'], ['settings', 'Settings']].forEach(function (t) {
      var b = el('button', null, t[1]); b.type = 'button'; b.dataset.tab = t[0]; b.setAttribute('role', 'tab');
      b.addEventListener('click', function () { tab(t[0]); });
      tabs.appendChild(b);
    });
    tab('library');
    var foot = el('footer', 'ss-foot');
    var footLeft = el('div', 'sx-lab-foot-left'), footRight = el('div', 'sx-lab-foot-right');
    foot.appendChild(footLeft); foot.appendChild(footRight);
    host.appendChild(top); host.appendChild(root); host.appendChild(foot);
    return { page: true, card: host, root: root, lib: lib, stage: stage, canvas: canvas, stagebar: stagebar, insp: insp, footLeft: footLeft, footRight: footRight, head: top, actions: acts, tab: tab, openLib: function (on) { root.classList.toggle('lib-open', on !== false); } };
  }

  /* mount(host, { lab, embed, initial, title, addLabel, onAdd(svg, meta) }) -> api */
  function mount(host, opts) {
    opts = opts || {};
    S = global.LE && global.LE.shapes;
    var LAB = global.LE && global.LE.lab;
    if (!S || !LAB || (!opts.lab && !host)) return null;
    var embed = !!opts.lab;
    var sh = opts.lab || pageShell(host);
    var root = sh.root;
    root.classList.add('ss-root');
    if (embed) root.classList.add('sxsl-host');
    var stateEl = embed ? root : host;
    stateEl.setAttribute('data-state', 'loading');
    var FAM = function (id) { return S.byId[id]; };
    var reduced = function () { return !!(global.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches); };
    var cleanups = [];
    function on(t, ev, fn, cap) { t.addEventListener(ev, fn, cap); cleanups.push(function () { t.removeEventListener(ev, fn, cap); }); }

    /* ---------- State and history ---------- */
    var KEY = 'le-shape-studio', FAV = 'le-shape-favs';
    var st = { mode: 'shape', spec: S.presetSpec(S.presets[0]), mix: null, sel: 0, note: '', name: S.presets[0].name, pick: S.presets[0].id };
    var base = null;
    var favs = (store(FAV) || []).filter(function (f) { return f && f.id && f.data; }).slice(0, 200);
    function load(x, meta) {
      meta = meta || {};
      if (isMix(x)) { st.mode = 'mix'; st.mix = S.cleanMix(x); st.sel = Math.max(0, Math.min(meta.sel == null ? st.mix.layers.length - 1 : meta.sel, st.mix.layers.length - 1)); st.spec = null; }
      else { st.mode = 'shape'; st.spec = S.clean(x); st.mix = null; st.sel = 0; }
      st.note = meta.note || ''; st.name = meta.name || (isMix(x) ? x.name : FAM(S.clean(x).family).name); st.pick = meta.pick || '';
    }
    function current() { return st.mode === 'mix' ? st.mix : st.spec; }
    function target() { return st.mode === 'mix' ? st.mix.layers[st.sel].spec : st.spec; }
    function setTarget(spec) { spec = S.clean(spec); if (st.mode === 'mix') st.mix.layers[st.sel].spec = spec; else st.spec = spec; }
    var saveT = 0;
    function save() { clearTimeout(saveT); saveT = setTimeout(function () { store(KEY, { mode: st.mode, spec: st.spec, mix: st.mix, sel: st.sel, note: st.note, name: st.name }); }, 250); }
    (function restore() {
      if (opts.initial) { try { load(clone(opts.initial), { name: opts.title }); return; } catch (e) { /* falls back below */ } }
      var q = new URLSearchParams(embed ? '' : location.search), pr = q.get('preset'), mx = q.get('mix');
      var P = pr && S.presets.filter(function (p) { return p.id === pr; })[0], M = mx && S.mixes.filter(function (m) { return m.id === mx; })[0];
      if (M) { load(M.mix, { note: M.note, name: M.name, sel: 0, pick: M.id }); return; }
      if (P) { load(S.presetSpec(P), { name: P.name, pick: P.id }); return; }
      var last = store(KEY);
      if (last && (last.spec || last.mix)) { try { load(last.mode === 'mix' ? last.mix : last.spec, last); } catch (e) { /* keeps the first preset */ } }
    })();
    base = clone(current());

    var past = [], future = [], lastTag = '', lastAt = 0;
    function snap() { return clone({ mode: st.mode, spec: st.spec, mix: st.mix, sel: st.sel, name: st.name, note: st.note, pick: st.pick }); }
    /* mark(tag) before a change: one undo step per change; slider drags with the same tag fold into one step */
    function mark(tag) {
      var now = Date.now();
      if (tag && tag === lastTag && now - lastAt < 900) { lastAt = now; return; }
      past.push(snap()); if (past.length > 100) past.shift();
      future = []; lastTag = tag || ''; lastAt = now;
      histUI();
    }
    function applySnap(s) { st.mode = s.mode; st.spec = s.spec; st.mix = s.mix; st.sel = s.sel; st.name = s.name; st.note = s.note; st.pick = s.pick; lastTag = ''; refresh(true); markLib(); }
    function undo() { if (!past.length) return; future.push(snap()); applySnap(past.pop()); say('Undone.'); }
    function redo() { if (!future.length) return; past.push(snap()); applySnap(future.pop()); say('Redone.'); }

    /* ---------- Status line (inline feedback, read out by screen readers) ---------- */
    var status = el('span', 'sx-lab-status ss-status'); status.id = 'ss-status'; status.setAttribute('role', 'status'); status.setAttribute('aria-live', 'polite');
    var sayT = 0;
    function say(msg) { status.textContent = msg; clearTimeout(sayT); sayT = setTimeout(function () { status.textContent = ''; }, 4000); }

    /* ---------- Library ---------- */
    var libLazy = lazy(sh.lib);
    var libTab = 'presets', group = 'all';
    var libTop = el('div', 'sx-lab-pane-top');
    var libSeg = LAB.seg(libTop, [['presets', 'Presets'], ['mixes', 'Style mixes'], ['saved', 'Saved']], 'presets', function (v) { libTab = v; drawLib(); sh.lib.scrollTop = 0; });
    var segBtns = libSeg.el.children;
    segBtns[0].id = 'ss-t-presets'; segBtns[1].id = 'ss-t-mixes'; segBtns[2].id = 'ss-t-saved';
    segBtns[2].innerHTML = 'Saved <small id="ss-favn"></small>';
    libSeg.el.setAttribute('aria-label', 'Library');
    var search = el('div', 'sx-lab-search'); search.innerHTML = icon('search');
    var q = el('input'); q.type = 'search'; q.id = 'ss-q'; q.placeholder = 'Search shapes'; q.autocomplete = 'off'; q.setAttribute('enterkeyhint', 'search'); q.setAttribute('aria-label', 'Search the library');
    search.appendChild(q); libTop.appendChild(search);
    var groups = [];
    S.families.forEach(function (F) { if (groups.indexOf(F.group) < 0) groups.push(F.group); });
    var gBox = el('div', 'sx-lab-chips'); gBox.id = 'ss-groups'; gBox.setAttribute('role', 'group'); gBox.setAttribute('aria-label', 'Show');
    ['all'].concat(groups).forEach(function (g) {
      var b = el('button', 'sx-lab-chip', g === 'all' ? 'All' : g); b.type = 'button'; b.setAttribute('data-g', g); b.setAttribute('aria-pressed', String(g === 'all'));
      gBox.appendChild(b);
    });
    on(gBox, 'click', function (e) {
      var b = e.target.closest('[data-g]'); if (!b) return;
      group = b.getAttribute('data-g');
      [].forEach.call(gBox.children, function (x) { x.setAttribute('aria-pressed', String(x === b)); });
      drawLib();
    });
    libTop.appendChild(gBox);
    var lib = el('div', 'ss-lib'); lib.id = 'ss-lib';
    var empty = el('div', 'sx-lab-empty ss-empty'); empty.id = 'ss-empty'; empty.hidden = true;
    sh.lib.appendChild(libTop); sh.lib.appendChild(lib); sh.lib.appendChild(empty);
    var qT = 0;
    on(q, 'input', function () { clearTimeout(qT); qT = setTimeout(drawLib, 80); });

    function libItems() {
      var list;
      if (libTab === 'mixes') list = S.mixes.map(function (m) { return { key: m.id, name: m.name, sub: m.note, data: m.mix, mix: true, note: m.note, tags: m.tags + ' ' + m.mix.layers.map(function (l) { return FAM(l.spec.family).name; }).join(' ') }; });
      else if (libTab === 'saved') list = favs.map(function (f) { return { key: f.id, name: f.name, sub: isMix(f.data) ? 'Style mix, ' + f.data.layers.length + ' layers' : FAM(f.data.family).name, data: f.data, mix: isMix(f.data), fav: f }; });
      else list = S.presets.map(function (p) { var F = FAM(p.family); return { key: p.id, name: p.name, sub: F.name, data: S.presetSpec(p), group: F.group, tags: p.tags }; });
      var words = q.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
      return list.filter(function (it) {
        if (libTab === 'presets' && group !== 'all' && it.group !== group) return false;
        var hay = (it.name + ' ' + it.sub + ' ' + (it.tags || '') + ' ' + (it.group || '')).toLowerCase();
        return words.every(function (w) { return hay.indexOf(w) >= 0; });
      });
    }
    function tile(it, i) {
      var b = el('button', 'sx-lab-tile ss-pick'); b.type = 'button'; b.setAttribute('data-i', i); b.setAttribute('data-key', it.key);
      b.setAttribute('aria-pressed', String(it.key === st.pick));
      b.setAttribute('aria-label', it.name + ', ' + (it.mix && it.note ? 'style mix' : it.sub));
      var pic = el('span', 'sx-lab-tile-pic'), img = el('img'); img.alt = ''; img.width = 200; img.height = 200; img.decoding = 'async';
      pic.appendChild(img); b.appendChild(pic);
      b.appendChild(el('span', 'sx-lab-tile-name', it.name));
      b.appendChild(el('span', 'sx-lab-tile-sub', it.sub));
      /* the first screenful is queued at once (no wait for the first frame); the rest as it scrolls near */
      if (i < 12) want(img, it.data, 0); else libLazy.watch(img, it.data, 2);
      return b;
    }
    function drawLib() {
      var list = libItems();
      gBox.hidden = libTab !== 'presets';
      segBtns[2].querySelector('small').textContent = favs.length ? String(favs.length) : '';
      lib.innerHTML = '';
      lib._list = list;
      if (libTab === 'presets') {
        var by = {}, order = [];
        list.forEach(function (it, i) { if (!by[it.group]) { by[it.group] = []; order.push(it.group); } by[it.group].push([it, i]); });
        order.forEach(function (g) {
          var sec = el('section', 'sx-lab-group'), h = el('h3');
          h.appendChild(el('span', null, g)); h.appendChild(el('small', null, by[g].length + (by[g].length === 1 ? ' look' : ' looks')));
          sec.appendChild(h);
          var grid = el('div', 'sx-lab-tiles');
          by[g].forEach(function (p) { grid.appendChild(tile(p[0], p[1])); });
          sec.appendChild(grid); lib.appendChild(sec);
        });
      } else {
        var sec = el('section', 'sx-lab-group'), h = el('h3');
        h.appendChild(el('span', null, libTab === 'mixes' ? 'Style mixes' : 'Saved on this device'));
        h.appendChild(el('small', null, libTab === 'mixes' ? 'Two or more styles in layers' : list.length + ' of 200'));
        sec.appendChild(h);
        var grid = el('div', 'sx-lab-tiles' + (libTab === 'mixes' ? ' ss-mixgrid' : ''));
        list.forEach(function (it, i) {
          if (libTab !== 'saved') { grid.appendChild(tile(it, i)); return; }
          var card = el('div', 'ss-card'); card.appendChild(tile(it, i));
          var rm = button('Remove', { size: 'sm', kind: 'ghost', cls: 'ss-unsave' }); rm.setAttribute('data-i', i); rm.setAttribute('aria-label', 'Remove ' + it.name + ' from saved');
          card.appendChild(rm); grid.appendChild(card);
        });
        if (list.length) { sec.appendChild(grid); lib.appendChild(sec); }
      }
      empty.hidden = list.length > 0;
      empty.innerHTML = '';
      if (!list.length) {
        if (libTab === 'saved' && !favs.length && !q.value.trim()) {
          empty.appendChild(el('p', null, 'Nothing saved yet. Save to favourites, under the drawing, keeps what is on the stage here.'));
          empty.appendChild(button('Save what is on the stage', { icon: 'star', run: function () { toggleFav(current(), st.name); } }));
        } else empty.appendChild(el('p', null, 'Nothing matches. Try “tiles”, “wave” or “flower”.'));
      }
    }
    function markLib() { [].forEach.call(lib.querySelectorAll('.ss-pick'), function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-key') === st.pick)); }); }
    on(lib, 'click', function (e) {
      var b = e.target.closest('button'); if (!b || !lib._list) return;
      var it = lib._list[+b.getAttribute('data-i')]; if (!it) return;
      if (b.classList.contains('ss-unsave')) { toggleFav(it.data, it.name); return; }
      mark('lib' + Date.now());
      load(clone(it.data), { name: it.name, note: it.mix && libTab === 'mixes' ? it.note : '', sel: 0, pick: it.key });
      base = clone(current());
      refresh(true); markLib();
      sh.openLib(false);
      say(it.name + ' is on the stage.');
    });

    /* ---------- Stage ---------- */
    var canvas = sh.canvas;
    canvas.id = 'ss-stage'; canvas.tabIndex = -1;
    canvas.classList.add('is-checker');
    var art = el('div', 'ss-art'); art.id = 'ss-art'; art.setAttribute('role', 'img'); art.setAttribute('aria-label', 'Shape preview');
    canvas.appendChild(art);
    var cap = el('div', 'ss-cap');
    cap.innerHTML = '<p class="ss-cap-k"><b id="ss-eq-name"></b><span class="ss-meta" id="ss-meta"></span></p><p class="ss-formula" id="ss-formula"></p><p class="ss-note" id="ss-note" title="Show the whole note"></p>';
    sh.stage.insertBefore(cap, canvas);
    var $eqName = cap.querySelector('#ss-eq-name'), $meta = cap.querySelector('#ss-meta'), $formula = cap.querySelector('#ss-formula'), $note = cap.querySelector('#ss-note');
    on($note, 'click', function () { cap.classList.toggle('is-open'); });
    var bar = sh.stagebar;
    bar.setAttribute('role', 'toolbar'); bar.setAttribute('aria-label', 'Drawing');
    var bLib = button('Library', { icon: 'library', cls: 'ss-libbtn', kind: 'ghost', run: function () { sh.openLib(!root.classList.contains('lib-open')); } });
    var bRand = button('Randomise', { id: 'ss-rand', icon: 'dice', kind: 'ghost', title: 'A new designed look of this family (R)', run: function () { randomise(); } });
    var bUndo = button('Undo', { id: 'ss-undo', icon: 'undo', kind: 'ghost', title: 'Undo (Ctrl+Z)', run: function () { undo(); } });
    var bRedo = button('Redo', { id: 'ss-redo', icon: 'redo', kind: 'ghost', title: 'Redo (Shift+Ctrl+Z)', run: function () { redo(); } });
    var bFav = button('Save to favourites', { id: 'ss-fav', icon: 'star', kind: 'ghost', short: 'Save', title: 'Save to favourites, on this device', run: function () { var was = !!favOf(current()); toggleFav(current(), st.name); say(was ? 'Removed from saved.' : 'Saved on this device. Find it under Saved.'); } });
    bFav.setAttribute('aria-pressed', 'false');
    var bZoom = button('Zoom in', { id: 'ss-zoom', icon: 'zoom', kind: 'ghost', cls: 'ss-zoombtn', run: function () { setZoom(ZOOMS[Math.min(ZOOMS.length - 1, ZOOMS.indexOf(zoom) + 1)]); } });
    var bFit = button('Fit', { id: 'ss-fit', icon: 'fit', kind: 'ghost', cls: 'ss-zoombtn', title: 'Zoom to fit', run: function () { setZoom(1); } });
    function sep(cls) { var s = el('span', 'sx-lab-sep' + (cls ? ' ' + cls : '')); s.setAttribute('aria-hidden', 'true'); return s; }
    [bLib, bRand, bUndo, bRedo, sep(), bFav, sep('ss-zoomsep'), bZoom, bFit].forEach(function (x) { bar.appendChild(x); });
    var ZOOMS = [1, 1.5, 2, 3, 4], zoom = 1;
    function setZoom(z) {
      zoom = z;
      canvas.classList.toggle('is-zoomed', z > 1);
      art.style.width = z > 1 ? (z * 100) + '%' : '';
      art.style.height = z > 1 ? (z * 100) + '%' : '';
      setLabel(bFit, z > 1 ? 'Fit, ' + Math.round(z * 100) + '%' : 'Fit');
      bFit.disabled = z === 1; bZoom.disabled = z === ZOOMS[ZOOMS.length - 1];
      if (z > 1) { canvas.scrollLeft = (canvas.scrollWidth - canvas.clientWidth) / 2; canvas.scrollTop = (canvas.scrollHeight - canvas.clientHeight) / 2; }
    }

    /* ---------- Settings ---------- */
    var insp = sh.insp, inspLazy = lazy(insp);
    function secEl(body) { return body.parentNode; }
    function secTitle(body, t) { var h = body.previousElementSibling; if (h && h.firstChild) h.firstChild.textContent = t; }

    /* Layers (a mix only): the key section then */
    var layBody = LAB.section(insp, 'Layers', { key: true });
    secEl(layBody).id = 'ss-layers-sec';
    layBody.appendChild(el('p', 'sx-lab-hint', 'Pick a layer to change it. The top of the list is drawn last, on top.'));
    var layersBox = el('ol', 'ss-layers'); layersBox.id = 'ss-layers'; layBody.appendChild(layersBox);
    var layActs = el('div', 'sx-lab-row ss-layacts');
    var bUp = button('Move up', { id: 'ss-l-up', icon: 'up', size: 'sm' }), bDown = button('Move down', { id: 'ss-l-down', icon: 'down', size: 'sm' }), bDel = button('Remove', { id: 'ss-l-del', icon: 'trash', size: 'sm' });
    layActs.appendChild(bUp); layActs.appendChild(bDown); layActs.appendChild(bDel);
    layBody.appendChild(layActs);
    var bAddLayer = button('Add a layer', { id: 'ss-add-layer', icon: 'plus' });
    layBody.appendChild(bAddLayer);
    var frame = el('select', 'sx-lab-select'); frame.id = 'ss-frame';
    [['1000x1000', 'Square'], ['1000x1250', 'Portrait 4:5'], ['900x1600', 'Story 9:16'], ['1600x900', 'Wide 16:9'], ['800x1000', 'Print 4:5 small']].forEach(function (o) { var x = el('option', null, o[1]); x.value = o[0]; frame.appendChild(x); });
    LAB.field(layBody, 'Frame size', frame);

    /* Shape family: the key section for a shape */
    var famBody = LAB.section(insp, 'Shape family', { key: true, reset: function () { if (same(current(), base)) return; mark('reset'); load(clone(base), { name: st.name, note: st.note, sel: st.sel, pick: st.pick }); refresh(true); say('Back to how it started.'); } });
    var famSec = secEl(famBody);
    var famNow = el('button', 'ss-famnow'); famNow.type = 'button'; famNow.id = 'ss-fam-open'; famNow.setAttribute('aria-haspopup', 'dialog'); famNow.setAttribute('aria-expanded', 'false');
    famNow.innerHTML = '<span class="ss-famnow-pic"><img alt="" width="200" height="200"></span><span class="ss-famnow-t"><b id="ss-fam-name"></b><small id="ss-fam-sub"></small></span><span class="ss-famnow-go">Change' + icon('grid') + '</span>';
    famBody.appendChild(famNow);
    var famNowImg = famNow.querySelector('img');
    var famHint = el('p', 'sx-lab-hint ss-famhint'); famBody.appendChild(famHint);
    var bMixit = button('Mix with another style', { id: 'ss-mixit', icon: 'layers', cls: 'ss-wide' });
    famBody.appendChild(bMixit);

    /* Shape: the family's own controls */
    var shapeBody = LAB.section(insp, 'Shape', { reset: function () { resetShape(); } });
    var params = el('div', 'ss-params'); params.id = 'ss-params'; shapeBody.appendChild(params);
    var seedRow = el('div', 'sx-lab-field ss-seedrow');
    seedRow.innerHTML = '<label for="ss-seed"><span>Variation</span></label>';
    var seedWrap = el('div', 'sx-lab-row');
    var seed = el('input', 'sx-lab-input ss-seed'); seed.type = 'number'; seed.id = 'ss-seed'; seed.min = '1'; seed.max = '999999'; seed.step = '1'; seed.inputMode = 'numeric';
    var bReseed = button('New variation', { id: 'ss-reseed', icon: 'refresh', size: 'sm' });
    seedWrap.appendChild(seed); seedWrap.appendChild(bReseed); seedRow.appendChild(seedWrap);
    seedRow.appendChild(el('p', 'sx-lab-hint', 'The same number always draws the same shape.'));
    shapeBody.appendChild(seedRow);

    /* Layer position (a mix only) */
    var placeBody = LAB.section(insp, 'Layer position', { reset: function () { resetPlace(); } });
    secEl(placeBody).id = 'ss-place-sec';
    var place = el('div', 'ss-place'); place.id = 'ss-place'; placeBody.appendChild(place);

    /* Colours */
    var colBody = LAB.section(insp, 'Colours', { reset: function () { resetStyle(['palette', 'colors', 'fill', 'angle'], 'Colours are back.'); } });
    var palBox = el('div', 'ss-pals'); palBox.id = 'ss-pals'; palBox.setAttribute('role', 'radiogroup'); palBox.setAttribute('aria-label', 'Palette');
    S.palettes.forEach(function (P) {
      var b = el('button', 'ss-pal'); b.type = 'button'; b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', 'false'); b.setAttribute('data-v', P.id);
      b.innerHTML = '<span class="ss-pal-sw" aria-hidden="true">' + [P.bg].concat(P.colors).map(function (c) { return '<i style="background:' + c + '"></i>'; }).join('') + '</span><span class="ss-pal-n">' + esc(P.name) + '</span>';
      palBox.appendChild(b);
    });
    LAB.field(colBody, 'Palette', palBox);
    var colors = el('div', 'ss-colors'); colors.setAttribute('role', 'group'); colors.setAttribute('aria-label', 'Your colours');
    var cIn = [0, 1, 2, 3].map(function (i) {
      var l = el('label', 'ss-cw'), inp = el('input'); inp.type = 'color'; inp.id = 'ss-c' + i; inp.setAttribute('aria-label', 'Colour ' + (i + 1));
      l.appendChild(inp); l.appendChild(el('span', null, 'Colour ' + (i + 1))); colors.appendChild(l);
      return inp;
    });
    LAB.field(colBody, 'Your colours', colors, { hint: 'Pick a palette first, then change any colour.' });
    var fillSeg = LAB.seg(null, [['solid', 'Solid'], ['linear', 'Gradient'], ['radial', 'Glow', 'Radial gradient'], ['palette', 'Mixed', 'Every colour of the palette'], ['none', 'No fill']], 'solid', function (v) { mark('fill'); setStyle({ fill: v, strokeOn: v === 'none' ? true : target().style.strokeOn }); });
    fillSeg.el.id = 'ss-fill'; fillSeg.el.classList.add('ss-seg5');
    LAB.field(colBody, 'Fill', fillSeg.el);
    var angle = rangeField(colBody, { id: 'ss-angle', label: 'Gradient angle', min: 0, max: 360, step: 1, unit: '°' }, function (v) { mark('angle'); setStyle({ angle: v }); });

    /* Backdrop */
    var backBody = LAB.section(insp, 'Backdrop', { reset: function () { resetBack(); } });
    var bgOn = switchField(backBody, 'ss-bgon', 'Show a backdrop behind the shape');
    var bgRow = el('label', 'ss-cw ss-cw-row'), cBg = el('input'); cBg.type = 'color'; cBg.id = 'ss-cbg'; cBg.setAttribute('aria-label', 'Backdrop colour');
    bgRow.appendChild(cBg); bgRow.appendChild(el('span', null, 'Backdrop colour'));
    backBody.appendChild(bgRow);
    backBody.appendChild(el('p', 'sx-lab-hint', 'Turn it off for a clear background. PNG downloads keep it clear too.'));

    /* Outline and line */
    var lineBody = LAB.section(insp, 'Outline', { open: false, reset: function () { resetStyle(['strokeOn', 'stroke', 'sw', 'dash'], 'Outline is back.'); } });
    var lineSec = secEl(lineBody);
    var lineOn = switchField(lineBody, 'ss-lineon', 'Draw an outline');
    var lineRows = el('div', 'ss-line'); lineRows.id = 'ss-line-rows'; lineBody.appendChild(lineRows);
    var sw = rangeField(lineRows, { id: 'ss-sw', label: 'Line width', min: 0.5, max: 40, step: 0.5, unit: ' px' }, function (v) { mark('sw'); setStyle({ sw: v }); });
    var dashSeg = LAB.seg(null, [['solid', 'Solid'], ['dash', 'Dashed'], ['dot', 'Dotted']], 'solid', function (v) { mark('dash'); setStyle({ dash: v }); });
    dashSeg.el.id = 'ss-dash';
    LAB.field(lineRows, 'Line style', dashSeg.el);
    var lcRow = el('label', 'ss-cw ss-cw-row'), cLine = el('input'); cLine.type = 'color'; cLine.id = 'ss-cline'; cLine.setAttribute('aria-label', 'Line colour');
    lcRow.appendChild(cLine); lcRow.appendChild(el('span', null, 'Line colour'));
    lineRows.appendChild(lcRow);

    /* More settings */
    var moreBody = LAB.section(insp, 'More settings', { open: false });
    var bSheet = button('Download the tile piece set', { id: 'ss-sheet', icon: 'download', cls: 'ss-wide' });
    moreBody.appendChild(bSheet);
    moreBody.appendChild(el('p', 'sx-lab-hint', 'Every Bauhaus tile piece in the current colours, as one SVG.'));
    if (sh.page) {
      var t2 = button('Dark theme', { icon: 'moon', cls: 'ss-wide ss-theme-more' }); t2.setAttribute('data-theme-toggle', ''); t2.querySelector('.ss-bl').setAttribute('data-theme-label', '');
      moreBody.appendChild(t2);
    }
    var keys = el('p', 'sx-lab-hint ss-keys');
    keys.innerHTML = 'Keys: <kbd>R</kbd> randomise, <kbd>Ctrl</kbd>+<kbd>Z</kbd> undo, <kbd>Shift</kbd>+<kbd>Ctrl</kbd>+<kbd>Z</kbd> redo, <kbd>Esc</kbd> close.';
    moreBody.appendChild(keys);
    moreBody.appendChild(el('p', 'sx-lab-hint ss-private', 'Works offline. Your bills, IDs, and photos never leave your device. Favourites stay on this device too.'));

    function rangeField(parent, d, cb) {
      var f = el('div', 'sx-lab-field ss-slider');
      var row = el('div', 'ss-slider-h');
      var lab = el('label', null, d.label); lab.htmlFor = d.id;
      var out = el('output', 'ss-out'); out.setAttribute('for', d.id);
      row.appendChild(lab); row.appendChild(out); f.appendChild(row);
      var r = el('input', 'ss-range'); r.type = 'range'; r.id = d.id; r.min = d.min; r.max = d.max; r.step = d.step;
      f.appendChild(r); parent.appendChild(f);
      on(r, 'input', function () { cb(+r.value); });
      return { el: f, set: function (v) { r.value = v; out.textContent = v + (d.unit || ''); fillRange(r); } };
    }
    function fillRange(r) { if (window.LE && window.LE.rangeFill) { window.LE.rangeFill(r); return; } var a = +r.min, b = +r.max, v = +r.value, p = (b > a ? (v - a) / (b - a) * 100 : 0) + '%'; r.style.setProperty('--p', p); r.style.setProperty('--t', p); }
    function switchField(parent, id, label) {
      var l = el('label', 'ss-switch'), i = el('input'); i.type = 'checkbox'; i.id = id; i.setAttribute('role', 'switch');
      l.appendChild(i); l.appendChild(el('span', 'ss-switch-ui')); l.appendChild(el('span', 'ss-switch-t', label));
      parent.appendChild(l);
      return i;
    }

    /* ---------- Family picker: every family as a picture, over the stage ---------- */
    var sheet = el('div', 'ss-sheet'); sheet.id = 'ss-famsheet'; sheet.hidden = true;
    sheet.setAttribute('role', 'dialog'); sheet.setAttribute('aria-label', 'Pick a shape family');
    var sHead = el('div', 'ss-sheet-head');
    var sTitle = el('div', 'ss-sheet-title');
    sTitle.innerHTML = '<h3>Pick a shape family</h3><p>Each family is one idea from maths. It opens on its first look, in your colours.</p>';
    var sSearch = el('div', 'sx-lab-search'); sSearch.innerHTML = icon('search');
    var fq = el('input'); fq.type = 'search'; fq.id = 'ss-fq'; fq.placeholder = 'Search families'; fq.autocomplete = 'off'; fq.setAttribute('aria-label', 'Search families');
    sSearch.appendChild(fq);
    var bClose = button('Close', { icon: 'close', id: 'ss-fam-close', run: function () { closeSheet(); } });
    sHead.appendChild(sTitle); sHead.appendChild(sSearch); sHead.appendChild(bClose);
    var famBox = el('div', 'ss-sheet-body'); famBox.id = 'ss-fams'; famBox.setAttribute('role', 'radiogroup'); famBox.setAttribute('aria-label', 'Shape family');
    sheet.appendChild(sHead); sheet.appendChild(famBox);
    root.appendChild(sheet);
    var famLazy = lazy(famBox);
    function famPic(id) { var pr = S.presets.filter(function (p) { return p.family === id; })[0]; return pr ? S.presetSpec(pr) : S.spec(id); }
    groups.forEach(function (g) {
      var fams = S.families.filter(function (F) { return F.group === g; });
      var sec = el('section', 'ss-famgroup'); sec.setAttribute('data-group', g);
      var h = el('h4'); h.appendChild(el('span', null, g)); h.appendChild(el('small', null, fams.length + (fams.length === 1 ? ' family' : ' families')));
      sec.appendChild(h);
      var grid = el('div', 'ss-famgrid');
      fams.forEach(function (F) {
        var b = el('button', 'ss-fam'); b.type = 'button'; b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', 'false'); b.setAttribute('data-f', F.id);
        b.setAttribute('data-words', (F.name + ' ' + F.group + ' ' + F.id + ' ' + (F.kind === 'line' ? 'line drawing' : 'filled shape')).toLowerCase());
        var pic = el('span', 'ss-fam-pic'), img = el('img'); img.alt = ''; img.width = 200; img.height = 200; img.decoding = 'async';
        pic.appendChild(img); b.appendChild(pic);
        var t = el('span', 'ss-fam-t'); t.appendChild(el('b', null, F.name)); t.appendChild(el('small', null, F.kind === 'line' ? 'Line drawing' : 'Filled shape'));
        b.appendChild(t);
        b.title = F.note;
        grid.appendChild(b);
        famLazy.watch(img, famPic(F.id), 1);
      });
      sec.appendChild(grid); famBox.appendChild(sec);
    });
    var famEmpty = el('p', 'sx-lab-empty', 'No family matches. Try “star”, “wave” or “spiral”.'); famEmpty.hidden = true; famBox.appendChild(famEmpty);
    on(fq, 'input', function () {
      var w = fq.value.trim().toLowerCase(), any = false;
      [].forEach.call(famBox.querySelectorAll('.ss-famgroup'), function (sec) {
        var n = 0;
        [].forEach.call(sec.querySelectorAll('.ss-fam'), function (b) { var ok = !w || b.getAttribute('data-words').indexOf(w) >= 0; b.hidden = !ok; if (ok) n++; });
        sec.hidden = !n; if (n) any = true;
      });
      famEmpty.hidden = any;
    });
    function sheetOpen() { return !sheet.hidden; }
    function openSheet() {
      sheet.hidden = false; root.classList.add('fam-open'); famNow.setAttribute('aria-expanded', 'true');
      var cur = famBox.querySelector('.ss-fam[aria-checked="true"]') || famBox.querySelector('.ss-fam');
      if (cur) { cur.scrollIntoView({ block: 'nearest' }); setTimeout(function () { try { cur.focus({ preventScroll: true }); } catch (e) { cur.focus(); } }, 20); }
    }
    function closeSheet(keepFocus) {
      if (sheet.hidden) return;
      sheet.hidden = true; root.classList.remove('fam-open'); famNow.setAttribute('aria-expanded', 'false');
      if (!keepFocus) famNow.focus();
    }
    on(famNow, 'click', function () { if (sheetOpen()) closeSheet(); else openSheet(); });
    on(famBox, 'click', function (e) {
      var b = e.target.closest('[data-f]'); if (!b) return;
      pickFamily(b.getAttribute('data-f'));
      closeSheet();
    });
    on(famBox, 'keydown', function (e) {
      var d = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 'down', ArrowUp: 'up' }[e.key]; if (!d) return;
      var all = [].slice.call(famBox.querySelectorAll('.ss-fam')).filter(function (b) { return !b.hidden && !b.parentNode.parentNode.hidden; }), i = all.indexOf(doc.activeElement); if (i < 0) return;
      e.preventDefault();
      var n;
      if (typeof d === 'number') n = all[Math.max(0, Math.min(all.length - 1, i + d))];
      else {
        var r0 = all[i].getBoundingClientRect(), best = null, bd = 1e9;
        all.forEach(function (b) { var r = b.getBoundingClientRect(), dy = r.top - r0.top; if (d === 'down' ? dy <= 4 : dy >= -4) return; var dist = Math.abs(dy) * 4 + Math.abs(r.left - r0.left); if (dist < bd) { bd = dist; best = b; } });
        n = best;
      }
      if (n) n.focus();
    });
    function pickFamily(id) {
      var t = target();
      if (id === t.family) return;
      mark('fam' + Date.now());
      var next = famPic(id);
      var defs = S.spec(id, { style: { palette: t.style.palette } }).style;
      next.style = Object.assign({}, defs, { colors: t.style.colors, bg: t.style.bg, palette: t.style.palette, bgOn: st.mode === 'mix' ? false : t.style.bgOn });
      setTarget(next);
      if (st.mode === 'shape') { st.name = FAM(id).name; st.pick = ''; }
      lineSec.open = FAM(id).kind === 'line';
      refresh(true); markLib();
      say(FAM(id).name + '. Change it under Shape.');
    }

    /* ---------- Layers (a mix only) ---------- */
    var PLACE = [['x', 'Left', -50, 150, '%'], ['y', 'Top', -50, 150, '%'], ['w', 'Width', 2, 200, '%'], ['h', 'Height', 2, 200, '%'], ['opacity', 'Opacity', 0, 100, '%'], ['turn', 'Turn', -180, 180, '°']];
    function drawLayers() {
      if (st.mode !== 'mix') return;
      var L = st.mix.layers;
      layersBox.innerHTML = '';
      L.map(function (l, i) { return i; }).reverse().forEach(function (i) {
        var l = L[i], li = el('li', 'ss-layer' + (i === st.sel ? ' is-on' : ''));
        var b = el('button', 'ss-layer-pick'); b.type = 'button'; b.setAttribute('data-l', i); b.setAttribute('aria-pressed', String(i === st.sel));
        var pic = el('span', 'ss-layer-pic'), img = el('img'); img.alt = ''; img.width = 88; img.height = 88; pic.appendChild(img);
        var t = el('span', 'ss-layer-t');
        t.appendChild(el('b', null, FAM(l.spec.family).name));
        t.appendChild(el('small', null, (i === L.length - 1 ? 'Top layer' : i === 0 ? 'Bottom layer' : 'Layer ' + (i + 1)) + (l.blend !== 'normal' ? ', ' + l.blend : '')));
        b.appendChild(pic); b.appendChild(t); li.appendChild(b); layersBox.appendChild(li);
        want(img, Object.assign({}, l.spec, { style: Object.assign({}, l.spec.style, { bgOn: false, bg: st.mix.bg }) }), 0);
      });
      bUp.disabled = st.sel >= L.length - 1; bDown.disabled = st.sel <= 0; bDel.disabled = L.length < 2;
      bAddLayer.disabled = L.length >= 6;
      frame.value = st.mix.w + 'x' + st.mix.h;
      if (!frame.value) frame.selectedIndex = 0;
    }
    function drawPlace() {
      if (st.mode !== 'mix') return;
      var l = st.mix.layers[st.sel];
      place.innerHTML = PLACE.map(function (d) {
        var v = d[0] === 'turn' ? l.turn : Math.round(l[d[0]] * 100);
        return '<label class="ss-mini"><span>' + d[1] + '</span><span class="ss-mini-in"><input class="sx-lab-input" type="number" data-pl="' + d[0] + '" min="' + d[2] + '" max="' + d[3] + '" step="1" value="' + v + '"><i aria-hidden="true">' + d[4] + '</i></span></label>';
      }).join('') +
        '<label class="ss-mini wide"><span>Blend</span><select class="sx-lab-select" data-pl="blend">' + S.blends.map(function (b) { return '<option value="' + b + '"' + (b === l.blend ? ' selected' : '') + '>' + b.charAt(0).toUpperCase() + b.slice(1) + '</option>'; }).join('') + '</select></label>' +
        '<label class="ss-mini wide"><span>Fit</span><select class="sx-lab-select" data-pl="fit"><option value="meet"' + (l.fit === 'meet' ? ' selected' : '') + '>Inside the box</option><option value="slice"' + (l.fit === 'slice' ? ' selected' : '') + '>Fill the box</option></select></label>';
    }
    on(layersBox, 'click', function (e) {
      var b = e.target.closest('[data-l]'); if (!b) return;
      st.sel = +b.getAttribute('data-l'); refresh(false);
    });
    function moveLayer(d) {
      var L = st.mix.layers, i = st.sel, j = i + d;
      if (j < 0 || j >= L.length) return;
      mark('move' + Date.now());
      L.splice(j, 0, L.splice(i, 1)[0]); st.sel = j; refresh(false);
    }
    on(bUp, 'click', function () { moveLayer(1); });
    on(bDown, 'click', function () { moveLayer(-1); });
    on(bDel, 'click', function () {
      var L = st.mix.layers; if (L.length < 2) return;
      mark('del' + Date.now());
      L.splice(st.sel, 1); st.sel = Math.max(0, Math.min(st.sel, L.length - 1)); refresh(false); say('Layer removed. Undo brings it back.');
    });
    on(place, 'input', function (e) {
      var k = e.target.getAttribute('data-pl'); if (!k) return;
      var l = st.mix.layers[st.sel], v = e.target.value;
      if (k === 'blend' || k === 'fit') { mark('pl' + Date.now()); l[k] = v; }
      else if (v !== '' && isFinite(+v)) { mark('pl-' + k); l[k] = k === 'turn' ? +v : +v / 100; }
      else return;
      st.mix = S.cleanMix(st.mix);
      render(); drawLayersSoon();
    });
    var layT = 0;
    function drawLayersSoon() { clearTimeout(layT); layT = setTimeout(drawLayers, 300); }
    on(frame, 'change', function () { mark('frame' + Date.now()); var p = frame.value.split('x'); st.mix.w = +p[0]; st.mix.h = +p[1]; render(); });
    /* a partner that suits: line drawings get a solid shape, solid shapes get a fine line texture behind */
    var PARTNER = { line: ['blob', { points: 6, wobble: 0.4 }], fill: ['moire', { type: 'circles', count: 30, offset: 0.12 }] };
    function addLayer(fromShape) {
      var t = target(), F = FAM(t.family), kind = (S.build(t).kind) || F.kind, P = PARTNER[kind === 'line' ? 'line' : 'fill'];
      var sp = S.spec(P[0], { p: P[1], seed: 1 + Math.floor(Math.random() * 9999), style: { palette: t.style.palette } });
      var cs = t.style.colors;
      sp.style = kind === 'line' ? Object.assign(sp.style, { fill: 'solid', colors: [cs[1], cs[2], cs[3], cs[0]], strokeOn: false }) : Object.assign(sp.style, { fill: 'none', strokeOn: true, stroke: cs[1], sw: 2 });
      var layer = { spec: S.clean(sp), x: 0.2, y: 0.2, w: 0.6, h: 0.6, fit: 'meet', opacity: 1, blend: kind === 'line' ? 'multiply' : 'normal', turn: 0 };
      if (fromShape) {
        st.mix = S.cleanMix({ kind: 'mix', name: st.name + ' mix', w: 1000, h: 1000, bg: t.style.bg, bgOn: true, layers: kind === 'line' ? [layer, { spec: t, x: 0.06, y: 0.06, w: 0.88, h: 0.88 }] : [Object.assign(layer, { x: 0, y: 0, w: 1, h: 1, fit: 'slice', opacity: 0.7 }), { spec: t, x: 0.12, y: 0.12, w: 0.76, h: 0.76 }] });
        st.mode = 'mix'; st.sel = 0; st.spec = null; st.name = st.mix.name; st.pick = '';
      } else { st.mix.layers.push(layer); st.mix = S.cleanMix(st.mix); st.sel = st.mix.layers.length - 1; }
    }
    on(bAddLayer, 'click', function () { if (st.mix.layers.length >= 6) { say('A mix holds up to six layers.'); return; } mark('add' + Date.now()); addLayer(false); refresh(true); say('Layer added. Pick its family under Shape family.'); });
    on(bMixit, 'click', function () { mark('mix' + Date.now()); addLayer(true); refresh(true); say('Now a mix of two styles. Pick a layer to change it.'); });

    /* ---------- Shape controls ---------- */
    var optT = 0;
    function fmtVal(d, v) { return d.fmt === 'pct' ? Math.round(v * 100) + '%' : d.fmt === 'deg' ? (Math.round(v * 100) / 100) + '°' : String(Math.round(v * 1000) / 1000); }
    /* a setting whose useful range depends on another one (Twist on the number of points) */
    function limited(d, p) { if (!d.lim) return d; var r = d.lim(p), o = Object.assign({}, d); o.min = r[0]; o.max = r[1]; return o; }
    function relimit(skip) {
      var t = target(), F = FAM(t.family), p = null;
      F.params.forEach(function (d0) {
        if (!d0.lim || d0.id === skip) return;
        var d = limited(d0, t.p), r = doc.getElementById('sp-' + d.id), n = doc.getElementById('sp-' + d.id + '-n'), v = t.p[d.id], w = Math.max(d.min, Math.min(d.max, v));
        if (!r) return;
        r.min = d.min; r.max = d.max; if (n) { n.min = d.min; n.max = d.max; }
        if (w !== v) { p = p || Object.assign({}, t.p); p[d.id] = w; }
        r.value = w; if (n) n.value = w; r.setAttribute('aria-valuetext', fmtVal(d, w)); fillRange(r);
      });
      if (p) setTarget({ family: t.family, p: p, seed: t.seed, style: t.style });
    }
    function drawParams() {
      var t = target(), F = FAM(t.family);
      params.innerHTML = F.params.map(function (d0) {
        var d = limited(d0, t.p), id = 'sp-' + d.id, v = Math.max(d.min, Math.min(d.max, t.p[d.id]));
        if (d.options) {
          var many = d.options.length > 12, cur = (d.options.filter(function (o) { return String(o[0]) === String(v); })[0] || [])[1] || '';
          return '<div class="sx-lab-field ss-optfield"><span class="ss-lab-t" id="' + id + '-l">' + esc(d.label) + ' <em>' + esc(cur) + '</em></span>' +
            '<div class="ss-opts' + (many ? ' is-many' : d.options.length <= 3 ? ' is-few' : '') + '" role="radiogroup" aria-labelledby="' + id + '-l" data-opt="' + d.id + '">' +
            d.options.map(function (o) { var on = String(o[0]) === String(v); return '<button type="button" role="radio" aria-checked="' + on + '" tabindex="' + (on ? 0 : -1) + '" data-v="' + esc(o[0]) + '" title="' + esc(o[1]) + '" aria-label="' + esc(o[1]) + '"><span class="ss-opt-pic"><img alt="" width="120" height="120"></span><span class="ss-opt-n">' + esc(o[1]) + '</span></button>'; }).join('') + '</div></div>';
        }
        var k = d.fmt === 'pct' ? 100 : 1, nv = Math.round(v * k * 1000) / 1000, pct = d.max > d.min ? (v - d.min) / (d.max - d.min) * 100 : 0;
        return '<div class="sx-lab-field ss-slider"><div class="ss-slider-h"><label for="' + id + '">' + esc(d.label) + '</label><span class="ss-num"><input class="ss-n" type="number" inputmode="decimal" id="' + id + '-n" data-p="' + d.id + '" data-k="' + k + '" min="' + d.min * k + '" max="' + d.max * k + '" step="' + d.step * k + '" value="' + nv + '" aria-label="' + esc(d.label) + ', exact value">' +
          (d.fmt === 'pct' ? '<i>%</i>' : d.fmt === 'deg' ? '<i>°</i>' : '') + '</span></div><input class="ss-range" type="range" id="' + id + '" data-p="' + d.id + '" min="' + d.min + '" max="' + d.max + '" step="' + d.step + '" value="' + v + '" style="--p:' + pct + '%;--t:' + pct + '%" aria-valuetext="' + esc(fmtVal(d, v)) + '"></div>';
      }).join('');
      optThumbs();
      seedRow.hidden = !(F.seeded || F.id === 'tiles' || F.id === 'pieces');
      seed.value = t.seed;
    }
    /* each option shows what it does: the current shape drawn with that option */
    function optThumbs() {
      var t = target();
      params.querySelectorAll('[data-opt]').forEach(function (g) {
        var k = g.getAttribute('data-opt');
        g.querySelectorAll('button').forEach(function (b) {
          var p = Object.assign({}, t.p); p[k] = b.getAttribute('data-v');
          var spec = S.clean({ family: t.family, p: p, seed: t.seed, style: Object.assign({}, t.style, { bgOn: false }, st.mode === 'mix' ? { bg: st.mix.bg } : {}) });
          if (t.family === 'cool' && k === 'shape') { spec.p.count = 1; spec.style.fill = spec.style.fill === 'palette' ? 'solid' : spec.style.fill; }
          inspLazy.watch(b.querySelector('img'), spec, 4);
        });
      });
    }
    function optSoon(ms) { clearTimeout(optT); optT = setTimeout(optThumbs, ms); }
    on(params, 'input', function (e) {
      var x = e.target, k = x.getAttribute('data-p'); if (!k) return;
      var t = target(), F = FAM(t.family), d = F.params.filter(function (y) { return y.id === k; })[0];
      var isN = x.classList.contains('ss-n');
      var v = isN ? (+x.value) / (+x.getAttribute('data-k') || 1) : +x.value;
      if (isN && (x.value === '' || !isFinite(v))) return;
      mark('p-' + k);
      var p = Object.assign({}, t.p); p[k] = v;
      setTarget({ family: t.family, p: p, seed: t.seed, style: t.style });
      var val = target().p[k], r = doc.getElementById('sp-' + k), n = doc.getElementById('sp-' + k + '-n');
      if (r && r !== x) r.value = val;
      if (r) { r.setAttribute('aria-valuetext', fmtVal(d, val)); fillRange(r); }
      if (n && n !== x) n.value = Math.round(val * (+n.getAttribute('data-k') || 1) * 1000) / 1000;
      relimit(k);
      render(); optSoon(350);
    });
    on(params, 'change', function (e) { var x = e.target; if (x.classList && x.classList.contains('ss-n')) x.value = Math.round(target().p[x.getAttribute('data-p')] * (+x.getAttribute('data-k') || 1) * 1000) / 1000; });
    on(params, 'click', function (e) {
      var b = e.target.closest('[data-opt] button'); if (!b) return;
      var g = b.parentNode, k = g.getAttribute('data-opt'), t = target(), p = Object.assign({}, t.p);
      if (String(t.p[k]) === b.getAttribute('data-v')) return;
      mark('o' + Date.now());
      p[k] = b.getAttribute('data-v');
      setTarget({ family: t.family, p: p, seed: t.seed, style: t.style });
      g.querySelectorAll('button').forEach(function (x) { var on = x === b; x.setAttribute('aria-checked', String(on)); x.tabIndex = on ? 0 : -1; });
      var lab = doc.getElementById('sp-' + k + '-l'); if (lab) lab.querySelector('em').textContent = b.getAttribute('title');
      render(); optSoon(200);
    });
    on(params, 'keydown', function (e) {
      var b = e.target.closest('[data-opt] button'); if (!b) return;
      var d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (!d) return;
      e.preventDefault();
      var all = [].slice.call(b.parentNode.children), n = all[(all.indexOf(b) + d + all.length) % all.length];
      n.focus(); n.click();
    });
    on(seed, 'change', function () { var v = Math.max(1, Math.min(999999, Math.round(+seed.value) || 1)); seed.value = v; mark('seed' + Date.now()); var t = target(); setTarget(Object.assign({}, t, { seed: v })); render(); optSoon(200); });
    on(bReseed, 'click', function () { mark('seed' + Date.now()); var t = target(); setTarget(Object.assign({}, t, { seed: 1 + Math.floor(Math.random() * 999998) })); seed.value = target().seed; render(); optSoon(200); });

    /* ---------- Resets, one per section ---------- */
    function baseTarget() {
      if (st.mode === 'mix') return isMix(base) && base.layers[st.sel] ? base.layers[st.sel].spec : null;
      return isMix(base) ? null : base;
    }
    function resetShape() {
      var t = target(), b = baseTarget(), d = b && b.family === t.family ? b : famPic(t.family);
      mark('reset' + Date.now());
      setTarget({ family: t.family, p: clone(d.p), seed: d.seed, style: t.style });
      drawParams(); render(); say('Shape settings are back.');
    }
    function resetStyle(keys, msg) {
      var t = target(), b = baseTarget(), src = b ? b.style : S.spec(t.family, { style: { palette: t.style.palette } }).style, patch = {};
      keys.forEach(function (k) { patch[k] = clone(src[k]); });
      mark('reset' + Date.now());
      setStyle(patch); say(msg);
    }
    function resetBack() {
      mark('reset' + Date.now());
      if (st.mode === 'mix') { if (isMix(base)) { st.mix.bg = base.bg; st.mix.bgOn = base.bgOn; } drawStyle(); render(); }
      else { var b = baseTarget(), src = b ? b.style : S.spec(target().family).style; setStyle({ bg: src.bg, bgOn: src.bgOn }); }
      say('Backdrop is back.');
    }
    function resetPlace() {
      if (st.mode !== 'mix') return;
      var b = isMix(base) && base.layers[st.sel], l = st.mix.layers[st.sel];
      mark('reset' + Date.now());
      ['x', 'y', 'w', 'h', 'opacity', 'blend', 'fit', 'turn'].forEach(function (k) { l[k] = b ? b[k] : { x: 0.2, y: 0.2, w: 0.6, h: 0.6, opacity: 1, blend: 'normal', fit: 'meet', turn: 0 }[k]; });
      st.mix = S.cleanMix(st.mix); drawPlace(); drawLayers(); render(); say('Layer position is back.');
    }

    /* ---------- Colour and line ---------- */
    function radios(box, cb) {
      on(box, 'click', function (e) { var b = e.target.closest('[role="radio"]'); if (b && box.contains(b)) cb(b.getAttribute('data-v')); });
      on(box, 'keydown', function (e) {
        var d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (!d) return;
        var all = [].slice.call(box.querySelectorAll('[role="radio"]')), i = all.indexOf(doc.activeElement); if (i < 0) return;
        e.preventDefault(); var n = all[(i + d + all.length) % all.length]; n.focus(); cb(n.getAttribute('data-v'));
      });
    }
    function setRadios(box, v) { box.querySelectorAll('[role="radio"]').forEach(function (b) { var on = (b.getAttribute('data-v') || b.getAttribute('data-f')) === String(v); b.setAttribute('aria-checked', String(on)); b.tabIndex = on ? 0 : -1; }); }
    radios(palBox, function (v) {
      var P = S.palettes.filter(function (x) { return x.id === v; })[0]; if (!P) return;
      mark('pal' + Date.now());
      if (st.mode === 'mix') {
        /* a palette on a mix recolours every layer and the frame, so the layers stay in one family of colours */
        st.mix.bg = P.bg;
        st.mix.layers.forEach(function (l) { l.spec = S.clean(Object.assign({}, l.spec, { style: Object.assign({}, l.spec.style, { palette: P.id, colors: P.colors.slice(), bg: P.bg, stroke: l.spec.style.fill === 'none' ? P.colors[0] : P.colors[1] }) })); });
        refresh(false); say(P.name + ' on every layer.'); return;
      }
      setStyle({ palette: P.id, colors: P.colors.slice(), bg: P.bg, stroke: P.colors[0] });
    });
    cIn.forEach(function (inp, i) { on(inp, 'input', function () { mark('c' + i); var c = target().style.colors.slice(); c[i] = inp.value.toUpperCase(); setStyle({ colors: c }); }); });
    on(cBg, 'input', function () { mark('cbg'); if (st.mode === 'mix') { st.mix.bg = cBg.value.toUpperCase(); st.mix.bgOn = true; drawStyle(); render(); } else setStyle({ bg: cBg.value.toUpperCase(), bgOn: true }); });
    on(bgOn, 'change', function () { mark('bgon' + Date.now()); if (st.mode === 'mix') { st.mix.bgOn = bgOn.checked; drawStyle(); render(); } else setStyle({ bgOn: bgOn.checked }); });
    on(cLine, 'input', function () { mark('cline'); setStyle({ stroke: cLine.value.toUpperCase(), strokeOn: true }); });
    on(lineOn, 'change', function () { mark('lineon' + Date.now()); setStyle({ strokeOn: lineOn.checked }); });
    function setStyle(patch) { var t = target(); setTarget({ family: t.family, p: t.p, seed: t.seed, style: Object.assign({}, t.style, patch) }); drawStyle(); render(); optSoon(300); }
    function drawStyle() {
      var s = target().style, mix = st.mode === 'mix';
      setRadios(palBox, s.palette); fillSeg.set(s.fill); dashSeg.set(s.dash);
      cIn.forEach(function (inp, i) { inp.value = s.colors[i].toLowerCase(); });
      cBg.value = (mix ? st.mix.bg : s.bg).toLowerCase();
      cLine.value = s.stroke.toLowerCase();
      bgOn.checked = mix ? st.mix.bgOn : s.bgOn;
      bgRow.classList.toggle('is-off', !bgOn.checked);
      lineOn.checked = s.strokeOn;
      sw.set(s.sw); angle.set(s.angle);
      angle.el.hidden = s.fill !== 'linear';
      lineRows.hidden = !s.strokeOn;
    }

    /* ---------- Drawing ---------- */
    var raf = 0, slow = 0, lastSvg = '', busyT = 0, famT = 0;
    function heavy() { return heavyOf(current()); }
    function render() {
      if (heavy()) { clearTimeout(slow); clearTimeout(busyT); busyT = setTimeout(function () { art.classList.add('is-busy'); }, 300); slow = setTimeout(paint, 120); return; }
      if (!raf) raf = requestAnimationFrame(function () { raf = 0; paint(); });
    }
    function paint() {
      var t = target(), F = FAM(t.family), x = current();
      clearTimeout(busyT);
      try { lastSvg = S.svg(x, { title: st.name }); } catch (e) { console.error(e); art.classList.remove('is-busy'); return; }
      art.innerHTML = lastSvg;
      art.classList.remove('is-busy');
      var svg = art.firstElementChild;
      if (svg) { svg.removeAttribute('width'); svg.removeAttribute('height'); svg.setAttribute('aria-hidden', 'true'); svg.setAttribute('focusable', 'false'); }
      art.classList.toggle('has-bg', isMix(x) ? !!x.bgOn : !!x.style.bgOn);
      art.setAttribute('aria-label', st.name + ' preview');
      $eqName.textContent = st.mode === 'mix' ? st.name + ', layer: ' + F.name : (st.name && st.name !== F.name ? st.name + ' · ' + F.name : F.name);
      $meta.textContent = 'SVG, ' + kb(lastSvg.length);
      $formula.textContent = F.eq;
      $note.textContent = st.mode === 'mix' && st.note ? st.note : F.note;
      root.setAttribute('data-mode', st.mode);
      favButton();
      save();
      clearTimeout(famT); famT = setTimeout(function () { want(famNowImg, Object.assign({}, t, { style: Object.assign({}, t.style, { bgOn: false }, st.mode === 'mix' ? { bg: st.mix.bg } : {}) }), 0); }, 160);
    }
    function famUI() {
      var t = target(), F = FAM(t.family), mix = st.mode === 'mix';
      setRadios(famBox, t.family);
      famNow.querySelector('#ss-fam-name').textContent = F.name;
      famNow.querySelector('#ss-fam-sub').textContent = F.group + ', ' + (F.kind === 'line' ? 'line drawing' : 'filled shape');
      famNow.setAttribute('aria-label', 'Shape family: ' + F.name + '. Change family');
      famHint.textContent = mix ? 'The family of the selected layer. 24 families to pick from.' : '24 families, each one idea from maths. Change family shows them all as pictures.';
      secTitle(famBody, mix ? 'Family of this layer' : 'Shape family');
      want(famNowImg, Object.assign({}, t, { style: Object.assign({}, t.style, { bgOn: false }, st.mode === 'mix' ? { bg: st.mix.bg } : {}) }), 0);
    }
    function modeUI() {
      var mix = st.mode === 'mix';
      secEl(layBody).hidden = !mix;
      secEl(placeBody).hidden = !mix;
      famSec.classList.toggle('is-key', !mix);
      bMixit.hidden = mix;
      secTitle(colBody, mix ? 'Colours of this layer' : 'Colours');
      secTitle(backBody, mix ? 'Backdrop of the frame' : 'Backdrop');
    }
    function histUI() { bUndo.disabled = !past.length; bRedo.disabled = !future.length; }
    function refresh(swap) {
      modeUI(); famUI(); drawLayers(); drawPlace(); drawParams(); drawStyle(); histUI();
      if (swap && !reduced()) { art.classList.remove('is-swap'); void art.offsetWidth; art.classList.add('is-swap'); }
      render();
    }

    /* ---------- Randomise: a designed look that passes the quality gate ---------- */
    function randomise() {
      mark('rand' + Date.now());
      setTarget(S.random(target()));
      if (st.mode === 'shape') st.pick = '';
      refresh(true); markLib();
      say('A new ' + FAM(target().family).name.toLowerCase() + ' look. Undo goes back.');
    }

    /* ---------- Favourites ---------- */
    function same(a, b) { try { return JSON.stringify(isMix(a) ? S.cleanMix(a) : S.clean(a)) === JSON.stringify(isMix(b) ? S.cleanMix(b) : S.clean(b)); } catch (e) { return false; } }
    function favOf(x) { for (var i = 0; i < favs.length; i++) if (isMix(favs[i].data) === isMix(x) && same(favs[i].data, x)) return favs[i]; return null; }
    function toggleFav(x, name) {
      var f = favOf(x);
      if (f) favs = favs.filter(function (y) { return y !== f; });
      else favs.unshift({ id: 'fav-' + Date.now().toString(36) + Math.floor(Math.random() * 1e4).toString(36), name: name || st.name, data: clone(isMix(x) ? S.cleanMix(x) : S.clean(x)), at: Date.now() });
      favs = favs.slice(0, 200);
      store(FAV, favs);
      favButton(); drawLib();
      return !f;
    }
    function favButton() { var on = !!favOf(current()); bFav.setAttribute('aria-pressed', String(on)); setLabel(bFav, on ? 'Saved to favourites' : 'Save to favourites'); var s = bFav.querySelector('.ss-bs'); if (s) s.textContent = on ? 'Saved' : 'Save'; }

    /* ---------- Footer: Copy SVG, Download (format and size), Add to design ---------- */
    function fileName(ext) { var n = (st.name || 'shape').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'shape'; return n + (st.mode === 'shape' ? '-' + st.spec.seed : '') + '.' + ext; }
    function currentSvg() { return S.svg(current(), { title: st.name }); }
    function png(px) {
      var svg = currentSvg(), img = new Image();
      return new Promise(function (ok, bad) {
        img.onload = function () {
          var w = img.naturalWidth || 1000, h = img.naturalHeight || 1000, k = px / Math.max(w, h), c = doc.createElement('canvas');
          c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
          var g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(img, 0, 0, c.width, c.height);
          c.toBlob(function (b) { if (b) ok(b); else bad(new Error('This browser could not make the PNG.')); }, 'image/png');
        };
        img.onerror = function () { bad(new Error('This browser could not draw the shape.')); };
        img.src = dataUrl(svg);
      });
    }
    function download(blob, name) {
      if (IT.download) return IT.download(blob, name, { quiet: true });
      var a = doc.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; doc.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
    }
    function morph(b, text) {
      var span = b.querySelector('.ss-bl') || b, was = span.getAttribute('data-was') || span.textContent;
      span.setAttribute('data-was', was); span.textContent = text; b.classList.add('is-done');
      clearTimeout(b._t); b._t = setTimeout(function () { span.textContent = span.getAttribute('data-was'); span.removeAttribute('data-was'); b.classList.remove('is-done'); }, 1500);
    }
    function copy() {
      var svg = currentSvg();
      if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(svg).then(function () { return svg; });
      var t = doc.createElement('textarea'); t.value = svg; t.style.position = 'fixed'; t.style.opacity = '0'; doc.body.appendChild(t); t.select();
      var ok = false; try { ok = doc.execCommand('copy'); } catch (e) { /* refused below */ } t.remove();
      return ok ? Promise.resolve(svg) : Promise.reject(new Error('This browser does not allow copying here.'));
    }
    var bCopy = button('Copy SVG', { id: 'ss-copy', icon: 'copy', title: 'Copy the SVG code', run: function (e, b) { copy().then(function () { morph(b, 'Copied!'); say('SVG code copied. Paste it into any design tool or web page.'); }, function (err) { say(err.message); }); } });
    var fmtWrap = el('label', 'ss-fmtwrap');
    fmtWrap.appendChild(el('span', 'ss-sr', 'Format and size'));
    var fmt = el('select', 'sx-lab-select ss-fmt'); fmt.id = 'ss-fmt';
    [['svg', 'SVG, any size'], ['1024', 'PNG, 1024 px'], ['2048', 'PNG, 2048 px'], ['4096', 'PNG, 4096 px']].forEach(function (o) { var x = el('option', null, o[1]); x.value = o[0]; fmt.appendChild(x); });
    fmtWrap.appendChild(fmt);
    var bDl = button('Download SVG', { id: 'ss-dl', icon: 'download', run: function (e, b) {
      if (fmt.value === 'svg') { download(new Blob([currentSvg()], { type: 'image/svg+xml' }), fileName('svg')); morph(b, 'Saved'); say('Saved ' + fileName('svg') + ' to Downloads.'); return; }
      var px = +fmt.value;
      b.disabled = true;
      png(px).then(function (blob) { b.disabled = false; download(blob, fileName('png')); morph(b, 'Saved'); say('Saved a ' + px + ' px PNG to Downloads.'); }, function (err) { b.disabled = false; say(err.message); });
    } });
    on(fmt, 'change', function () { setLabel(bDl, fmt.value === 'svg' ? 'Download SVG' : 'Download PNG'); });
    sh.footLeft.appendChild(bCopy); sh.footLeft.appendChild(fmtWrap); sh.footLeft.appendChild(bDl);
    var addLabel = opts.addLabel || 'Add to design';
    var bAdd = button(addLabel, { id: 'ss-studio', icon: 'plus', kind: 'primary', run: function () { add(); } });
    sh.footRight.appendChild(status); sh.footRight.appendChild(bAdd);
    if (sh.page) {
      var headAdd = button(addLabel, { icon: 'plus', kind: 'primary', cls: 'ss-studio-head', run: function () { add(); } });
      sh.actions.appendChild(headAdd);
    }
    on(bSheet, 'click', function () { var s = target().style; download(new Blob([S.sheet(s)], { type: 'image/svg+xml' }), 'tile-pieces-' + s.palette + '.svg'); morph(bSheet, 'Saved'); say('Saved the tile piece set to Downloads.'); });

    function toStudio() {
      var svg = currentSvg(), x = current(), w, h;
      if (isMix(x)) { w = x.w; h = x.h; } else { var bx = S.build(x).box; w = bx.w; h = bx.h; }
      if (svg.length > 195000) return Promise.reject(new Error('This is too detailed to hand over. Lower the detail, or download the SVG and add it in the studio.'));
      var rec = { blob: new Blob([svg], { type: 'image/svg+xml' }), meta: { kind: 'svg', svg: svg, name: st.name, w: w, h: h }, at: Date.now() };
      var kv = global.LE && global.LE.safe && global.LE.safe.kv;
      if (kv) return kv.set('handoff', rec).then(function () { try { localStorage.setItem('le-handoff-at', String(Date.now())); } catch (e) { /* the record is enough */ } return rec; }, function () { throw new Error('This browser cannot pass the shape to the studio. Download the SVG instead.'); });
      return new Promise(function (ok, bad) {
        if (!global.indexedDB) return bad(new Error('This browser cannot pass the shape to the studio. Download the SVG instead.'));
        var req = indexedDB.open('localeditor', 1);
        req.onupgradeneeded = function () { if (!req.result.objectStoreNames.contains('kv')) req.result.createObjectStore('kv'); };
        req.onerror = function () { bad(req.error); };
        req.onsuccess = function () {
          try {
            var db = req.result, tx = db.transaction('kv', 'readwrite');
            tx.objectStore('kv').put(rec, 'handoff');
            tx.oncomplete = function () { db.close(); try { localStorage.setItem('le-handoff-at', String(Date.now())); } catch (e) { /* the record is enough */ } ok(rec); };
            tx.onerror = function () { bad(tx.error); };
          } catch (e) { bad(e); }
        };
      });
    }
    function add() {
      var x = current();
      if (opts.onAdd) {
        var box = isMix(x) ? { w: x.w, h: x.h } : S.build(x).box, svg = currentSvg();
        if (svg.length > 195000) { say('This is too detailed for a design. Lower the detail, or download the SVG.'); return; }
        opts.onAdd(svg, { name: st.name, w: box.w, h: box.h, data: clone(x), family: isMix(x) ? 'mix' : x.family });
        return;
      }
      bAdd.disabled = true;
      toStudio().then(function () { location.assign((doc.documentElement.getAttribute('data-root') || '../../') + 'studio/?from=shapes'); }, function (e) { bAdd.disabled = false; say(e && e.message ? e.message : 'That could not be passed to the studio.'); });
    }

    /* ---------- Keys: undo and redo inside the studio, R, Escape for the family picker ---------- */
    function typing(t) { return t && (/TEXTAREA|SELECT/.test(t.tagName) || t.isContentEditable || (t.tagName === 'INPUT' && !/^(range|checkbox|radio|color|button)$/.test(t.type))); }
    function onKey(e) {
      if (!root.isConnected) return;
      var t = e.target, mod = e.ctrlKey || e.metaKey, k = e.key;
      if (k === 'Escape' && sheetOpen()) { e.preventDefault(); e.stopPropagation(); closeSheet(); return; }
      if (k === 'Escape' && root.classList.contains('lib-open')) { e.preventDefault(); e.stopPropagation(); sh.openLib(false); return; }
      if (typing(t)) return;
      if (mod && !e.altKey && (k === 'z' || k === 'Z')) { e.preventDefault(); e.stopPropagation(); if (e.shiftKey) redo(); else undo(); return; }
      if (mod && !e.altKey && (k === 'y' || k === 'Y')) { e.preventDefault(); e.stopPropagation(); redo(); return; }
      if (!mod && !e.altKey && (k === 'r' || k === 'R')) { e.preventDefault(); randomise(); }
    }
    on(embed ? sh.card : doc, 'keydown', onKey);

    /* ---------- Start ---------- */
    lineSec.open = FAM(target().family).kind === 'line';
    refresh(false);
    paint();
    drawLib();
    setZoom(1);
    stateEl.setAttribute('data-state', 'ready');
    /* the family pictures, ready before the picker opens */
    var warmT = setTimeout(function () {
      S.families.forEach(function (F) { if (!F.heavy) warm(famPic(F.id), 60); });
      warmT = setTimeout(function () { S.families.forEach(function (F) { if (F.heavy) warm(famPic(F.id), 60); }); }, 1200);
    }, 400);
    cleanups.push(function () { clearTimeout(warmT); });

    var api = {
      get: function () { return clone(current()); },
      set: function (x, meta) { mark('set' + Date.now()); load(clone(x), meta || {}); base = clone(current()); refresh(false); paint(); markLib(); return clone(current()); },
      svg: currentSvg, png: png, copy: copy, toStudio: toStudio, add: add, undo: undo, redo: redo, randomise: randomise,
      openFamilies: openSheet, closeFamilies: function () { closeSheet(true); },
      favs: function () { return favs.slice(); },
      state: function () { return { mode: st.mode, sel: st.sel, name: st.name, undo: past.length, redo: future.length, families: sheetOpen() }; },
      say: say
    };
    api.destroy = function () { cleanups.forEach(function (f) { f(); }); libLazy.stop(); inspLazy.stop(); famLazy.stop(); if (sh.page) host.innerHTML = ''; };
    if (!embed) global.LEShapeLab = api;
    return api;
  }
  global.LEShapeStudio = { mount: mount };
  var page = doc.getElementById('ss');
  if (page) mount(page, {});
})(window);
