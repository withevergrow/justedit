/* Private by design: a live count of every request this page has made since it loaded, split into the app's own
   files and other sites, with what can ever reach another site and when; the airplane-mode guide; the one-page brief
   for IT teams (le-trust-brief.js); the widgets of /privacy-proof/ and /it-teams/.
   Counting only: Resource Timing (a PerformanceObserver, buffered, so everything since the page loaded) plus what the
   recorder in app.js saw that Resource Timing cannot (WebSockets, requests that failed). Nothing is blocked, and opening
   the panel requests nothing. Loaded after the first paint in both studios (le-studio-lazy.js, le-pdf-studio-lazy.js)
   and by the two pages. Wording follows docs/SITE.md: what the design does, never a compliance claim. */
(function () {
  'use strict';
  var LE = window.LE = window.LE || {};
  if (LE.trust && !LE.trust.__leStub) return;
  var d = document;
  var B = LE.trustBrief;
  var ORIGIN = location.origin;

  function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function root() { var r = d.documentElement.getAttribute('data-root') || ''; if (r && r.charAt(r.length - 1) !== '/') r += '/'; return r; }
  var IC = {
    shield: '<path d="M12 3 5 6v5c0 4.5 3 8.2 7 10 4-1.8 7-5.5 7-10V6z"/><path d="m9 12 2 2 4-4"/>',
    close: '<path d="M6 6l12 12M18 6 6 18"/>',
    plane: '<path d="M10.5 21 12 18l1.5 3M12 3c.8 0 1.5.7 1.5 1.5V9l7 4v2l-7-2v4.5L12 18l-1.5-.5V13l-7 2v-2l7-4V4.5C10.5 3.7 11.2 3 12 3z"/>',
    doc: '<path d="M7 3h7l5 5v13H7z"/><path d="M14 3v5h5M10 13h6M10 17h4"/>',
    arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
    wifi: '<path d="M5 12.5a10 10 0 0 1 14 0M8.5 16a5 5 0 0 1 7 0M2 9a15 15 0 0 1 20 0"/><circle cx="12" cy="19.5" r=".8"/>'
  };
  function ic(n, cls) { return '<svg class="' + (cls || 'lt-ic') + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + IC[n] + '</svg>'; }

  /* ---------- The counter ---------- */
  var C = { app: 0, local: 0, other: 0, failed: 0, bytes: 0, hosts: {}, log: [], seen: {}, t0: (window.LE_NET && LE_NET.t0) || Date.now() };
  var subs = [];
  var pending = false;
  function changed() {
    if (pending) return;
    pending = true;
    (window.requestAnimationFrame || setTimeout)(function () { pending = false; subs.slice().forEach(function (f) { try { f(counts()); } catch (e) {} }); });
  }
  function record(url, kind, o) {
    var u;
    try { u = new URL(url, location.href); } catch (e) { return; }
    if (!/^(https?|wss?):$/.test(u.protocol)) return;   /* data:, blob: and extension URLs are not network requests */
    o = o || {};
    var mine = u.origin === ORIGIN;
    var row = { url: u.href, host: u.host, path: u.pathname, kind: kind || 'other', local: !!o.local, failed: !!o.failed, bytes: o.bytes || 0, at: o.at || Date.now(), mine: mine };
    if (mine) { C.app++; if (row.local) C.local++; }
    else {
      C.other++;
      var h = C.hosts[u.host] || (C.hosts[u.host] = { n: 0, feature: (B && B.classify(u.hostname) || {}).feature || '' });
      h.n++;
    }
    row.src = o.src || null;
    C.bytes += row.bytes;
    C.log.push(row);
    if (C.log.length > 400) C.log.shift();
    changed();
    return row;
  }
  /* Fetches the recorder saw start, waiting for their timing entry (which says whether the offline copy answered). */
  var openFetches = [];
  function fromEntry(e) {
    var key = e.name + '|' + Math.round(e.startTime * 10);
    if (C.seen[key]) return;
    C.seen[key] = 1;
    /* Answered by the offline copy or the browser cache: nothing crossed the network (only knowable for this site). */
    var local = e.transferSize === 0 && (e.decodedBodySize > 0 || e.encodedBodySize > 0);
    var N = window.LE_NET;
    if (e.initiatorType === 'fetch' && N && e.startTime >= (N.p0 || 0) - 1) {
      /* Already counted when it started: only add what the timing knows. */
      for (var i = 0; i < openFetches.length; i++) {
        var r = openFetches[i];
        if (r.url === e.name || r.src.url === e.name) {
          openFetches.splice(i, 1);
          if (local && r.mine && !r.local) { r.local = true; C.local++; }
          r.bytes = e.transferSize || 0; C.bytes += r.bytes;
          changed();
          return;
        }
      }
      return;
    }
    record(e.name, e.initiatorType === 'navigation' ? 'page' : e.initiatorType, { local: local, bytes: e.transferSize || 0, at: C.t0 + Math.round(e.startTime) });
  }
  var extraSeen = 0;
  function fromRecorder() {
    var N = window.LE_NET;
    if (!N) return;
    for (; extraSeen < N.extra.length; extraSeen++) {
      var x = N.extra[extraSeen];
      var row = record(x.url, x.kind, { at: x.at, src: x });
      if (row && x.kind === 'fetch') { openFetches.push(row); if (openFetches.length > 300) openFetches.shift(); }
    }
    changed();   /* a failure is marked on an existing record */
  }
  function start() {
    try { var nav = performance.getEntriesByType('navigation')[0]; if (nav) fromEntry(nav); else record(location.href, 'page'); } catch (e) { record(location.href, 'page'); }
    var observed = false;
    try {
      if (window.PerformanceObserver) {
        new PerformanceObserver(function (list) { list.getEntries().forEach(fromEntry); }).observe({ type: 'resource', buffered: true });
        observed = true;
      }
    } catch (e) {}
    if (!observed) try { performance.getEntriesByType('resource').forEach(fromEntry); } catch (e) {}
    fromRecorder();
    if (window.LE_NET) { var prev = LE_NET.onextra; LE_NET.onextra = function () { if (prev) try { prev(); } catch (e) {} fromRecorder(); }; }
  }
  function counts() {
    var hosts = Object.keys(C.hosts).map(function (h) { return { host: h, n: C.hosts[h].n, feature: C.hosts[h].feature }; }).sort(function (a, b) { return b.n - a.n; });
    var failed = 0;
    C.log.forEach(function (r) { r.failed = !!(r.src && r.src.why === 'failed'); if (r.failed) failed++; });
    return { app: C.app, local: C.local, network: C.app - C.local, other: C.other, failed: failed, bytes: C.bytes, total: C.app + C.other, hosts: hosts, since: C.t0 };
  }
  function on(fn) { subs.push(fn); return function () { subs = subs.filter(function (f) { return f !== fn; }); }; }
  /* A request once the browser has reported it: resolves when the count of a URL rises (tests, the proof page). */
  function settle(ms) {
    return new Promise(function (res) {
      setTimeout(function () {
        try { performance.getEntriesByType('resource').forEach(fromEntry); } catch (e) {}   /* deduplicated with the observer */
        fromRecorder();
        res(counts());
      }, ms == null ? 60 : ms);
    });
  }
  start();

  /* ---------- Shared pieces ---------- */
  function fmtBytes(n) { return n < 1024 ? n + ' B' : n < 1048576 ? Math.round(n / 1024) + ' KB' : (n / 1048576).toFixed(1) + ' MB'; }
  function when(t) { var s = Math.max(0, Math.round((Date.now() - t) / 1000)); return s < 60 ? s + ' s ago' : Math.round(s / 60) + ' min ago'; }
  function statsHtml() {
    return '<div class="lt-stats" role="group" aria-label="Requests since this page opened">' +
      '<div class="lt-stat lt-stat-key"><b data-lt="other">0</b><span>requests to other sites</span><small data-lt="otherNote">None since this page opened</small></div>' +
      '<div class="lt-stat"><b data-lt="app">0</b><span>app files from this site</span><small data-lt="local"></small></div>' +
      '<div class="lt-stat"><b>0</b><span>of your files sent anywhere</span><small>The app has no upload address</small></div></div>' +
      '<div class="lt-hosts" data-lt="hosts" hidden></div>' +
      '<p class="sr-only" aria-live="polite" data-lt="live"></p>';
  }
  function paintStats(host, c) {
    var q = function (k) { return host.querySelector('[data-lt="' + k + '"]'); };
    if (!q('other')) return;
    q('other').textContent = c.other;
    q('app').textContent = c.app;
    q('local').textContent = c.local ? c.local + ' answered by this device’s offline copy' : 'Fetched from ' + location.host;
    q('otherNote').textContent = c.other ? 'Started by you: see below' : 'None since this page opened';
    host.querySelector('.lt-stat-key').classList.toggle('is-some', c.other > 0);
    var hs = q('hosts');
    hs.hidden = !c.hosts.length;
    hs.innerHTML = c.hosts.length ? '<p class="lt-sub">Other sites this page contacted</p><ul>' + c.hosts.map(function (h) {
      return '<li><b>' + esc(h.host) + '</b><span>' + esc(h.feature || 'Not on the list: a page you opened or a browser extension') + '</span><em>' + h.n + '</em></li>';
    }).join('') + '</ul>' : '';
    var log = host.querySelector('[data-lt="log"]');
    if (log && log.closest('details') && log.closest('details').open) paintLog(log);
    var n = host.querySelector('[data-lt="n"]');
    if (n) n.textContent = c.total;
    var live = q('live');
    if (live) live.textContent = c.other + ' requests to other sites, ' + c.app + ' app files.';
  }
  function paintLog(ol) {
    ol.innerHTML = C.log.slice(-80).reverse().map(function (r) {
      return '<li class="' + (r.mine ? '' : 'is-other') + '"><span class="lt-log-h">' + esc(r.mine ? r.path : r.host + r.path) + '</span><span class="lt-log-m">' +
        esc(r.mine ? (r.local ? 'this device' : 'this site') : 'other site') + (r.failed ? ' · failed' : '') + ' · ' + esc(r.kind) + ' · ' + when(r.at) + '</span></li>';
    }).join('') || '<li>Nothing yet.</li>';
  }
  function whenHtml() {
    var D = B ? B.DATA.domains.slice(1) : [];
    var group = function (title, ids, lead) {
      var rows = D.filter(function (x) { return ids.indexOf(x.id) >= 0; });
      return '<div class="lt-when-g"><h4>' + esc(title) + '</h4><p>' + esc(lead) + '</p><ul>' + rows.map(function (x) { return '<li><b>' + esc(x.hosts.join(', ')) + '</b></li>'; }).join('') + '</ul></div>';
    };
    return '<p>Only two things you start can reach another site. Neither sends your files.</p>' +
      group('Stock photo search', ['pixabay', 'pexels', 'unsplash', 'openverse'], 'When you search stock photos from a library you connected (most need your own key). The search words go to that library, and the photos you pick come back.') +
      group('AI model downloads', ['huggingface', 'github'], 'When you start a tool whose model is not on this device yet, such as AI upscale, the object remover or the photo enhancer. Downloaded once, checked, then kept here.') +
      '<p class="lt-fine">' + esc(B ? B.DATA.never : '') + ' ' + esc(B ? B.DATA.links : '') + '</p>';
  }
  function airHtml() {
    return '<ol class="lt-air">' +
      '<li><b>Keep this page open.</b> Or install the app, so it opens without a connection.</li>' +
      '<li><b>Turn on airplane mode</b>, or switch off Wi-Fi and unplug the cable.</li>' +
      '<li><b>Keep working.</b> Open a file, edit it, download the result. It all still works, and the count of other sites stays where it was.</li>' +
      '<li><b>Only stock search and first-time model downloads stop.</b> They say they need a connection.</li></ol>' +
      '<p class="lt-online" data-lt="online"></p>';
  }
  function paintOnline(host) {
    var p = host.querySelector('[data-lt="online"]');
    if (!p) return;
    var off = navigator.onLine === false;
    p.className = 'lt-online' + (off ? ' is-off' : '');
    p.innerHTML = ic(off ? 'plane' : 'wifi') + '<span>' + (off ? 'You are offline now, and the app is still working.' : 'You are online. Try it: switch the connection off and keep going.') + '</span>';
  }
  function actsHtml(where) {
    var r = root();
    return '<div class="lt-acts">' +
      '<button type="button" class="btn btn-gold" data-lt-brief data-le-help="trust.brief" data-le-help-at="none">' + ic('doc') + '<span>Brief for IT (PDF)</span></button>' +
      (where === 'proof' ? '' : '<a class="btn btn-ghost" href="' + r + 'privacy-proof/" data-le-help="trust.proof" data-le-help-at="none">See the live proof</a>') +
      '<a class="btn btn-ghost" href="' + r + 'it-teams/" data-le-help="trust.kit" data-le-help-at="none">Kit for IT teams</a></div>';
  }

  /* ---------- The brief ---------- */
  function briefBytes() {
    var now = new Date();
    var date = now.getFullYear() + '-' + ('0' + (now.getMonth() + 1)).slice(-2) + '-' + ('0' + now.getDate()).slice(-2);
    return B.briefPdf({ date: date, origin: location.host });
  }
  function downloadBrief() {
    var bytes = briefBytes();
    var blob = new Blob([bytes], { type: 'application/pdf' });
    var a = d.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'JustEdit brief for IT teams.pdf';
    d.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
    return bytes.length;
  }
  function wireBrief(host) {
    [].forEach.call(host.querySelectorAll('[data-lt-brief]'), function (b) {
      if (b.__lt) return;
      b.__lt = true;
      b.addEventListener('click', function () { downloadBrief(); });
    });
  }

  /* ---------- The panel ---------- */
  var dlg = null, off = null;
  function panel() {
    if (dlg && dlg.isConnected) return dlg;
    dlg = d.createElement('dialog');
    dlg.className = 'lt-dlg';
    dlg.setAttribute('aria-labelledby', 'lt-title');
    dlg.innerHTML = '<div class="lt-sheet">' +
      '<button type="button" class="lt-x" data-lt-close aria-label="Close">' + ic('close') + '</button>' +
      '<header class="lt-head"><span class="lt-shield">' + ic('shield') + '</span><div><p class="lt-eyebrow">Private by design</p>' +
      '<h2 id="lt-title">Your files stay on <em>this device.</em></h2>' +
      '<p class="lt-lead">JustEdit runs in your browser. This counts every request this page has made since it opened, live.</p></div></header>' +
      statsHtml() +
      '<details class="lt-fold" data-lt-fold="trust-when" data-le-help="trust.when"><summary>When can it contact another site?</summary><div class="lt-fold-b">' + whenHtml() + '</div></details>' +
      '<details class="lt-fold" data-lt-fold="trust-air" data-le-help="trust.airplane"><summary>Try airplane mode</summary><div class="lt-fold-b">' + airHtml() + '</div></details>' +
      '<details class="lt-fold" data-lt-fold="trust-log" data-le-help="trust.log"><summary>Every request <span class="lt-count" data-lt="n"></span></summary><div class="lt-fold-b"><ol class="lt-log" data-lt="log"></ol></div></details>' +
      actsHtml('panel') +
      '<p class="lt-fine">' + esc(B ? B.DATA.disclaimer : '') + '</p></div>';
    dlg.addEventListener('click', function (e) { if (e.target === dlg) close(); });
    dlg.addEventListener('close', function () { if (off) { off(); off = null; } });
    dlg.querySelector('[data-lt-close]').onclick = close;
    var logD = dlg.querySelector('[data-lt-fold="trust-log"]');
    logD.addEventListener('toggle', function () { if (logD.open) paintLog(dlg.querySelector('[data-lt="log"]')); });
    wireBrief(dlg);
    d.body.appendChild(dlg);
    return dlg;
  }
  function open() {
    var g = panel();
    paintStats(g, counts());
    paintOnline(g);
    if (!off) off = on(function (c) { paintStats(g, c); });
    if (!g.open) { try { g.showModal(); } catch (e) { g.setAttribute('open', ''); } }
    if (window.IT && IT.sheet) IT.sheet(g, { mq: '(max-width: 560px)', head: '.lt-head', close: close });   /* a phone: grip and drag */
    var x = g.querySelector('[data-lt-close]');
    try { x.focus({ preventScroll: true }); } catch (e) {}
    return g;
  }
  function close() { if (dlg && dlg.open) { try { dlg.close(); } catch (e) { dlg.removeAttribute('open'); } } }
  window.addEventListener('online', function () { if (dlg) paintOnline(dlg); [].forEach.call(d.querySelectorAll('.lt-proof'), paintOnline); });
  window.addEventListener('offline', function () { if (dlg) paintOnline(dlg); [].forEach.call(d.querySelectorAll('.lt-proof'), paintOnline); });

  /* ---------- The badge ---------- */
  function badge(cls) {
    var b = d.createElement('button');
    b.type = 'button';
    b.className = 'lt-badge' + (cls ? ' ' + cls : '');
    b.setAttribute('data-le-help', 'trust.badge'); b.setAttribute('data-le-help-at', 'none');
    b.setAttribute('aria-haspopup', 'dialog');
    b.setAttribute('aria-label', 'Private by design: see what this page has sent');
    b.title = 'Private by design';
    b.innerHTML = ic('shield') + '<span class="lt-badge-t">Private by design</span><i class="lt-badge-dot" aria-hidden="true"></i>';
    b.addEventListener('click', function (e) { e.preventDefault(); e.stopPropagation(); open(); });
    return b;
  }

  /* ---------- /privacy-proof/: edit a sample photo while the counter runs ---------- */
  function mountProof(host) {
    if (host.__lt) return;
    host.__lt = true;
    var r = root();
    host.innerHTML = '<div class="lt-proof">' +
      '<div class="lt-proof-edit"><div class="lt-proof-canvas"><canvas width="960" height="640" aria-label="The sample photo with your edits"></canvas></div>' +
      '<div class="lt-proof-ctl">' +
      '<label data-le-help="trust.proof.bright"><span>Brightness</span><input type="range" min="-40" max="40" value="6" data-k="b"></label>' +
      '<label data-le-help="trust.proof.warm"><span>Warmth</span><input type="range" min="-40" max="40" value="10" data-k="w"></label>' +
      '<label data-le-help="trust.proof.contrast"><span>Contrast</span><input type="range" min="-40" max="40" value="8" data-k="c"></label>' +
      '<label class="lt-proof-cap" data-le-help="trust.proof.caption"><span>Caption</span><input type="text" maxlength="40" value="Made on this device" data-k="t"></label>' +
      '<div class="lt-proof-btns"><button type="button" class="btn btn-gold" data-lt-save data-le-help="trust.proof.save" data-le-help-at="none">Download the edited copy</button>' +
      '<label class="btn btn-ghost lt-proof-own" data-le-help="trust.proof.own">Use my own photo<input type="file" accept="image/*" hidden></label></div></div></div>' +
      '<aside class="lt-proof-meter" aria-label="Live request counter"><p class="lt-eyebrow">' + ic('shield') + 'Counting live</p>' + statsHtml() +
      '<button type="button" class="btn lt-proof-test" data-lt-test data-le-help="trust.proof.test" data-le-help-at="none">Check the counter: fetch a file from this site</button>' +
      '<details class="lt-fold" data-lt-fold="trust-log"><summary>Every request <span class="lt-count" data-lt="n"></span></summary><div class="lt-fold-b"><ol class="lt-log" data-lt="log"></ol></div></details>' +
      airHtml() + actsHtml('proof') + '</aside></div>';
    var cv = host.querySelector('canvas'), x = cv.getContext('2d'), img = new Image(), ready = false;
    var draw = function () {
      if (!ready) return;
      var v = {};
      [].forEach.call(host.querySelectorAll('[data-k]'), function (i) { v[i.getAttribute('data-k')] = i.type === 'range' ? +i.value : i.value; });
      var W = cv.width, H = cv.height, s = Math.max(W / img.naturalWidth, H / img.naturalHeight), w = img.naturalWidth * s, h = img.naturalHeight * s;
      x.filter = 'brightness(' + (100 + v.b) + '%) contrast(' + (100 + v.c) + '%) sepia(' + Math.max(0, v.w) * 0.6 + '%) hue-rotate(' + (v.w < 0 ? v.w * 0.6 : 0) + 'deg)';
      x.drawImage(img, (W - w) / 2, (H - h) / 2, w, h);
      x.filter = 'none';
      var g = x.createLinearGradient(0, H * 0.55, 0, H);
      g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0.55)');
      x.fillStyle = g; x.fillRect(0, H * 0.55, W, H * 0.45);
      x.fillStyle = '#ffffff';
      x.font = '600 44px "Plus Jakarta Sans", system-ui, sans-serif';
      x.textBaseline = 'bottom';
      x.fillText(String(v.t || '').slice(0, 40), 40, H - 36);
    };
    img.onload = function () { ready = true; draw(); };
    img.src = r + 'assets/img/home/still-01.webp';
    host.addEventListener('input', function (e) { if (e.target.hasAttribute('data-k')) draw(); });
    host.querySelector('input[type=file]').addEventListener('change', function (e) {
      var f = e.target.files && e.target.files[0];
      if (!f) return;
      var u = URL.createObjectURL(f);
      ready = false;
      img.onload = function () { ready = true; draw(); URL.revokeObjectURL(u); };
      img.src = u;
    });
    host.querySelector('[data-lt-save]').addEventListener('click', function () {
      cv.toBlob(function (b) {
        var a = d.createElement('a');
        a.href = URL.createObjectURL(b);
        a.download = 'edited-on-this-device.jpg';
        d.body.appendChild(a); a.click();
        setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
      }, 'image/jpeg', 0.9);
    });
    host.querySelector('[data-lt-test]').addEventListener('click', function () {
      fetch(r + 'robots.txt?check=' + Date.now(), { cache: 'no-store' }).then(function () { return settle(120); }, function () { return settle(120); });
    });
    var logD = host.querySelector('[data-lt-fold="trust-log"]');
    logD.addEventListener('toggle', function () { if (logD.open) paintLog(host.querySelector('[data-lt="log"]')); });
    paintStats(host, counts());
    paintOnline(host.querySelector('.lt-proof'));
    on(function (c) { paintStats(host, c); });
    wireBrief(host);
  }

  function mountAll() {
    [].forEach.call(d.querySelectorAll('[data-le-widget="trust-proof"]'), mountProof);
    wireBrief(d);
  }
  if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', mountAll); else mountAll();

  LE.trust = { counts: counts, on: on, settle: settle, open: open, close: close, badge: badge, briefBytes: briefBytes, downloadBrief: downloadBrief, mountProof: mountProof, log: function () { return C.log.slice(); } };

  /* The Design Studio: the header badge's command (le-studio-lazy.js draws the badge). */
  var P = window.LEStudioPanels;
  if (P) { (P._cmds = P._cmds || {}).trustPanel = function () { open(); }; }
})();
