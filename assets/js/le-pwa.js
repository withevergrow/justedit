/* JustEdit install, updates and storage manager. Loaded on every page by the loader at the end of app.js.
   Public API: window.LEPwa (listed at the bottom). People never see the words "service worker", "cache" or
   "IndexedDB": the UI talks about app files, downloads, designs and versions. */
(function () {
  'use strict';
  if (window.LEPwa) return;

  var root = document.documentElement;
  var BASE = root.getAttribute('data-root') || '';
  var KB = 1024;
  var MB = 1024 * 1024;
  var DAY = 864e5;
  var CACHES = { app: 'le-app-', fonts: 'le-fonts-v1', savedFonts: 'le-fonts-saved-v1', assets: 'le-assets-v1', photos: 'le-photos-v1', models: 'le-models-v1', share: 'le-share-v1' };
  var DOWNLOADS = [CACHES.fonts, CACHES.assets, CACHES.photos];
  var KEY = { state: 'le-pwa', limits: 'le-pwa-limits', packs: 'le-pwa-packs' };
  var DATABASES = ['le-projects', 'le-project-cards', 'justedit', 'le-signatures', 'le-stock-cache', 'le-gallery'];
  /* Photo search answers kept on this device (le-stock.js, IndexedDB le-stock-cache): their size, and clearing them. The
     storage manager lists them; "Forget what I use" and "Free up space" clear them. Works whether or not le-stock.js is
     loaded on this page. */
  function stockDb(fn) {
    /* Answers once, always: null when the browser has no storage, throws, refuses, or stays silent (Safari can leave an
       open unanswered; 4 s is the limit, and a connection that arrives later is closed). */
    return new Promise(function (give) {
      var req, made = false, done = false, idb = null;
      var timer = setTimeout(function () { resolve(null); }, 4000);
      function resolve(v) { if (done) return; done = true; clearTimeout(timer); give(v); }
      function shut(d) { try { d.close(); } catch (e) {} }
      try { idb = window.indexedDB; } catch (e) {}
      if (!idb) { resolve(null); return; }
      try { req = idb.open('le-stock-cache'); } catch (e) { resolve(null); return; }
      req.onupgradeneeded = function () { made = true; };
      req.onsuccess = function () {
        var d = req.result;
        if (done) { shut(d); return; }
        if (made || !d.objectStoreNames.contains('answers')) { shut(d); if (made) { try { idb.deleteDatabase('le-stock-cache'); } catch (e) {} } resolve(null); return; }
        try {
          var t = d.transaction('answers', fn.mode), out = fn(t.objectStore('answers'));
          t.oncomplete = function () { shut(d); resolve(out && 'result' in out ? out.result : true); };
          t.onerror = function (e) { try { if (e && e.preventDefault) e.preventDefault(); } catch (x) {} };
          t.onabort = function () { shut(d); resolve(null); };
        } catch (e) { shut(d); resolve(null); }
      };
      req.onerror = function (e) { try { if (e && e.preventDefault) e.preventDefault(); } catch (x) {} resolve(null); };
      req.onblocked = function () { resolve(null); };
    });
  }
  function stockCacheBytes() {
    var f = function (os) { return os.getAll(); };
    f.mode = 'readonly';
    return stockDb(f).then(function (all) { return (all || []).reduce(function (n, r) { return n + ((r && r.bytes) || 0); }, 0); });
  }
  function clearStockCache() {
    var f = function (os) { os.clear(); };
    f.mode = 'readwrite';
    var mine = window.LE && LE.stock && LE.stock.clearCache ? Promise.resolve(LE.stock.clearCache()).catch(function () {}) : Promise.resolve();
    return mine.then(function () { return stockDb(f); }).then(function () {
      try { window.dispatchEvent(new CustomEvent('le-stock-cache-cleared')); } catch (e) {}
      return true;
    });
  }
  window.LE = window.LE || {};
  window.LE.clearStockCache = clearStockCache;
  window.LE.stockCacheBytes = stockCacheBytes;
  var early = window.__lePwaEarly || (window.__lePwaEarly = { prompt: null, installed: false });

  /* ---------- Small helpers ---------- */
  function lsGet(k, d) { try { var v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } }
  function lsSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { reportQuotaError(e); return false; } }
  function state(patch) {
    var s = lsGet(KEY.state, {}) || {};
    if (patch) { Object.keys(patch).forEach(function (k) { s[k] = patch[k]; }); lsSet(KEY.state, s); }
    return s;
  }
  function fmt(n) {
    n = Math.max(0, Number(n) || 0);
    if (n < MB) return (n ? Math.max(1, Math.round(n / KB)) : 0) + ' KB';
    if (n < 1024 * MB) return (n < 10 * MB ? (Math.round(n / MB * 10) / 10) : Math.round(n / MB)) + ' MB';
    return (Math.round(n / (1024 * MB) * 10) / 10) + ' GB';
  }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function h(html) { var t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; }
  function ago(t) {
    if (!t) return 'never';
    var d = Date.now() - t;
    if (d < 60e3) return 'just now';
    if (d < 3600e3) return Math.round(d / 60e3) + ' min ago';
    if (d < DAY) return Math.round(d / 3600e3) + ' h ago';
    if (d < 2 * DAY) return 'yesterday';
    if (d < 60 * DAY) return Math.round(d / DAY) + ' days ago';
    return new Date(t).toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' });
  }
  function pretty(slug) { return String(slug || '').replace(/[-_]+/g, ' ').replace(/\b\w/g, function (c) { return c.toUpperCase(); }); }
  function plural(n, one, many) { return n + ' ' + (n === 1 ? one : (many || one + 's')); }
  function sum(list, key) { return list.reduce(function (a, x) { return a + (key ? x[key] || 0 : x || 0); }, 0); }
  function tier() {
    if (window.LE && LE.device && LE.device.tier) { try { return LE.device.tier(); } catch (e) {} }
    var mem = navigator.deviceMemory || 8;
    var cores = navigator.hardwareConcurrency || 8;
    if (mem <= 2 || (mem <= 3 && cores <= 4)) return 'older';
    if (Math.min(screen.width, screen.height) < 900) return 'modern';
    return 'desktop';
  }
  var bus = {};
  function on(name, fn) { (bus[name] = bus[name] || []).push(fn); return function () { bus[name] = (bus[name] || []).filter(function (f) { return f !== fn; }); }; }
  function emit(name, data) {
    (bus[name] || []).slice().forEach(function (fn) { try { fn(data); } catch (e) { console.warn(e); } });
    try { window.dispatchEvent(new CustomEvent('le-pwa:' + name, { detail: data })); } catch (e) {}
  }
  function toast(msg) {
    /* An open sheet sits in the top layer, above the shell's toast, so speak from inside it. */
    var host = document.querySelector('dialog.lp-sheet[open]');
    if (!host && window.IT && IT.say) { IT.say(msg, 3200); return; }
    host = host || document.body;
    var el = host.querySelector('.lp-toast') || host.appendChild(h('<div class="lp-toast" role="status" aria-live="polite"></div>'));
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(el._t);
    el._t = setTimeout(function () { el.classList.remove('show'); }, 3200);
  }
  function need(src, ready) {
    if (ready()) return Promise.resolve();
    return new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      s.src = BASE + src;
      s.onload = function () { if (ready()) resolve(); else reject(new Error('Could not load ' + src)); };
      s.onerror = function () { reject(new Error('Could not load ' + src)); };
      document.head.appendChild(s);
    });
  }
  function needProject() { return need('assets/js/le-project.js', function () { return !!(window.LE && LE.project && LE.project.gc); }); }
  function needZip() { return need('assets/js/le-engine.js', function () { return !!(window.LE && LE.zip); }); }
  function download(blob, name) {
    if (window.IT && IT.download) { IT.download(blob, name); return; }
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
  }

  /* ---------- Platform and install ---------- */
  function platform() {
    var u = navigator.userAgent || '';
    var ios = /iPad|iPhone|iPod/.test(u) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    if (/FBAN|FBAV|FB_IAB|FBIOS|Instagram|LinkedInApp|Snapchat|musical_ly|BytedanceWebview|MicroMessenger|Pinterest|Line\/\d|GSA\//.test(u)) return 'in-app';
    if (ios) return /CriOS|FxiOS|EdgiOS|OPiOS/.test(u) ? 'ios-other' : 'ios-safari';
    if (/Android/i.test(u)) return /Firefox/i.test(u) ? 'android-firefox' : /SamsungBrowser/.test(u) ? 'android-samsung' : 'android';
    if (/Firefox/i.test(u)) return 'desktop-firefox';
    if (/Macintosh/.test(u) && /Safari/.test(u) && !/Chrome|Chromium|Edg\//.test(u)) return 'mac-safari';
    return 'desktop';
  }
  function standalone() {
    try {
      if (window.matchMedia('(display-mode: standalone), (display-mode: minimal-ui), (display-mode: fullscreen), (display-mode: window-controls-overlay)').matches) return true;
    } catch (e) {}
    return navigator.standalone === true;
  }
  /* ---------- Three apps from one site (docs/INSTALL.md) ----------
     "JustEdit" (everything, scope /), "JustEdit Design Studio" (scope /studio/) and "JustEdit PDF Studio" (scope /pdf-studio/).
     Pages link the suite's manifest; choosing a single studio switches the link, and Chromium then offers a fresh
     install prompt for that app (checked in Chromium 153, docs/INSTALL.md). Paths are relative to the site root. */
  var APPS = {
    suite: { name: 'JustEdit', short: 'JustEdit', title: 'Everything', manifest: 'manifest.webmanifest', scope: '', start: '', about: 'The Design Studio, the PDF Studio and every tool, in one app.' },
    design: { name: 'JustEdit Design Studio', short: 'Design Studio', title: 'Design Studio only', manifest: 'manifest-design.webmanifest', scope: 'studio/', start: 'studio/?app=design', about: 'Photos, layouts, collages and text. Opens straight into the Design Studio.' },
    pdf: { name: 'JustEdit PDF Studio', short: 'PDF Studio', title: 'PDF Studio only', manifest: 'manifest-pdf.webmanifest', scope: 'pdf-studio/', start: 'pdf-studio/?app=pdf', about: 'Sign, fill, organise and protect PDFs. Opens straight into the PDF Studio.' }
  };
  var APP_IDS = ['suite', 'design', 'pdf'];
  function siteUrl(rel) { return new URL(BASE + (rel || ''), location.href); }
  function inScope(app, url) {
    var u = url ? new URL(url, location.href) : location;
    return u.pathname.indexOf(siteUrl(APPS[app].scope).pathname) === 0;
  }
  /* The single studio whose page this is (pre-selected in the chooser), else the suite. */
  function pageApp() { return inScope('pdf') ? 'pdf' : inScope('design') ? 'design' : 'suite'; }
  function manifestLink() {
    var l = document.querySelector('link[rel="manifest"]');
    if (!l) { l = document.createElement('link'); l.rel = 'manifest'; l.href = BASE + APPS.suite.manifest; document.head.appendChild(l); }
    return l;
  }
  function linkedApp() {
    var href = (document.querySelector('link[rel="manifest"]') || {}).href || '';
    var m = /manifest-(design|pdf)\.webmanifest/.exec(href);
    return m ? m[1] : 'suite';
  }
  var pageManifest = null;
  /* Point the page at one app's manifest. Safari reads it (and the home-screen title) when the person adds the page. */
  function linkManifest(app) {
    if (pageManifest == null) pageManifest = linkedApp();
    var l = manifestLink();
    var want = siteUrl(APPS[app].manifest).href;
    if (l.href !== want) { l.href = want; early.prompt = null; early.promptFor = null; }
    var t = document.querySelector('meta[name="apple-mobile-web-app-title"]');
    if (!t) { t = document.createElement('meta'); t.name = 'apple-mobile-web-app-title'; document.head.appendChild(t); }
    t.setAttribute('content', APPS[app].short);
  }
  function restoreManifest() { if (pageManifest && linkedApp() !== pageManifest) linkManifest(pageManifest); }
  /* Which app this window is: the start page of each app carries ?app=, kept for the life of the window. */
  var WIN_KEY = 'le-pwa-window-app';
  function currentApp() {
    if (!standalone()) return null;
    var v = null;
    try { v = sessionStorage.getItem(WIN_KEY); } catch (e) {}
    return APPS[v] ? v : null;
  }
  function noteWindowApp() {
    if (!standalone()) return;
    var q = new URLSearchParams(location.search).get('app');
    var v = null;
    try { v = sessionStorage.getItem(WIN_KEY); } catch (e) {}
    if (APPS[q]) v = q;
    if (!APPS[v]) {
      /* No marker (opened from a link): the most specific installed app whose pages include this one. */
      var known = Object.keys(state().apps || {});
      v = ['pdf', 'design'].filter(function (a) { return known.indexOf(a) >= 0 && inScope(a); })[0] || 'suite';
    }
    try { sessionStorage.setItem(WIN_KEY, v); } catch (e) {}
    /* First launch of an app this browser did not see being installed (Safari's Add to Home Screen): remember it now. */
    if (!(state().apps || {})[v]) recordInstall(v, true);
  }
  /* The apps installed from this browser, as far as it can know: what it saw installed (appinstalled, or a launch), and the
     app this window is. A prompt the browser offers again for an app means that app was removed since. */
  function installedApps() {
    var s = state();
    var list = Object.keys(s.apps || {}).filter(function (a) { return APPS[a]; });
    if (!list.length && s.installedAt) list = ['suite']; /* installed before there were three apps */
    if (early.prompt && early.promptFor && !standalone()) list = list.filter(function (a) { return a !== early.promptFor; });
    var cur = currentApp();
    if (cur && list.indexOf(cur) < 0) list.push(cur);
    return list;
  }
  function isInstalled(app) {
    if (app) return installedApps().indexOf(app) >= 0;
    return standalone() || !!early.installed || installedApps().length > 0;
  }
  /* Nothing left to offer: this is an app window, or the whole suite is installed (it holds both studios). */
  function nothingToInstall() { return standalone() || installedApps().indexOf('suite') >= 0; }
  function installKind() { return nothingToInstall() ? 'installed' : early.prompt ? 'prompt' : platform(); }
  function canInstall() { var k = installKind(); return k !== 'installed' && k !== 'desktop-firefox'; }
  function refreshInstall() {
    var k = installKind();
    root.classList.toggle('le-pwa-installed', k === 'installed');
    root.classList.toggle('le-pwa-can-install', canInstall());
    root.classList.toggle('le-pwa-no-install', !canInstall());
    root.setAttribute('data-le-install-state', k === 'installed' ? 'installed' : k === 'prompt' ? 'prompt' : 'help');
    [].forEach.call(document.querySelectorAll('.install-btn'), function (b) { b.classList.toggle('show', canInstall()); });
  }
  var promptWaiters = [];
  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault();
    early.prompt = e;
    early.promptFor = linkedApp();
    early.seen = true;
    refreshInstall();
    emit('installable', { kind: 'prompt', app: early.promptFor });
    promptWaiters.splice(0).forEach(function (fn) { fn(); });
  });
  /* Resolves with a prompt for that app's manifest, or null when the browser offers none within ms. */
  function promptFor(app, ms) {
    if (early.prompt && early.promptFor === app) return Promise.resolve(early.prompt);
    return new Promise(function (resolve) {
      var done = false;
      var t = setTimeout(function () { if (!done) { done = true; resolve(null); } }, ms || 4000);
      (function wait() {
        promptWaiters.push(function () {
          if (done) return;
          if (early.promptFor === app) { done = true; clearTimeout(t); resolve(early.prompt); } else wait();
        });
      })();
    });
  }
  var pendingApp = null;
  function recordInstall(app, quiet) {
    app = APPS[app] ? app : 'suite';
    var s = state();
    var apps = s.apps || {};
    if (!apps[app]) apps[app] = Date.now();
    state({ apps: apps, installedAt: s.installedAt || Date.now() });
    /* What stays offline follows the installed app (LE.downloads keeps the choice where the worker can read it). */
    whenDownloads(function (D) { if (D.chooseApp) D.chooseApp(app); });
    refreshInstall();
    emit('installed', { app: app, quiet: !!quiet });
  }
  function whenDownloads(fn) {
    var D = window.LE && LE.downloads;
    if (D && D.__real) { fn(D); return; }
    window.addEventListener('le-downloads-ready', function go() { window.removeEventListener('le-downloads-ready', go); if (window.LE && LE.downloads) fn(LE.downloads); });
  }
  window.addEventListener('appinstalled', function () {
    var app = pendingApp || early.promptFor || linkedApp();
    early.installed = true;
    early.prompt = null;
    pendingApp = null;
    hideNotice('install');
    recordInstall(app);
    toast(APPS[app].name + ' is installed. Find it with your other apps.');
  });

  /* The Install entries (menus, the nudge) open the chooser. Installed already, or inside another app's viewer: as before. */
  function install(opts) {
    var k = installKind();
    if (k === 'installed') { toast((currentApp() ? APPS[currentApp()].name : 'JustEdit') + ' is already installed on this device.'); return Promise.resolve('installed'); }
    if (k === 'in-app') return openInstallHelp('in-app').then(function () { return 'sheet'; });
    return openChooser(opts || {}).then(function () { return 'chooser'; });
  }
  /* Fires the browser's own install prompt for one app. Chromium needs a recent tap; if it has expired, one more tap does it. */
  function firePrompt(ev, app, note) {
    early.prompt = null;
    pendingApp = app;
    refreshInstall();
    return Promise.resolve().then(function () { return ev.prompt(); }).then(function () { return ev.userChoice; }).then(function (choice) {
      var outcome = choice && choice.outcome === 'accepted' ? 'accepted' : 'dismissed';
      if (outcome === 'accepted') recordInstall(app); else { pendingApp = null; snooze(); }
      hideNotice('install');
      refreshInstall();
      return outcome;
    }, function (err) {
      if (err && err.name === 'NotAllowedError') { early.prompt = ev; early.promptFor = app; if (note) note('Ready. Tap Install once more to finish.'); return 'tap-again'; }
      pendingApp = null;
      return 'failed';
    });
  }

  var ICON = {
    share: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12M8 7l4-4 4 4"/><path d="M6 11H5a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-8a1 1 0 0 0-1-1h-1"/></svg>',
    plus: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="4"/><path d="M12 8v8M8 12h8"/></svg>',
    dots: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="5" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="12" cy="19" r="1.6"/></svg>',
    more: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/></svg>',
    menu: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 7h14M5 12h14M5 17h14"/></svg>',
    dock: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="12" rx="2"/><path d="M6 20h12"/><rect x="9" y="17" width="2" height="2"/><rect x="13" y="17" width="2" height="2"/></svg>',
    install: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v11M7 10l5 5 5-5M5 20h14"/></svg>',
    offline: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5a10 10 0 0 1 14 0M8.5 16a5 5 0 0 1 7 0"/><circle cx="12" cy="19.5" r="1"/></svg>',
    open: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 4h6v6M20 4l-9 9"/><path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/></svg>',
    close: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>',
    disk: '<svg viewBox="0 0 24 24" aria-hidden="true"><ellipse cx="12" cy="6" rx="8" ry="3"/><path d="M4 6v6c0 1.7 3.6 3 8 3s8-1.3 8-3V6M4 12v6c0 1.7 3.6 3 8 3s8-1.3 8-3v-6"/></svg>',
    spark: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M6 18l2.5-2.5M15.5 8.5 18 6"/></svg>',
    warn: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3 2 20h20z"/><path d="M12 10v4M12 17h.01"/></svg>',
    shield: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3 5 6v5c0 4.5 3 8.2 7 10 4-1.8 7-5.5 7-10V6z"/><path d="m9 12 2 2 4-4"/></svg>',
    chev: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>',
    ready: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="m8 12.2 2.8 2.8L16.2 9.4"/></svg>'
  };


  /* ---------- The install chooser: three choices, one sentence and a size each ----------
     Browsers with an install prompt (Chromium): the chosen app's manifest is linked, a fresh prompt arrives and is fired from
     the same tap. Browsers without one (Safari, Firefox for Android, Samsung Internet without a prompt): the steps for this
     browser, after linking the chosen manifest; a studio chosen on another page first opens that studio (?install=). */
  function promptCapable() {
    if (early.prompt || early.seen) return true;
    var u = navigator.userAgent || '';
    return /Chrome|Chromium|Edg\//.test(u) && !/iPad|iPhone|iPod|CriOS|EdgiOS/.test(u) && platform() !== 'in-app';
  }
  /* Arriving from the chooser on another page (?install=design): link that app here and finish with one more tap. */
  function installLanding() {
    var q = new URLSearchParams(location.search);
    var app = q.get('install');
    if (!APPS[app]) return;
    q.delete('install');
    var qs = q.toString();
    history.replaceState(null, '', location.pathname + (qs ? '?' + qs : '') + location.hash);
    if (standalone() || (app !== 'suite' && !inScope(app))) return;
    linkManifest(app);
    var name = APPS[app].name;
    openChooser({ app: app, quiet: true, note: promptCapable() ? 'Tap Install to add ' + name + '.' : '' });
  }
  /* In a studio installed on its own, a link to the rest of JustEdit opens outside this app's window: in the whole
     JustEdit or JustEdit PDF Studio when they are installed (Chromium sends new windows to the app that owns the page),
     otherwise in the browser. Offline, a page that is not kept here says so instead of opening an empty window. */
  function crossLinks() {
    document.addEventListener('click', function (e) {
      var cur = currentApp();
      if (!cur || cur === 'suite' || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      var a = e.target && e.target.closest ? e.target.closest('a[href]') : null;
      if (!a || a.hasAttribute('download') || (a.target && a.target !== '_self')) return;
      var u;
      try { u = new URL(a.getAttribute('href'), location.href); } catch (x) { return; }
      if (u.origin !== location.origin || inScope(cur, u.href) || /^\/(sw\.js|__share)/.test(u.pathname)) return;
      e.preventDefault();
      var open = function () { var w = window.open(u.href, '_blank'); if (w) { try { w.opener = null; } catch (x) {} } else location.href = u.href; };
      if (navigator.onLine !== false || !hasCaches()) { open(); return; }
      caches.match(u.href, { ignoreSearch: true }).then(function (hit) {
        if (hit) { open(); return; }
        var what = inScope('pdf', u.href) ? 'The PDF Studio' : inScope('design', u.href) ? 'The Design Studio' : 'That page';
        showNotice('offline', {
          icon: ICON.offline, title: what + ' is not kept offline here',
          text: 'Connect to the internet to open it. To keep it offline, add it in Storage, under Downloads for offline use.',
          tone: 'warn', actions: [{ label: 'Storage', run: function () { openStorage(); } }], ms: 9000
        });
      });
    }, true);
  }

  /* ---------- Notices (one at a time, never over a dialog) ----------
     A small card at the bottom right (bottom, full width, on a phone): the theme's own surface and ink, a tinted icon tile
     whose colour says what kind of news it is (tone), a title, one line, compact actions and a close button. Only an action
     that matters (Update now, Install, Free up space) is filled; the rest are quiet. A notice with ms closes by itself,
     but waits while the pointer rests on it, while it has focus, and while the tab is hidden. Escape closes it. */
  var notice = null;
  var PRIORITY = { unsaved: 5, quota: 4, update: 3, updated: 3, offline: 2, install: 1 };
  var TONE = { unsaved: 'warn', quota: 'err', update: 'info', updated: 'info', offline: 'ok', install: 'info' };
  var noticeN = 0;
  function showNotice(id, o) {
    if (notice && notice.id !== id && PRIORITY[notice.id] > PRIORITY[id]) return null;
    hideNotice(null, true);
    var tone = o.tone || TONE[id] || 'info';
    var tid = 'lp-notice-t' + (++noticeN);
    var el = h('<section class="lp-notice lp-notice-' + id + '" data-tone="' + tone + '" role="' + (tone === 'err' ? 'alert' : 'status') + '" aria-live="' + (tone === 'err' ? 'assertive' : 'polite') + '" aria-labelledby="' + tid + '">' +
      '<span class="lp-notice-ic" aria-hidden="true">' + (o.icon || ICON.spark) + '</span>' +
      '<div class="lp-notice-tx"><b id="' + tid + '">' + esc(o.title) + '</b>' + (o.text ? '<span>' + esc(o.text) + '</span>' : '') + '</div>' +
      '<div class="lp-notice-ac"></div><button type="button" class="lp-x" aria-label="Close">' + ICON.close + '</button></section>');
    var ac = el.querySelector('.lp-notice-ac');
    (o.actions || []).forEach(function (a) {
      var b = h('<button type="button" class="lp-btn lp-btn-sm' + (a.primary ? ' lp-primary' : '') + '">' + esc(a.label) + '</button>');
      b.onclick = function () { if (a.keep !== true) hideNotice(id); a.run(); };
      ac.appendChild(b);
    });
    var close = function () { hideNotice(id); if (o.dismiss) o.dismiss(); };
    el.querySelector('.lp-x').onclick = close;
    el.addEventListener('keydown', function (e) { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); } });
    document.body.appendChild(el);
    var n = notice = { id: id, el: el, left: o.ms || 0, t: 0, since: 0, held: {} };
    if (n.left) {
      /* The clock runs only while nobody is reading it. */
      var run = function () {
        if (notice !== n || n.t || document.hidden || n.held.hover || n.held.focus) return;
        n.since = Date.now();
        n.t = setTimeout(function () { hideNotice(id); }, n.left);
      };
      var pause = function () { if (!n.t) return; clearTimeout(n.t); n.t = 0; n.left = Math.max(1500, n.left - (Date.now() - n.since)); };
      var hold = function (k, v) { n.held[k] = v; if (v) pause(); else run(); };
      el.addEventListener('pointerenter', function (e) { if (e.pointerType !== 'touch') hold('hover', true); });
      el.addEventListener('pointerleave', function () { hold('hover', false); });
      el.addEventListener('focusin', function () { hold('focus', true); });
      el.addEventListener('focusout', function (e) { if (!el.contains(e.relatedTarget)) hold('focus', false); });
      n.vis = function () { if (document.hidden) pause(); else run(); };
      document.addEventListener('visibilitychange', n.vis);
      run();
    }
    requestAnimationFrame(function () { requestAnimationFrame(function () { el.classList.add('show'); }); });
    return el;
  }
  function hideNotice(id, now) {
    if (!notice || (id && notice.id !== id)) return;
    var n = notice;
    notice = null;
    clearTimeout(n.t);
    if (n.vis) document.removeEventListener('visibilitychange', n.vis);
    var el = n.el;
    /* Focus inside a closing notice goes back to the page, not to <body> mid-sentence. */
    if (el.contains(document.activeElement)) { try { document.activeElement.blur(); } catch (e) {} }
    if (now) { el.remove(); return; }
    el.classList.remove('show');
    el.classList.add('is-out');
    setTimeout(function () { el.remove(); }, 200);
  }

  /* ---------- "Never nag": offer to install only after real use, and back off after each "Not now". ---------- */
  var usedHere = false;
  function markUsed() {
    if (usedHere) return;
    usedHere = true;
    var s = state();
    state({ uses: (s.uses || 0) + 1, lastUse: Date.now() });
  }
  function snooze() {
    var s = state();
    state({ snoozedAt: Date.now(), snoozes: (s.snoozes || 0) + 1 });
  }
  function nudgeAllowed() {
    if (!canInstall() || installKind() === 'in-app' || installedApps().length) return false;
    var s = state();
    if ((s.uses || 0) < 2) return false;
    var n = s.snoozes || 0;
    if (n >= 3) return false;
    var wait = n === 0 ? 0 : n === 1 ? 14 * DAY : 60 * DAY;
    if (s.snoozedAt && Date.now() - s.snoozedAt < wait) return false;
    if (s.nudgedAt && Date.now() - s.nudgedAt < DAY) return false;
    return true;
  }
  /* Offered when a job is finished: a file was saved and its card has gone. Never in the middle of one. */
  window.addEventListener('le-done:hidden', function () { setTimeout(maybeNudge, 1200); });
  function maybeNudge() {
    /* a drawer is open on a phone: its buttons stay free; the next saved file asks again */
    if (window.innerWidth < 768 && (document.querySelector('.sx.sheet-open') || (window.PS && PS.S && PS.S.panel))) return;
    if (!usedHere || !nudgeAllowed() || document.querySelector('dialog[open]')) return;
    state({ nudgedAt: Date.now() });
    var prompt = installKind() === 'prompt';
    showNotice('install', {
      icon: ICON.install,
      title: 'Keep JustEdit one tap away',
      text: 'Install it to open like an app and work offline. Free, no store, nothing uploaded.',
      actions: [{ label: prompt ? 'Install' : 'Show me how', run: install, primary: true }, { label: 'Not now', run: snooze }],
      dismiss: snooze,
      ms: 20000
    });
  }
  document.addEventListener('change', function (e) {
    var t = e.target;
    if (t && t.type === 'file' && t.files && t.files.length) markUsed();
  }, true);
  document.addEventListener('drop', function (e) { if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length) markUsed(); }, true);

  /* ---------- Buttons from the shell: [data-le-install], [data-le-storage], and the old controls ---------- */
  window.addEventListener('click', function (e) {
    var t = e.target && e.target.closest ? e.target : null;
    if (!t) return;
    /* The shell no longer handles these; let the click bubble so a drawer can close itself. */
    var inst = t.closest('[data-le-install], .le-install, .install-btn');
    if (inst) { e.preventDefault(); install(); return; }
    var st = t.closest('[data-le-storage]');
    if (st) { e.preventDefault(); openStorage(); }
  }, true);

  /* ---------- Theme colour for the browser bar, light and dark ---------- */
  function syncThemeColor() {
    var meta = document.querySelector('meta[name="theme-color"]:not([media])');
    if (!meta || meta.hasAttribute('data-le-fixed')) return;
    var dark = root.getAttribute('data-theme') === 'dark';
    var c = '';
    try { c = getComputedStyle(root).getPropertyValue('--bg').trim(); } catch (e) {}
    meta.setAttribute('content', c || (dark ? '#141414' : '#FAFAFA'));
  }
  if (window.MutationObserver) new MutationObserver(syncThemeColor).observe(root, { attributes: true, attributeFilter: ['data-theme'] });

  /* ---------- Editors: busy state, saving before an update, memory guard ---------- */
  var editors = [];
  function registerEditor(ed) {
    ed = ed || {};
    editors.push(ed);
    return function () { editors = editors.filter(function (x) { return x !== ed; }); };
  }
  function call(ed, fn) { try { return ed[fn] ? ed[fn]() : undefined; } catch (e) { console.warn(e); return undefined; } }
  function busy() { return usedHere || editors.some(function (ed) { return !!call(ed, 'isBusy'); }); }
  function saveEditors() {
    return Promise.all(editors.map(function (ed) { return Promise.resolve(call(ed, 'save')).catch(function () {}); }));
  }
  var hiddenAt = 0;
  var released = false;
  var guardTimer = 0;
  function guardDelay() { var t = tier(); return t === 'older' ? 20e3 : t === 'modern' ? 45e3 : 120e3; }
  function releaseMemory() {
    if (released) return;
    released = true;
    editors.forEach(function (ed) { call(ed, 'release'); });
    emit('memory', { released: true });
  }
  function restoreMemory() {
    if (!released) return;
    released = false;
    editors.forEach(function (ed) { call(ed, 'restore'); });
    emit('memory', { released: false });
  }
  function memory() {
    var pm = performance && performance.memory;
    return {
      tier: tier(),
      deviceMemoryGB: navigator.deviceMemory || null,
      cores: navigator.hardwareConcurrency || null,
      heapUsed: pm ? pm.usedJSHeapSize : null,
      heapLimit: pm ? pm.jsHeapSizeLimit : null,
      released: released,
      guard: limits().memoryGuard,
      editors: editors.map(function (ed) { return { name: ed.name || 'Editor', stats: call(ed, 'stats') || null }; })
    };
  }

  /* ---------- Updates ---------- */
  var reg = null;
  var waiting = null;
  var applying = false;
  var reloadOnShow = false;
  var hadController = !!(navigator.serviceWorker && navigator.serviceWorker.controller);
  /* ---------- What this page loaded before the worker was in charge ----------
     On a first visit the worker takes a minute or two to download the app; until then nothing the page loads passes
     through it (template pictures and designs, catalog data, the page itself), so none of it would work offline. Once the
     worker is active the page hands it that list ('le-keep'), and it keeps those files where it would have put them.
     Pages opened in this tab before that are remembered for the session (sessionStorage le-pwa-seen, paths only). */
  var navEntry = null;
  try { navEntry = performance.getEntriesByType('navigation')[0] || null; } catch (e) {}
  var startedAlone = !hadController || !!(navEntry && navEntry.workerStart === 0);
  var SEEN_KEY = 'le-pwa-seen';
  function seenPages() {
    var v = [];
    try { v = JSON.parse(sessionStorage.getItem(SEEN_KEY) || '[]') || []; } catch (e) {}
    return Array.isArray(v) ? v.filter(function (p) { return typeof p === 'string' && p.charAt(0) === '/'; }).slice(-20) : [];
  }
  if (startedAlone && navigator.serviceWorker) {
    try {
      var seenNow = seenPages().filter(function (p) { return p !== location.pathname; }).concat(location.pathname).slice(-20);
      sessionStorage.setItem(SEEN_KEY, JSON.stringify(seenNow));
    } catch (e) {}
    /* The browser keeps 250 resource timings by default; the studio and its template picker load more. */
    try { if (performance.setResourceTimingBufferSize) performance.setResourceTimingBufferSize(2000); } catch (e) {}
  }
  function seenUrls() {
    var out = [], have = {};
    function add(u) {
      if (!u || typeof u !== 'string') return;
      var a;
      try { a = new URL(u, location.href); } catch (e) { return; }
      if (a.origin !== location.origin) return;
      a.hash = '';
      if (!have[a.href]) { have[a.href] = 1; out.push(a.href); }
    }
    seenPages().forEach(add);
    var rest = [];
    try { performance.getEntriesByType('resource').forEach(function (r) { rest.push(r.name); }); } catch (e) {}
    [].forEach.call(document.images || [], function (im) { rest.push(im.currentSrc || im.src); });
    /* Data and template pictures first: the list is capped and those are what break offline. */
    var rank = function (u) { return /\/assets\/data\//.test(u) ? 0 : /\/assets\/photos\//.test(u) ? 1 : 2; };
    rest.sort(function (a, b) { return rank(String(a)) - rank(String(b)); }).forEach(add);
    return out.slice(0, 400);
  }
  var keepJob = null;
  function keepWhatWasSeen() {
    if (!startedAlone || !sw()) return Promise.resolve(null);
    if (keepJob) return keepJob;
    keepJob = Promise.race([sw().ready, new Promise(function (r) { setTimeout(function () { r(null); }, 120e3); })]).then(function (r) {
      return r && r.active ? ask(r.active, { type: 'le-keep', urls: seenUrls() }, 60e3) : null;
    }).then(function (res) {
      try { sessionStorage.removeItem(SEEN_KEY); } catch (e) {}
      emit('kept', res || { kept: 0, asked: 0 });
      return res;
    }, function () { return null; });
    return keepJob;
  }
  var updateSnoozed = false;
  /* How often an open tab asks for a new version: ten minutes on the site, at every return to the tab on a local preview. */
  var LOCAL = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
  var CHECK_EVERY = LOCAL ? 0 : 600e3;
  function sw() { return navigator.serviceWorker || null; }
  function ask(worker, msg, ms) {
    return new Promise(function (resolve) {
      if (!worker) { resolve(null); return; }
      var ch = new MessageChannel();
      var t = setTimeout(function () { resolve(null); }, ms || 1500);
      ch.port1.onmessage = function (m) { clearTimeout(t); resolve(m.data); };
      try { worker.postMessage(msg, [ch.port2]); } catch (e) { clearTimeout(t); resolve(null); }
    });
  }
  function watch(r) {
    if (!r || reg === r) return;
    reg = r;
    if (r.waiting && sw().controller) onWaiting(r.waiting);
    r.addEventListener('updatefound', function () {
      var w = r.installing;
      if (!w) return;
      w.addEventListener('statechange', function () {
        if (w.state === 'installed' && sw().controller) onWaiting(w);
      });
    });
    sendLimits();
  }
  function onWaiting(w) {
    waiting = w;
    root.classList.add('le-pwa-update');
    emit('update-ready', {});
    /* Nothing unsaved here: take the new version now (other tabs are asked too). Only a tab with work in progress waits. */
    if (!busy()) { applyIfIdle().then(function (ok) { if (!ok) offerUpdate(); }); return; }
    offerUpdate();
  }
  function offerUpdate() {
    if (!waiting) return;
    if (!updateSnoozed) {
      showNotice('update', {
        icon: ICON.spark,
        title: 'A new version of JustEdit is ready',
        text: busy() ? 'Your work is saved first, then the page reloads.' : 'It takes a second.',
        actions: [{ label: 'Update now', run: update, primary: true }, { label: 'Later', run: function () { updateSnoozed = true; } }],
        dismiss: function () { updateSnoozed = true; }
      });
    }
    if (document.hidden && !busy()) applyIfIdle();
  }
  function applyIfIdle() {
    if (!waiting || applying) return Promise.resolve(false);
    return ask(waiting, { type: 'le-apply-if-idle' }, 3000).then(function (r) { return !!(r && r.applied); });
  }
  function update() {
    if (!waiting) {
      return checkForUpdate().then(function (found) {
        if (!found) toast('JustEdit is up to date.');
        return false;
      });
    }
    applying = true;
    showNotice('updated', { icon: ICON.spark, title: 'Updating…', text: 'Saving your work first.' });
    return saveEditors().then(function () {
      waiting.postMessage({ type: 'le-skip-waiting' });
      setTimeout(function () { location.reload(); }, 5000);
      return true;
    });
  }
  function checkForUpdate() {
    if (!reg) return Promise.resolve(false);
    state({ checkedAt: Date.now() });
    return reg.update().then(function () { return !!(reg.installing || reg.waiting); }, function () { return false; });
  }
  function onControllerChange() {
    if (applying) { location.reload(); return; }
    if (!hadController) { hadController = true; return; }
    waiting = null;
    root.classList.remove('le-pwa-update');
    hideNotice('update');
    if (busy()) {
      showNotice('updated', {
        icon: ICON.spark, title: 'JustEdit was updated in another tab',
        text: 'Your work here is safe. Reload when you are ready.',
        actions: [{ label: 'Save and reload', run: function () { saveEditors().then(function () { location.reload(); }); }, primary: true }, { label: 'Later', run: function () {} }]
      });
    } else if (document.hidden) reloadOnShow = true;
    /* A new version took over and nothing here is unsaved: show it now. */
    else location.reload();
  }
  function onMessage(e) {
    var d = e.data || {};
    if (d.type === 'le-busy?') {
      if (e.ports && e.ports[0]) e.ports[0].postMessage({ busy: busy() });
    } else if (d.type === 'le-installed' && d.first) {
      offlineReady(d.count, d.failed && d.failed.length);
    } else if (d.type === 'le-activated') {
      keepWhatWasSeen();
    }
  }
  /* "Ready to use offline.": once per device (state offlineAt, cleared only with everything else by Erase), after the worker
     is active and has kept what this page already showed, so the words are true when they appear. Quiet: no button that
     asks for anything, closes by itself, never over an open dialog. */
  var readyShown = false;
  function offlineReady(count, failed) {
    if (readyShown || state().offlineAt) return;
    readyShown = true;
    keepWhatWasSeen().then(function () { return appFilesSize(); }).then(function (bytes) {
      emit('offline-ready', { count: count || 0, failed: failed || 0, bytes: bytes || 0 });
      /* Never over an open dialog or sheet (the Download sheet, a picker): wait until it closes, for up to a minute. */
      var tries = 0;
      (function show() {
        if (tries++ < 60 && document.querySelector('dialog[open], [role="dialog"][aria-modal="true"]:not([hidden])')) return void setTimeout(show, 1000);
        /* Counted as told only once it is on screen: someone who moves on to another page first is told there. */
        var told = showNotice('offline', {
          icon: ICON.ready,
          title: 'Ready to use offline.',
          text: (bytes ? 'JustEdit is saved on this device (' + fmt(bytes) + '), so it keeps working without a connection.' : 'JustEdit is saved on this device, so it keeps working without a connection.') + (failed ? ' A few extras download when you first use them.' : ''),
          actions: [{ label: 'Manage storage', run: function () { openStorage(); } }],
          ms: 7000
        });
        if (told) state({ offlineAt: Date.now() });
      })();
    });
  }
  function swInit() {
    var c = sw();
    if (!c) return;
    c.addEventListener('message', onMessage);
    c.addEventListener('controllerchange', onControllerChange);
    if (c.getRegistration) c.getRegistration().then(function (r) { if (r) watch(r); }).catch(function () {});
    c.ready.then(function (r) {
      watch(r);
      keepWhatWasSeen();
      if (!state().offlineAt) offlineReady(0, 0);
    }).catch(function () {});
  }
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) {
      hiddenAt = Date.now();
      clearTimeout(guardTimer);
      if (editors.length && limits().memoryGuard) guardTimer = setTimeout(releaseMemory, guardDelay());
      if (waiting && !busy()) applyIfIdle();
      return;
    }
    clearTimeout(guardTimer);
    restoreMemory();
    if (reloadOnShow && !busy()) { location.reload(); return; }
    if (reg && Date.now() - (state().checkedAt || 0) > CHECK_EVERY) checkForUpdate();
  });
  /* A long-open tab on the site asks too, and so does a tab that comes back online. */
  if (!LOCAL) setInterval(function () { if (reg && !document.hidden) checkForUpdate(); }, CHECK_EVERY);
  window.addEventListener('online', function () { if (reg) checkForUpdate(); });
  window.addEventListener('pagehide', function () { if (waiting && !busy()) applyIfIdle(); });

  /* ---------- Limits ---------- */
  function defaults() {
    var t = tier();
    return {
      budgetMB: t === 'older' ? 150 : t === 'modern' ? 300 : 800,
      versions: t === 'older' ? 10 : t === 'modern' ? 20 : 30,
      packDays: t === 'older' ? 30 : 60,
      autoClean: true,
      memoryGuard: true
    };
  }
  function limits() {
    var d = defaults();
    var s = lsGet(KEY.limits, {}) || {};
    var out = {};
    Object.keys(d).forEach(function (k) { out[k] = s[k] == null ? d[k] : s[k]; });
    return out;
  }
  function setLimits(patch) {
    var s = lsGet(KEY.limits, {}) || {};
    patch = patch || {};
    if (patch.budgetMB != null) s.budgetMB = Math.max(25, Math.min(20000, Math.round(Number(patch.budgetMB) || 0)));
    if (patch.versions != null) s.versions = Math.max(1, Math.min(200, Math.round(Number(patch.versions) || 0)));
    if (patch.packDays != null) s.packDays = Math.max(0, Math.min(3650, Math.round(Number(patch.packDays) || 0)));
    if (patch.autoClean != null) s.autoClean = !!patch.autoClean;
    if (patch.memoryGuard != null) s.memoryGuard = !!patch.memoryGuard;
    lsSet(KEY.limits, s);
    sendLimits();
    syncKeepCount();
    emit('limits', limits());
    return limits();
  }
  /* The "versions kept" setting is the limit LE.project prunes to (not only what trimVersions enforces later). */
  function syncKeepCount() {
    try { if (window.LE && LE.project && typeof LE.project.setKeepCount === 'function') LE.project.setKeepCount(limits().versions); } catch (e) {}
  }
  function sendLimits() {
    var c = sw();
    var target = (reg && reg.active) || (c && c.controller);
    if (!target) return;
    var cap = limits().budgetMB * MB;
    var caps = {};
    DOWNLOADS.forEach(function (n) { caps[n] = cap; });
    try { target.postMessage({ type: 'le-limits', caps: caps }); } catch (e) {}
  }

  /* ---------- Cache Storage readers ---------- */
  function hasCaches() { return typeof caches !== 'undefined'; }
  function entrySize(res) {
    if (!res) return Promise.resolve(0);
    var n = Number(res.headers.get('x-le-bytes')) || Number(res.headers.get('content-length'));
    if (n) return Promise.resolve(n);
    return res.blob().then(function (b) { return b.size; }, function () { return 0; });
  }
  function entryTime(res) {
    return Number(res.headers.get('x-le-at')) || Date.parse(res.headers.get('date') || '') || 0;
  }
  /* Every entry of one cache: { req, url, path, bytes, at } in insertion order (oldest first). */
  function entries(name) {
    if (!hasCaches()) return Promise.resolve([]);
    return caches.has(name).then(function (ok) {
      if (!ok) return [];
      return caches.open(name).then(function (c) {
        return c.keys().then(function (keys) {
          return Promise.all(keys.map(function (k) {
            return c.match(k).then(function (res) {
              return entrySize(res).then(function (n) {
                var u = new URL(k.url);
                return { cache: name, req: k, url: k.url, path: u.pathname, bytes: n, at: res ? entryTime(res) : 0, model: res ? res.headers.get('x-le-model') : null };
              });
            });
          }));
        });
      });
    }).catch(function () { return []; });
  }
  function appCacheNames() {
    if (!hasCaches()) return Promise.resolve([]);
    return caches.keys().then(function (ks) { return ks.filter(function (k) { return k.indexOf(CACHES.app) === 0 || /^it-\d+$/.test(k); }); });
  }
  function appFilesSize() {
    return versions().then(function (v) { return v.current ? entries(v.current) : []; }).then(function (list) { return sum(list, 'bytes'); });
  }
  /* The active and waiting app versions, so cleanup never touches either. */
  function versions() {
    var c = sw();
    var out = { current: null, waiting: null, version: null };
    var active = c && c.controller;
    return Promise.all([ask(active, { type: 'le-version' }, 1200), ask(waiting || (reg && reg.waiting), { type: 'le-version' }, 1200)]).then(function (r) {
      if (r[0]) { out.current = r[0].cache; out.version = r[0].version; }
      if (r[1]) out.waiting = r[1].cache;
      if (out.current) return out;
      return appCacheNames().then(function (names) { names.sort(); out.current = names[names.length - 1] || null; return out; });
    });
  }
  function removeEntries(list) {
    var by = {};
    list.forEach(function (e) { (by[e.cache] = by[e.cache] || []).push(e); });
    return Promise.all(Object.keys(by).map(function (name) {
      return caches.open(name).then(function (c) { return Promise.all(by[name].map(function (e) { return c.delete(e.req); })); });
    })).then(function () { return sum(list, 'bytes'); });
  }

  /* Icon-pack use is tracked here because le-assets.js reads packs straight from the cache. */
  function notePack(id) {
    if (!id) return;
    var m = lsGet(KEY.packs, {}) || {};
    if (m[id] && Date.now() - m[id] < 60e3) return;
    m[id] = Date.now();
    lsSet(KEY.packs, m);
  }
  function wrapAssets() {
    var A = window.LE && LE.assets;
    if (!A || A.__lePwa) return;
    A.__lePwa = true;
    ['loadStyle', 'saveStyleOffline'].forEach(function (fn) {
      var orig = A[fn];
      if (typeof orig !== 'function') return;
      A[fn] = function (id) { if (id !== 'all') notePack(id); return orig.apply(this, arguments); };
    });
  }
  /* Model files carry the id of the model in x-le-model; the shared AI engine (ONNX Runtime) is one entry. */
  function modelId(x) {
    if (x.model) return x.model;
    if (/\/assets\/vendor\/ort/.test(x.path)) return 'ai-engine';
    var m = /\/assets\/models\/(?:local\/)?([^/]+)(\/|$)/.exec(x.path);
    return m ? m[1].replace(/\.(onnx|ort|bin|json|wasm|tflite)$/i, '') : x.path.split('/').pop();
  }
  var modelInfo = {
    'ai-engine': { name: 'AI engine', about: 'Shared by every on-device AI feature' },
    'u2netp': { name: 'Background remover (fast)', about: 'Cuts people and objects out of photos' }
  };
  function describeModel(id, info) { modelInfo[id] = info || {}; }

  /* ---------- The storage manager and the install chooser: le-pwa-more.js, loaded on first use (docs/LOADING.md) ---------- */
  var morep = null;
  function more() {
    if (!morep) morep = need('assets/js/le-pwa-more.js', function () { return !!(window.LEPwa && window.LEPwa._more); }).then(function () { return window.LEPwa._more; }, function (err) { morep = null; throw err; });
    return morep;
  }
  function later(name) { return function () { var a = arguments; return more().then(function (m) { return m[name].apply(null, a); }); }; }
  /* Windows that open: when the file cannot be fetched they say so and answer null (nothing opened). */
  function opener(name) { var f = later(name); return function () { return f.apply(null, arguments).catch(function (err) { console.warn(err); toast('That did not open. Check your connection and try again.'); return null; }); }; }
  var openInstallHelp = opener('openInstallHelp'), openChooser = opener('openChooser'), openStorage = opener('openStorage');
  var report = later('report'), plan = later('plan'), freeUpSpace = later('freeUpSpace'), clearCategory = later('clearCategory'), trimVersions = later('trimVersions'),
    enforceLimits = later('enforceLimits'), backup = later('backup'), eraseEverything = later('eraseEverything'), askShared = later('askShared'), repairAppFiles = later('repairAppFiles');

  /* ---------- Low space ---------- */
  function isQuota(err) {
    if (!err) return false;
    var name = err.name || (err.target && err.target.error && err.target.error.name) || '';
    return name === 'QuotaExceededError' || err.code === 22 || err.code === 1014 || /quota|storage is full|not enough space|exceeded the storage/i.test(String((err && err.message) || ''));
  }
  var lastQuota = 0;
  function reportQuotaError(err) {
    if (!isQuota(err)) return false;
    if (Date.now() - lastQuota < 60e3) return true;
    lastQuota = Date.now();
    lowSpace(true);
    return true;
  }
  function lowSpace(failed) {
    emit('low-space', { failed: !!failed });
    showNotice('quota', {
      icon: ICON.warn,
      title: failed ? 'Your device is out of space for JustEdit' : 'Space for JustEdit is running low',
      text: failed ? 'The last change could not be saved. Free up space, then try again.' : 'Free up space now so your next save does not fail.',
      actions: [{ label: 'Free up space', run: function () { openStorage({ free: true }); }, primary: true }, { label: 'See what is stored', run: openStorage }].concat(failed && downloadWork() ? [{ label: 'Download', run: downloadWork() }] : [])
    });
  }
  /* ---------- Work that is not being kept (LE.safe.unsaved in app.js) ----------
     The browser keeps nothing (no IndexedDB, site data blocked, some private windows), or the device is full. The work
     goes on in memory; this says so once per page, in plain words, and offers the way to keep it: Download. */
  function downloadWork() {
    if (window.LEStudio && typeof LEStudio.openPanel === 'function') return function () { LEStudio.openPanel('export'); };
    if (window.PS && typeof PS.openPanel === 'function' && document.body.classList.contains('ps-body')) return function () { PS.openPanel('export'); };
    return null;
  }
  var saidUnsaved = false, saidFailed = false;
  function unsaved(reason) {
    if (reason === 'full') { if (Date.now() - lastQuota >= 60e3) { lastQuota = Date.now(); lowSpace(true); } return; }
    if (reason === 'back') {
      if (saidFailed) { saidFailed = false; hideNotice('unsaved'); toast('Your saved designs are open again. Your work is being saved on this device.'); }
      return;
    }
    var dl = downloadWork();
    if (reason === 'failed') {
      if (saidFailed || saidUnsaved) return;
      saidFailed = true;
      emit('unsaved', { reason: 'failed' });
      /* Download only when there is something open to download */
      var made = !window.LEStudio || !!(LEStudio.S && LEStudio.S.project);
      var again = function () {
        var P = window.LE && LE.project;
        if (!P || !P.retry) return;
        P.retry().then(function (ok) { if (!ok) { saidFailed = false; unsaved('failed'); toast('Still not opening. Your saved designs are safe on this device. Reloading this page can help.'); } });
      };
      showNotice('unsaved', {
        icon: ICON.warn,
        title: 'Your saved designs could not be opened',
        text: 'They are still on this device. This browser would not open them just now, so new work is not being saved yet. JustEdit keeps trying. ' + 'Download anything new before you close this tab.',
        actions: [{ label: 'Try again', run: again, primary: true }].concat(dl && made ? [{ label: 'Download', run: dl }] : [])
      });
      return;
    }
    if (saidUnsaved) return;
    saidUnsaved = true;
    emit('unsaved', { reason: 'off' });
    showNotice('unsaved', {
      icon: ICON.warn,
      title: 'Your work is not being saved on this device',
      text: 'This browser is not keeping files right now. Private windows and blocked site data do that. ' + (dl ? 'Download your work before you close this tab.' : 'Download what you make before you close this tab.'),
      actions: dl ? [{ label: 'Download', run: dl, primary: true }] : []
    });
  }
  window.addEventListener('le-unsaved', function (e) { unsaved(e && e.detail && e.detail.reason); });
  function checkSpace() {
    if (!(navigator.storage && navigator.storage.estimate)) return Promise.resolve(null);
    return navigator.storage.estimate().then(function (e) {
      var ratio = e.quota ? e.usage / e.quota : 0;
      if (ratio > 0.8 && Date.now() - (state().lowAt || 0) > DAY) { state({ lowAt: Date.now() }); lowSpace(false); }
      return ratio;
    }).catch(function () { return null; });
  }
  window.addEventListener('unhandledrejection', function (e) { if (isQuota(e.reason)) reportQuotaError(e.reason); });

  /* ---------- Keep my work safe ---------- */
  function persisted() { return navigator.storage && navigator.storage.persisted ? navigator.storage.persisted() : Promise.resolve(null); }
  function persist() {
    if (!(navigator.storage && navigator.storage.persist)) return Promise.resolve(null);
    return navigator.storage.persist().then(function (ok) { state({ persistAsked: Date.now() }); emit('storage-change', { category: 'persist' }); return ok; });
  }

  /* ---------- Files opened from the system or shared to the app ---------- */
  var pending = [];
  var launchCbs = [];
  function deliver(files, source) {
    files = (files || []).filter(Boolean);
    if (!files.length) return;
    markUsed();
    if (launchCbs.length) launchCbs.forEach(function (cb) { try { cb(files, { source: source }); } catch (e) { console.warn(e); } });
    else pending.push({ files: files, source: source });
  }
  function onLaunchFiles(cb) {
    launchCbs.push(cb);
    var q = pending.splice(0);
    q.forEach(function (x) { try { cb(x.files, { source: x.source }); } catch (e) { console.warn(e); } });
    return function () { launchCbs = launchCbs.filter(function (f) { return f !== cb; }); };
  }
  if ('launchQueue' in window && window.launchQueue && launchQueue.setConsumer) {
    launchQueue.setConsumer(function (params) {
      if (!params || !params.files || !params.files.length) return;
      Promise.all(params.files.map(function (fh) { return fh.getFile(); })).then(function (files) { deliver(files, 'launch'); }).catch(function () { toast('That file could not be opened.'); });
    });
  }
  function pickUpShared() {
    var q = new URLSearchParams(location.search);
    var id = q.get('shared');
    if (!id) return;
    q.delete('shared');
    var qs = q.toString();
    history.replaceState(null, '', location.pathname + (qs ? '?' + qs : '') + location.hash);
    if (id === 'failed') { toast('Those files could not be received. Try sharing them again.'); return; }
    if (!hasCaches()) return;
    caches.open(CACHES.share).then(function (c) {
      return c.keys().then(function (keys) {
        var mine = keys.filter(function (k) { return k.url.indexOf('/__share/' + id + '/') >= 0; });
        return Promise.all(mine.map(function (k) {
          return c.match(k).then(function (res) {
            return res.blob().then(function (b) {
              var name = 'shared';
              try { name = decodeURIComponent(res.headers.get('x-le-name') || 'shared'); } catch (e) {}
              return c.delete(k).then(function () { return new File([b], name, { type: b.type || res.headers.get('content-type') || '' }); });
            });
          });
        }));
      });
    }).then(function (files) {
      if (!files.length) { toast('The shared files were already opened.'); return; }
      /* The share sheet opens the installed app. In an ordinary browser tab any website could have sent these, so ask. */
      if (standalone()) { deliver(files, 'share'); return; }
      askShared(files).then(function (yes) { if (yes) deliver(files, 'share'); });
    }).catch(function () {});
  }

  /* ---------- Boot ---------- */
  function idle(fn, ms) { setTimeout(function () { if (window.requestIdleCallback) requestIdleCallback(fn, { timeout: 4000 }); else fn(); }, ms || 0); }
  function deepLink() {
    if (/[?&]storage=1(&|$)/.test(location.search) || location.hash === '#storage') openStorage();
  }
  /* Files opened with JustEdit PDF Studio (.pdf, .jeflow and the older .lepdfworkflow) reach the PDF Studio through its public PS.addFiles. */
  function pdfLaunchBridge() {
    if (!inScope('pdf')) return;
    var hook = function () {
      var PS = window.PS;
      if (!PS || !PS.addFiles || hook.done) return;
      hook.done = true;
      onLaunchFiles(function (files) {
        var flows = files.filter(function (f) { return /\.(jeflow|lepdfworkflow)$/i.test(f.name); });
        var docs = files.filter(function (f) { return flows.indexOf(f) < 0; });
        if (docs.length) PS.addFiles(docs);
        if (flows.length && PS.office && PS.office.open && PS.pickFiles) {
          /* Office kit may still be downloading (docs/LOADING.md): open() returns a promise then. */
          Promise.resolve(PS.office.open('workflows')).then(function () { setTimeout(function () {
            var b = document.querySelector('[data-po="wf-import"]');
            if (!b) return;
            var orig = PS.pickFiles;
            PS.pickFiles = function () { PS.pickFiles = orig; return Promise.resolve([flows[0]]); };
            b.click();
          }, 400); });
        }
      });
    };
    if (document.readyState === 'complete') hook(); else window.addEventListener('load', hook);
  }
  function boot() {
    if (early.prompt && !early.promptFor) early.promptFor = linkedApp();
    noteWindowApp();
    if (early.installed && !installedApps().length) recordInstall(linkedApp(), true);
    syncKeepCount();
    refreshInstall();
    syncThemeColor();
    wrapAssets();
    swInit();
    pickUpShared();
    deepLink();
    installLanding();
    crossLinks();
    pdfLaunchBridge();
    window.addEventListener('hashchange', function () { if (location.hash === '#storage') openStorage(); });
    var erased = false;
    if (/[?&]erased=1/.test(location.search)) {
      history.replaceState(null, '', location.pathname);
      /* Only eraseEverything() in this tab leaves the mark: the address alone can come from any link on any site. */
      var asked = false;
      try { asked = sessionStorage.getItem('le-erased') === '1'; sessionStorage.removeItem('le-erased'); } catch (e) {}
      if (asked) {
        erased = true;
        /* A delete blocked by a tab that still held a database open is dropped on unload; finish it now. */
        if (window.indexedDB) DATABASES.forEach(function (n) { try { indexedDB.deleteDatabase(n); } catch (e) {} });
        toast('Everything was erased from this device.');
      }
    }
    if (window.LE && LE.safe && LE.safe.state) unsaved(LE.safe.state);
    idle(function () {
      wrapAssets();
      if (erased) return;   /* nothing to tidy, and a note of when it was tidied would be the first thing kept again */
      checkSpace();
      var L = limits();
      if (L.autoClean && Date.now() - (state().enforcedAt || 0) > 6 * 3600e3) {
        var withVersions = !!(window.LE && LE.project);
        enforceLimits({ versions: withVersions });
      }
    }, 3000);
  }
  window.addEventListener('load', wrapAssets);

  window.LEPwa = {
    _core: {
      BASE: BASE, MB: MB, DAY: DAY, CACHES: CACHES, DOWNLOADS: DOWNLOADS, KEY: KEY, DATABASES: DATABASES, lsGet: lsGet, lsSet: lsSet, state: state,
      fmt: fmt, esc: esc, h: h, ago: ago, pretty: pretty, plural: plural, sum: sum, on: on, emit: emit, toast: toast, showNotice: showNotice, hideNotice: hideNotice, needProject: needProject,
      needZip: needZip, download: download, platform: platform, standalone: standalone, APPS: APPS, APP_IDS: APP_IDS, inScope: inScope,
      pageApp: pageApp, linkManifest: linkManifest, restoreManifest: restoreManifest, installedApps: installedApps, installKind: installKind,
      canInstall: canInstall, promptFor: promptFor, whenDownloads: whenDownloads, install: install, firePrompt: firePrompt, ICON: ICON,
      promptCapable: promptCapable, snooze: snooze, call: call, memory: memory, sw: sw, ask: ask, limits: limits, setLimits: setLimits,
      hasCaches: hasCaches, entries: entries, appCacheNames: appCacheNames, versions: versions, removeEntries: removeEntries, modelId: modelId,
      modelInfo: modelInfo, persisted: persisted, persist: persist, stockCacheBytes: stockCacheBytes, clearStockCache: clearStockCache,
      editors: function () { return editors; }, saveEditors: saveEditors
    },
    caches: CACHES,
    /* install */
    install: install, canInstall: canInstall, isInstalled: isInstalled, platform: platform, installKind: installKind, openInstallHelp: openInstallHelp, markUsed: markUsed,
    /* three apps (docs/INSTALL.md) */
    apps: APPS, openChooser: openChooser, installedApps: installedApps, currentApp: currentApp, pageApp: pageApp, linkManifest: linkManifest, linkedApp: linkedApp,
    /* updates */
    update: update, checkForUpdate: checkForUpdate, updateReady: function () { return !!waiting; }, versions: versions,
    /* storage */
    openStorage: openStorage, closeStorage: function () { if (window.LEPwa._more) window.LEPwa._more.closeStorage(); }, report: report, plan: plan, freeUpSpace: freeUpSpace,
    clearCategory: clearCategory, trimVersions: trimVersions, limits: limits, setLimits: setLimits, enforceLimits: enforceLimits,
    persist: persist, persisted: persisted, backup: backup, eraseEverything: eraseEverything, reportQuotaError: reportQuotaError, isQuotaError: isQuota,
    describeModel: describeModel, repairAppFiles: repairAppFiles,
    /* editors and files */
    registerEditor: registerEditor, onLaunchFiles: onLaunchFiles, memory: memory, releaseMemory: releaseMemory, restoreMemory: restoreMemory, busy: busy,
    on: on
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
  try { window.dispatchEvent(new CustomEvent('le-pwa-ready')); } catch (e) {}
})();
