/* JustEdit: deferred modules (LE.modules). What loads when, the options and how to add a module: docs/LOADING.md. */
(function () {
  'use strict';
  var LE = window.LE = window.LE || {};
  if (LE.modules) return;
  /* Read at call time: le-studio-panels.js starts a fresh LEStudioPanels object. */
  function Ps() { return (window.LEStudioPanels = window.LEStudioPanels || {}); }
  function hooks() { var P = Ps(); return (P._hooks = P._hooks || {}); }
  var mods = [];
  var byId = {};
  var chain = Promise.resolve();
  var ready = { fired: false, arg: undefined, at: 0 };
  var warm = { started: false, done: false };
  var listeners = [];

  /* ahead: a module fetched before anyone asked for it (idle, warm-up, a pointer resting on a button). Its 'le-load' event
     says so, and le-feedback.js never counts it as the work of the control that was pressed last. */
  var ahead = 0;
  function warmNeed(id) { ahead++; try { return need(id); } finally { ahead--; } }
  function emit(id, state, err) {
    var d = { id: id, state: state, error: err ? String((err && err.message) || err) : null, ahead: ahead > 0 };
    listeners.slice().forEach(function (fn) { try { fn(d); } catch (e) {} });
    try { window.dispatchEvent(new CustomEvent('le-load', { detail: d })); } catch (e) {}
  }
  /* Downloads side by side, runs in order. The moment a module is asked for, its files (and its dependencies' files) start
     downloading together as preload hints; the chain below still runs them one after another, each from the copy that
     has already arrived. Without the hints a file was requested only when the one before it had run, so a set of five
     paid five round trips in a row (docs/LOADING.md, "The mechanism"). A hint that fails is dropped: the real tag then
     asks the network itself and reports the error as before. */
  var hints = {};
  var canHint = (function () {
    try { var l = document.createElement('link'); return !!(l.relList && l.relList.supports && l.relList.supports('preload')); } catch (e) { return false; }
  })();
  /* At most HINT_AHEAD hinted files download at once, taken in the order they were asked for (a module's dependencies
     first). A page that asks for many modules together (Expert mode brings dozens) would otherwise start every file at
     once, and on a slow link the ones it needs first would share the line with all the rest: Expert's first load went
     from 5.1 to 9.1 s on Fast 3G that way. A window of four still removes the one-after-another wait. */
  var HINT_AHEAD = 4, hintQ = [], hintBusy = 0;
  function hintDone(l) {
    if (!l || l._leDone) return;
    l._leDone = true;
    if (l._leOn) { hintBusy--; pumpHints(); }
  }
  function startHint(l) {
    l._leOn = true;
    hintBusy++;
    document.head.appendChild(l);
  }
  function pumpHints() {
    while (hintBusy < HINT_AHEAD && hintQ.length) {
      var l = hintQ.shift();
      if (l._leDone || hints[l.href0] !== l) continue;
      startHint(l);
    }
  }
  function unhint(href) {
    var l = hints[href];
    if (!l) return;
    delete hints[href];
    hintDone(l);
    if (l.parentNode) l.parentNode.removeChild(l);
  }
  /* now: start at once, outside the window (the files of a linked panel, which the person is waiting for) */
  function hint(href, as, now) {
    if (!canHint || !href || hints[href] || !document.head) return;
    var l = document.createElement('link');
    l.rel = 'preload';
    l.as = as;
    l.href = href;
    l.href0 = href;
    l.setAttribute('data-le-hint', '1');
    l.onload = function () { hintDone(l); };
    l.onerror = function () { hintDone(l); unhint(href); };
    hints[href] = l;
    if (now) startHint(l); else { hintQ.push(l); pumpHints(); }
  }
  /* Side by side only when someone is waiting: a module the page asked for as it started (a ?param, #hash or when()), or
     one asked for within 2 s of a tap or key. A module fetched in the background (at idle, ahead of use) keeps the old
     one-after-another pace, so a burst of them never takes the line, or the main thread, from what the person opened. */
  var bootNow = 0, lastInput = 0;
  ['pointerdown', 'keydown'].forEach(function (n) { window.addEventListener(n, function () { lastInput = Date.now(); }, true); });
  function urgent() { return bootNow > 0 || Date.now() - lastInput < 2000; }
  function hintModule(m, seen, now) {
    seen = seen || {};
    if (!m || m.loaded || seen[m.id]) return;
    seen[m.id] = 1;
    m.deps.forEach(function (d) { hintModule(byId[d], seen, now); });
    if (m.css && !document.querySelector('link[data-le-css="' + m.css.replace(/"/g, '') + '"]')) hint(m.css, 'style', now);
    hint(m.src, 'script', now);
  }
  /* A link that opens a panel (/studio/?tool=collage, /pdf-studio/?panel=documents): the panel's module starts downloading
     while the map is read, not when the studio has booted and opens the panel. It still runs only when asked for. */
  var linked = (function () {
    try { var q = new URLSearchParams(location.search); return q.get('tool') || q.get('panel') || ''; } catch (e) { return ''; }
  })();
  /* The module that owns the linked panel, or that draws the linked app inside the Apps panel (wrap: { apps: fn }). */
  function linksTo(m) {
    if (Object.prototype.hasOwnProperty.call(m.panels, linked)) return true;
    try { return typeof m.wrap.apps === 'function' && !!m.wrap.apps({ app: linked }, null); } catch (e) { return false; }
  }
  /* One tag per module. It resolves when the file has run, and what a module needs done on arrival (landed, below) is
     done in the tag's own load event, in the same task as the file ran. So a file that arrives after its wait was given
     up (see within) still becomes a working module, and asking again while it is on its way waits for the same tag
     instead of running the file twice. The chain inserts tags one at a time, which is what keeps them in order; the tag
     itself is async, so one that never answers cannot hold back the files asked for after it (in-order tags would). */
  function script(m) {
    if (m.tagP) return m.tagP;
    var src = m.src;
    return (m.tagP = new Promise(function (resolve, reject) {
      var s = document.createElement('script'), t0 = Date.now();
      markSeen();
      s.src = src;
      s.async = true;
      s.setAttribute('data-le-deferred', '1');
      s.onload = function () { unhint(src); try { landed(m, t0); } catch (e) { console.error(e); } resolve(); };
      /* A failed tag is removed, so the next try asks the network again instead of reusing the error. */
      s.onerror = function () { unhint(src); m.tagP = null; if (s.parentNode) s.parentNode.removeChild(s); reject(new Error('Could not load ' + src)); };
      document.body.appendChild(s);
    }));
  }
  /* A file that does not answer is given up on after a while (20 s; window.LE_LOAD_TIMEOUT_MS for tests): the wait fails
     like a refused download, so the panel says so with Try again and the files queued behind it go ahead. A phone on a
     weak signal otherwise sat on "Opening…" for good, and so did every tool opened after it (docs/PANELS.md). */
  function loadLimit() { return typeof window.LE_LOAD_TIMEOUT_MS === 'number' ? window.LE_LOAD_TIMEOUT_MS : 20000; }
  function within(p, what) {
    return new Promise(function (resolve, reject) {
      var t = setTimeout(function () { var e = new Error('No answer for ' + what); e.code = 'timeout'; reject(e); }, loadLimit());
      p.then(function (v) { clearTimeout(t); resolve(v); }, function (e) { clearTimeout(t); reject(e); });
    });
  }
  function style(href) {
    var have = document.querySelector('link[data-le-css="' + href.replace(/"/g, '') + '"]');
    if (have && have.getAttribute('data-le-ok') === '1') return Promise.resolve();
    if (have && have.parentNode) have.parentNode.removeChild(have);
    return new Promise(function (resolve, reject) {
      var l = document.createElement('link');
      l.rel = 'stylesheet';
      l.href = href;
      l.setAttribute('data-le-css', href);
      l.onload = function () { unhint(href); l.setAttribute('data-le-ok', '1'); resolve(); };
      l.onerror = function () { unhint(href); if (l.parentNode) l.parentNode.removeChild(l); reject(new Error('Could not load ' + href)); };
      document.head.appendChild(l);
    });
  }
  function ctx() { var c = window.LEStudio; return c && c.scene ? c : null; }
  function list(v) { return v == null ? [] : Array.isArray(v) ? v : [v]; }
  /* Hooks a module adds are run once when it arrives. "Added by it" = not seen before: every hook that exists is marked
     just before a module's file is asked for and again once its own have run. (By identity, not by position in the
     list: files can now arrive out of the order they were asked in.) */
  var seenHooks = {};
  function seenSet(name) { return seenHooks[name] || (seenHooks[name] = new WeakSet()); }
  function markSeen() { var H = hooks(); Object.keys(H).forEach(function (k) { var set = seenSet(k); (H[k] || []).forEach(function (fn) { set.add(fn); }); }); }
  function takeNew(name) {
    var set = seenSet(name);
    return (hooks()[name] || []).filter(function (fn) { if (set.has(fn)) return false; set.add(fn); return true; });
  }
  function runNew(name, args, fns) {
    (fns || takeNew(name)).forEach(function (fn) { try { fn.apply(null, args); } catch (e) { console.error(e); } });
  }
  /* A module's file has run. */
  function landed(m, t0) {
    if (m.loaded) return;
    m.loaded = true;
    m.state = 'loaded';
    m.error = null;
    m.ms = Date.now() - t0;
    var c = ctx();
    if (c) {
      /* The studio already fired 'init' (and maybe 'ready'): run the hooks this module added, once. */
      runNew('init', [c]);
      if (ready.fired) runNew('ready', [c, ready.arg]);
      (m.replay || []).forEach(function (name) {
        var q = (m.buffered && m.buffered[name]) || [], fns = takeNew(name);
        q.forEach(function (args) { runNew(name, [c].concat(args), fns); });
      });
      chromeSoon(m);
      var open = c.S && c.S.panel;
      if (open && (m.panels[open] || m.rerender.indexOf(open) >= 0 || m.wrap[open]) && c.renderPanel) try { c.renderPanel(true); } catch (e) { console.error(e); }
    }
    markSeen();
    m.buffered = null;
    if (typeof m.after === 'function') try { m.after(c); } catch (e) { console.error(e); }
    emit(m.id, 'loaded');
  }

  /* The rail (and the toolbar, for modules with retool) is redrawn once for a burst of arriving modules, not once per
     module: opening a panel or the first selection brings a dozen or more, one after another, and each redraw replaces
     the rail's buttons, so a tap that landed between two of them had no target. A module that arrives alone redraws at
     once, as before. Inside a burst (another module still loading, or a redraw less than 250 ms ago) the redraw waits
     for a 120 ms gap, at most 400 ms, and never happens between a finger going down and coming up. */
  var chrome = { rail: false, tool: false, t: 0, down: false, at: 0, last: 0, first: 0 };
  function flushChrome() {
    clearTimeout(chrome.t);
    chrome.t = 0;
    /* (a press held for more than 1.5 s is a drag or a long press, not a tap: no longer waited for) */
    if (chrome.down && Date.now() - chrome.at < 1500) { chrome.t = setTimeout(flushChrome, 60); return; }
    var c = ctx();
    var rail = chrome.rail, tool = chrome.tool;
    chrome.rail = chrome.tool = false;
    chrome.last = Date.now();
    chrome.first = 0;
    if (!c) return;
    if (rail && c.renderRail) try { c.renderRail(); } catch (e) {}
    if (tool && c.renderToolbar) try { c.renderToolbar(); } catch (e) {}
  }
  function chromeSoon(m) {
    chrome.rail = true;
    if (m.retool) chrome.tool = true;
    var now = Date.now();
    var busy = mods.some(function (x) { return x !== m && x.state === 'loading'; });
    if (!busy && now - chrome.last > 250 && !chrome.t) { flushChrome(); return; }
    if (!chrome.first) chrome.first = now;
    clearTimeout(chrome.t);
    chrome.t = setTimeout(flushChrome, now - chrome.first >= 400 ? 0 : 120);
  }
  window.addEventListener('pointerdown', function () { chrome.down = true; chrome.at = Date.now(); }, true);
  ['pointerup', 'pointercancel'].forEach(function (n) {
    /* After the click that follows the release. */
    window.addEventListener(n, function () { setTimeout(function () { chrome.down = false; }, 0); }, true);
  });
  /* Loads one module and its deps. Files run in the order they were asked for (one chain), so a dependency always runs first;
     their downloads all start now (hint), side by side. */
  function need(id) {
    var m = byId[id];
    if (!m) return Promise.reject(new Error('Unknown module ' + id));
    if (m.p) return m.p;
    if (m.loaded) return (m.p = Promise.resolve());   /* (its file arrived after its wait had been given up) */
    var deps = m.deps.map(function (d) { return need(d); });
    if (urgent()) hintModule(m);
    m.state = 'loading';
    m.tries = (m.tries || 0) + 1;
    emit(m.id, 'loading');
    /* Two limits (within): one on this module's own turn in the chain, so a file that never answers lets the next one
       go; one on the whole wait, turn in the queue included, so the person who asked is never kept longer than that. */
    var p = within(Promise.all(deps).then(function () {
      return (chain = chain.catch(function () {}).then(function () {
        if (m.loaded) return;
        /* (what happens when the file has run: landed, above) */
        return within((m.css ? style(m.css) : Promise.resolve()).then(function () { return m.loaded ? null : script(m); }), m.label || m.id);
      }));
    }), m.label || m.id);
    m.p = p;
    p.catch(function (err) {
      console.warn(err && err.message ? err.message : err);
      /* Never cache a failure: the next need() (a retry, or the next tap) tries again. */
      m.p = null;
      m.state = 'error';
      m.error = err;
      emit(m.id, 'error', err);
    });
    return p;
  }
  /* Everything a document (a project with pages, or one page) needs before it is drawn: modules whose doc() test says so. */
  function forDoc(x) {
    if (!x) return Promise.resolve([]);
    var pages = Array.isArray(x.pages) ? x.pages : [x];
    var ids = mods.filter(function (m) {
      if (m.loaded || typeof m.doc !== 'function') return false;
      try { return !!m.doc(pages, x); } catch (e) { return false; }
    }).map(function (m) { return m.id; });
    if (!ids.length) return Promise.resolve([]);
    /* A document still opens when a module cannot load (offline and not kept): it draws, and the feature asks again on use. */
    return Promise.all(ids.map(function (id) { return need(id).catch(function () {}); })).then(function () { return ids; });
  }

  /* ---------- Placeholders: a panel frame at once, a skeleton, then the real panel; plain words and Retry on failure ---------- */
  function skeleton(body, label) {
    var el = document.createElement('div');
    el.className = 'le-load-wait';
    el.setAttribute('role', 'status');
    el.setAttribute('aria-busy', 'true');
    el.innerHTML = '<span class="skel skel-row"></span><span class="skel skel-cards"></span><p class="sx-note le-load-msg">Opening…</p>';
    body.appendChild(el);
    var slow = setTimeout(function () { var p = el.querySelector('.le-load-msg'); if (p && el.isConnected) p.textContent = 'Downloading ' + (label || 'this tool') + '…'; }, 800);
    return { el: el, done: function () { clearTimeout(slow); if (el.parentNode) el.parentNode.removeChild(el); } };
  }
  function failed(c, body, m, retry) {
    var box = document.createElement('div');
    box.className = 'le-load-error';
    box.setAttribute('role', 'alert');
    var offline = navigator.onLine === false;
    var empty = c && c.ui && c.ui.empty ? c.ui.empty('This could not open', offline ? 'You are offline and this part is not kept on this device yet. Connect and try again. Your design is safe.' : 'It did not download. Check your connection and try again. Your design is safe.') : null;
    if (empty) box.appendChild(empty);
    else box.innerHTML = '<p class="sx-note">This could not open. Check your connection and try again.</p>';
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'btn btn-ghost btn-sm le-load-retry';
    b.textContent = 'Try again';
    b.onclick = function () { if (box.parentNode) box.parentNode.removeChild(box); retry(); };
    box.appendChild(b);
    body.appendChild(box);
  }
  function placeholder(m, id, title) {
    var P = Ps(), base = P[id];
    var spec = {
      title: title || (base && base.title) || id, eyebrow: (base && base.eyebrow) || 'Studio', __lePlaceholder: m.id,
      rail: base && base.rail, sheet: base && base.sheet,
      render: function (c, body, o) {
        var q = m.queue;
        var stub = null, queued = [];
        if (q && c.S) { stub = function () { queued.push(arguments); }; c.S[q] = stub; }
        if (m.loaded && Ps()[id] === spec && !base) { body.appendChild(Object.assign(document.createElement('p'), { className: 'sx-note', textContent: 'This panel is not available here.' })); return; }
        var go = function () {
          var sk = skeleton(body, m.label || spec.title);
          need(m.id).then(function () {
            sk.done();
            if (Ps()[id] === spec) Ps()[id] = base || spec;
            if (c.S && c.S.panel === id) c.renderPanel();
            if (stub && c.S[q] && c.S[q] !== stub) queued.forEach(function (a) { c.S[q].apply(null, a); });
          }, function () {
            sk.done();
            if (c.S && c.S.panel === id) failed(c, body, m, go);
          });
        };
        go();
      }
    };
    return spec;
  }
  /* Wrap an existing panel so that some of its views (o.app === 'batch', for example) wait for the module. */
  function wrapPanel(m, id, test) {
    var P = Ps(), base = P[id];
    if (!base || typeof base.render !== 'function') return;
    P[id] = Object.assign({}, base, {
      render: function (c, body, o) {
        if (m.loaded || !test(o || {}, c)) return base.render.apply(this, arguments);
        var go = function () {
          var sk = skeleton(body, m.label);
          need(m.id).then(function () { sk.done(); if (c.S && c.S.panel === id) c.renderPanel(); }, function () { sk.done(); if (c.S && c.S.panel === id) failed(c, body, m, go); });
        };
        go();
      }
    });
  }
  /* A command (data-cmd) a deferred module registers: the stub loads the module, then runs the real command. */
  function cmdStub(m, name) {
    var P = Ps();
    var C = P._cmds = P._cmds || {};
    if (C[name]) return;
    var stub = C[name] = function (c, arg, el, e) {
      var got = need(m.id), run = got.then(function () {
        var f = (Ps()._cmds || {})[name];
        if (typeof f !== 'function' || f === stub) return;
        if (el && !el.isConnected) el = document.querySelector('[data-cmd="' + name + (arg != null && arg !== '' ? ':' + arg : '') + '"]') || document.querySelector('[data-cmd^="' + name + '"]') || el;
        return f(c, arg, el, e);
      }, function () { if (c && c.toast) c.toast('That tool did not download. Check your connection and try again.'); });
      run.leLoad = got;   /* le-feedback.js: a second press is held back only while the tool itself downloads */
      return run;
    };
    stub.__leStub = m.id;
  }
  /* A hook that is the trigger to load (the first selection loads the modules that add selection tools), and hooks whose
     calls are kept and replayed once the module is there (a shortcut pressed before it arrived). */
  function hookTriggers(m) {
    var H = hooks();
    m.on.forEach(function (name) {
      (H[name] = H[name] || []).push(function () { if (!m.loaded && !m.p && ctx()) warmNeed(m.id).catch(function () {}); });
    });
    m.replay.forEach(function (name) {
      (H[name] = H[name] || []).push(function (c) {
        if (m.loaded) return;
        var b = m.buffered = m.buffered || {};
        var q = b[name] = b[name] || [];
        if (q.length < 10) q.push([].slice.call(arguments, 1));
        if (!m.p) need(m.id).catch(function () {});
      });
    });
  }
  function trackReady() {
    var H = hooks();
    var list0 = H.ready = H.ready || [];
    if (list0.some(function (f) { return f.__leReady; })) return;
    var f = function (c, r) {
      ready.fired = true; ready.arg = r; ready.at = Date.now();
      scheduleWarm();
    };
    f.__leReady = true;
    list0.unshift(f);
  }

  /* ---------- Warm-up: after the first interaction, when idle, the modules most people open next ---------- */
  function conn() {
    var c = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
    if (!c) return { metered: false };
    var slow = /^(slow-2g|2g|3g)$/.test(c.effectiveType || '');
    return { metered: !!(c.saveData || c.type === 'cellular' || slow) };
  }
  function canWarm() {
    if (navigator.onLine === false) return 'offline';
    if (conn().metered) return 'metered';
    if (navigator.deviceMemory && navigator.deviceMemory < 2) return 'low-memory';
    try { if (LE.perf && LE.perf.level && LE.perf.level() === 'low') return 'low-memory'; } catch (e) {}
    try { if (LE.downloads && LE.downloads.mode && LE.downloads.mode() !== 'auto') return 'ask-mode'; } catch (e) {}
    if (window.LE_LOAD_NO_WARM) return 'off';
    return '';
  }
  function usage() {
    try { if (LE.downloads && LE.downloads.usage) return LE.downloads.usage() || {}; } catch (e) {}
    try { return (JSON.parse(localStorage.getItem('le-downloads-usage') || 'null') || {}).f || {}; } catch (e) { return {}; }
  }
  function score(m, u) {
    var month = Date.now() - 30 * 864e5;
    return m.features.reduce(function (s, f) { var r = u[f]; return s + (r && r.last > month ? r.n : 0); }, 0);
  }
  function warmOrder() {
    var u = usage();
    return mods.filter(function (m) { return typeof m.idle === 'number' && !m.loaded; })
      .map(function (m) { return { m: m, s: score(m, u) }; })
      .sort(function (a, b) { return b.s - a.s || a.m.idle - b.m.idle; })
      .map(function (x) { return x.m; });
  }
  function idle(fn, t) { if (window.requestIdleCallback) requestIdleCallback(fn, { timeout: t || 2000 }); else setTimeout(fn, 250); }
  function runWarm() {
    if (warm.done) return;
    var why = canWarm();
    if (why) { warm.skipped = why; return; }
    var next = warmOrder().filter(function (m) { return !m.p && (m.tries || 0) < 2; })[0];
    if (!next) { warm.done = true; return; }
    idle(function () {
      warmNeed(next.id).then(function () { idle(runWarm, 3000); }, function () { idle(runWarm, 3000); });
    }, 3000);
  }
  /* Starts on the first pointer, key or touch after the app is interactive, or a few seconds after it, whichever is first. */
  function scheduleWarm() {
    if (warm.started) return;
    warm.started = true;
    var go = function () {
      if (warm.go) return;
      warm.go = true;
      ['pointerdown', 'keydown', 'touchstart'].forEach(function (t) { window.removeEventListener(t, go, true); });
      idle(runWarm, 3000);
    };
    ['pointerdown', 'keydown', 'touchstart'].forEach(function (t) { window.addEventListener(t, go, true); });
    setTimeout(go, LE_WARM_AFTER());
  }
  function LE_WARM_AFTER() { return typeof window.LE_LOAD_WARM_MS === 'number' ? window.LE_LOAD_WARM_MS : 5000; }
  function param(names) {
    var q;
    try { q = new URLSearchParams(location.search); } catch (e) { return false; }
    return names.some(function (n) { return q.has(n); });
  }

  LE.modules = {
    /* defer({ id, src, css, deps, label, panels, wrap, rerender, queue, cmds, on, replay, retool, doc, param, hash, when, idle,
               features, after }): docs/LOADING.md, "Options". */
    defer: function (m) {
      m = Object.assign({ panels: {}, wrap: {}, rerender: [], deps: [] }, m || {});
      if (!m.id || !m.src || byId[m.id]) return;
      if (Array.isArray(m.panels)) { var o = {}; m.panels.forEach(function (id) { o[id] = ''; }); m.panels = o; }
      m.deps = list(m.deps);
      m.on = list(m.on);
      m.replay = list(m.replay);
      m.cmds = list(m.cmds);
      m.features = list(m.features).concat(Object.keys(m.panels).map(function (p) { return 'studio.' + p; }));
      m.state = 'waiting';
      byId[m.id] = m;
      mods.push(m);
      trackReady();
      Object.keys(m.panels).forEach(function (id) { Ps()[id] = placeholder(m, id, m.panels[id]); });
      Object.keys(m.wrap).forEach(function (id) { wrapPanel(m, id, m.wrap[id]); });
      m.cmds.forEach(function (n) { cmdStub(m, n); });
      hookTriggers(m);
      var now = false;
      try { now = (m.param && param(list(m.param))) || (m.hash && m.hash.test(location.hash || '')) || (typeof m.when === 'function' && m.when()); } catch (e) {}
      if (now) { bootNow++; try { need(m.id).catch(function () {}); } finally { bootNow--; } }
      else if (linked && linksTo(m)) {
        hintModule(m, null, true);
        /* The studio did not open that panel after all (a tool this screen does not offer): take the hints away. */
        setTimeout(function () { if (!m.loaded && !m.p) { unhint(m.src); if (m.css) unhint(m.css); } }, 20000);
      }
    },
    need: need,
    /* need(id) for something nobody is waiting for yet (idle, hover): no pressed control shows a wait for it. */
    warm: warmNeed,
    /* need(ids...) for several; resolves when all are there. */
    needAll: function (ids) { return Promise.all(list(ids).map(need)); },
    forDoc: forDoc,
    has: function (id) { return !!byId[id]; },
    loaded: function (id) { return !!(byId[id] && byId[id].loaded); },
    state: function (id) { return byId[id] ? byId[id].state : null; },
    on: function (fn) { listeners.push(fn); return function () { listeners = listeners.filter(function (x) { return x !== fn; }); }; },
    /* The studio calls this once it is interactive (its 'ready' hook does it for the Design Studio). */
    interactive: function (arg) { if (!ready.fired) { ready.fired = true; ready.arg = arg; ready.at = Date.now(); } scheduleWarm(); },
    warmStatus: function () { return { started: warm.started, running: !!warm.go, done: warm.done, skipped: warm.skipped || canWarm() || null, order: warmOrder().map(function (m) { return m.id; }) }; },
    list: function () { return mods.map(function (m) { return { id: m.id, label: m.label || '', src: m.src, css: m.css || null, deps: m.deps.slice(), loaded: !!m.loaded, state: m.state, idle: typeof m.idle === 'number' ? m.idle : null }; }); }
  };
})();
