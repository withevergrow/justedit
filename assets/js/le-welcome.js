/* JustEdit: the first-run welcome in the Design Studio and the PDF Studio (styles in le-welcome.css, loaded when it opens).
   - Shown once per device, the first time a studio opens (localStorage le-welcome, set when it is closed), and again from
     the Design Studio's Menu › Help › "Show the welcome again" or the PDF Studio's Settings.
   - Three short steps: the privacy line; where photos come from (Design: opens the photo sources setup) or where files go
     (PDF); use it offline (install the web app when the browser offers it, the Add to Home Screen steps on iPhone and iPad,
     and "Keep everything offline" through LE.downloads). A quiet "Buy us a coffee" link opens in a new tab.
   - Never shown to automated browsers (navigator.webdriver) unless a test sets window.LE_WELCOME_TEST = true, never inside
     a frame or agent mode, and never over another dialog (it waits for that to close). */
(function () {
  'use strict';
  if (window.LEWelcome) return;
  var KEY = 'le-welcome';
  var COFFEE = 'https://buymeacoffee.com/withevergrow';
  var PRIVACY = 'Works offline. Your bills, IDs, and photos never leave your device.';
  var me = document.currentScript;
  var studio = (me && me.getAttribute('data-studio')) || (/\/pdf-studio\//.test(location.pathname) ? 'pdf' : 'design');
  var base = document.documentElement.getAttribute('data-root') || '';
  var d = null, at = 0, cssReady = null;

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function reduced() { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } }
  function seen() { try { return !!localStorage.getItem(KEY); } catch (e) { return true; } }
  function markSeen() { try { localStorage.setItem(KEY, JSON.stringify({ at: Date.now() })); } catch (e) { /* storage blocked */ } }
  function automated() { return navigator.webdriver === true && window.LE_WELCOME_TEST !== true; }
  function framed() { try { return window.self !== window.top; } catch (e) { return true; } }
  function agent() { return !!window.LE_AGENT_HEADLESS || document.documentElement.classList.contains('sxa-on'); }
  function busy() { return !!document.querySelector('dialog[open]') || !!window.__lePlsOpen || !!document.querySelector('.sx-modal:not([hidden])'); }
  function pwa() { return window.LEPwa || null; }
  function dl() { var D = window.LE && LE.downloads; return D && D.__real ? D : null; }
  function studioCtx() { return studio === 'design' ? window.LEStudio || null : null; }

  var IC = {
    x: '<path d="M6 6l12 12M18 6 6 18"/>',
    shield: '<path d="M12 3 5 6v5c0 4.5 3 8.2 7 10 4-1.8 7-5.5 7-10V6z"/><path d="m9 12 2 2 4-4"/>',
    photos: '<rect x="3.5" y="5" width="17" height="14" rx="2.5"/><path d="M3.5 15.5l4.5-4.5 4 4 3-3 5.5 5.5"/><circle cx="15.5" cy="9.5" r="1.5"/>',
    file: '<path d="M7 3.5h7l4 4v13H7z"/><path d="M14 3.5v4h4"/><path d="M12 11v6M9.5 14.5 12 17l2.5-2.5"/>',
    offline: '<path d="M5 12.5a10 10 0 0 1 14 0M8.5 16a5 5 0 0 1 7 0"/><circle cx="12" cy="19.5" r="1"/>',
    install: '<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>',
    share: '<path d="M12 3v12M8 7l4-4 4 4"/><path d="M6 11H5a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-8a1 1 0 0 0-1-1h-1"/>',
    keep: '<ellipse cx="12" cy="6" rx="8" ry="3"/><path d="M4 6v6c0 1.7 3.6 3 8 3s8-1.3 8-3V6M4 12v6c0 1.7 3.6 3 8 3s8-1.3 8-3v-6"/>',
    gear: '<circle cx="12" cy="12" r="3"/><path d="M12 3.5v2.2M12 18.3v2.2M3.5 12h2.2M18.3 12h2.2M6 6l1.6 1.6M16.4 16.4L18 18M6 18l1.6-1.6M16.4 7.6L18 6"/>',
    check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
    coffee: '<path d="M5 9h11v5.5A4.5 4.5 0 0 1 11.5 19h-2A4.5 4.5 0 0 1 5 14.5z"/><path d="M16 10.5h1.5a2.5 2.5 0 0 1 0 5H16"/><path d="M8.5 3.5c-.6.8-.6 1.7 0 2.5M12 3.5c-.6.8-.6 1.7 0 2.5"/>'
  };
  function ic(n) { return '<svg class="lw-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (IC[n] || '') + '</svg>'; }

  /* ---------- What each step says ---------- */
  function consent() { try { return JSON.parse(localStorage.getItem('le-online-libs') || 'null') || ''; } catch (e) { return ''; } }
  function photoState() {
    var v = consent();
    if (v === 'allow') return 'Online libraries are on. Searches you type in Photos also go to Openverse and any library you connected.';
    if (v === 'deny') return 'Online libraries are off. Photos searches only the JustEdit collection on this device.';
    return 'Not set up yet. Photos asks the first time you open it.';
  }
  function steps() {
    var start = studio === 'pdf' ? 'Start' : 'Start designing';
    var name = studio === 'pdf' ? 'the PDF Studio' : 'the Design Studio';
    var one = {
      icon: 'shield', title: 'Welcome to ' + name,
      body: '<p class="lw-lede lw-privacy">' + esc(PRIVACY) + '</p>' +
        '<ul class="lw-points">' +
          '<li>' + ic('check') + '<span>No account and no upload. Everything happens in this browser.</span></li>' +
          '<li>' + ic('check') + '<span>' + (studio === 'pdf' ? 'Sign, fill, merge and shrink PDFs for free.' : 'Your designs save on this device as you work.') + '</span></li>' +
          '<li>' + ic('check') + '<span>Three quick tips follow. Skip them any time.</span></li>' +
        '</ul>'
    };
    var two = studio === 'pdf' ? {
      icon: 'file', title: 'Where your files go',
      body: '<p class="lw-lede">PDFs open and change right here, on this device. Nothing is uploaded to a server.</p>' +
        '<ul class="lw-points">' +
          '<li>' + ic('check') + '<span>When you save, the new PDF goes to your Downloads folder.</span></li>' +
          '<li>' + ic('check') + '<span>The file you opened stays as it was until you replace it yourself.</span></li>' +
          '<li>' + ic('check') + '<span>Saved signatures and form details stay in this browser.</span></li>' +
        '</ul>'
    } : {
      icon: 'photos', title: 'Where photos come from',
      body: '<p class="lw-lede">Photos starts with the JustEdit collection, kept on this device. You can also search free online libraries such as Openverse. Nothing is searched online until you turn it on.</p>' +
        '<div class="lw-box"><p class="lw-state" data-lw-photo-state>' + esc(photoState()) + '</p>' +
        '<button type="button" class="btn btn-ghost lw-act" data-lw-photos>' + ic('gear') + '<span>Set up photo sources</span></button></div>' +
        '<p class="lw-fine">Change it any time in Menu › Settings › Online photo libraries.</p>'
    };
    var three = {
      icon: 'offline', title: 'Use it offline',
      body: '<p class="lw-lede">Add JustEdit to your device to open it like an app, even with no connection.</p>' +
        '<div class="lw-box" data-lw-install></div>' +
        '<div class="lw-box" data-lw-keep></div>'
    };
    return { list: [one, two, three], start: start };
  }

  /* ---------- Install and keep offline (step 3) ---------- */
  function paintInstall() {
    var box = d && d.querySelector('[data-lw-install]');
    if (!box) return;
    var P = pwa(), c = P && P._core;
    var kind = P && P.installKind ? P.installKind() : '';
    if (!P) { box.innerHTML = '<p class="lw-state">Install from your browser menu: look for "Install" or "Add to Home Screen".</p>'; return; }
    if (kind === 'installed') { box.innerHTML = '<p class="lw-state is-ok">' + ic('check') + '<span>Installed on this device.</span></p>'; return; }
    if (kind === 'desktop-firefox') { box.innerHTML = '<p class="lw-state">Firefox on a computer cannot install web apps. Keeping everything offline below still works here.</p>'; return; }
    var ios = kind === 'ios-safari' || kind === 'ios-other';
    box.innerHTML = '<p class="lw-state">' + (ios ? 'On iPhone and iPad, add it to your Home Screen from Safari’s Share menu.' : kind === 'prompt' ? 'Your browser can install it now. It takes a few seconds.' : 'Install it from this browser in a few steps.') + '</p>' +
      '<button type="button" class="btn btn-ghost lw-act" data-lw-install-go>' + ic(ios ? 'share' : 'install') + '<span>' + (ios ? 'Show me how' : 'Install the app') + '</span></button>' +
      '<p class="lw-note" role="status" aria-live="polite" data-lw-install-msg></p>';
    var go = box.querySelector('[data-lw-install-go]'), msg = box.querySelector('[data-lw-install-msg]');
    go.onclick = function () {
      if (ios) { P.openInstallHelp(kind); return; }
      var app = c && c.pageApp ? c.pageApp() : studio;
      /* The browser offered an install prompt for this studio: fire it from this tap. Otherwise the install chooser. */
      if (P.installKind() === 'prompt' && c && c.promptFor && c.firePrompt) {
        go.disabled = true;
        c.promptFor(app, 60).then(function (ev) {
          go.disabled = false;
          if (!ev) { P.install({ app: app }); return; }
          return c.firePrompt(ev, app, function (t) { msg.textContent = t || ''; }).then(function (r) {
            if (r === 'accepted') paintInstall();
            else if (r === 'dismissed') msg.textContent = 'Not installed. You can install it any time from the menu.';
          });
        }, function () { go.disabled = false; P.install({ app: app }); });
        return;
      }
      P.install({ app: app });
    };
  }
  function mb(n) { return Math.max(1, Math.round((n || 0) / 1048576)) + ' MB'; }
  function paintKeep(note) {
    var box = d && d.querySelector('[data-lw-keep]');
    if (!box) return;
    var D = dl();
    if (!D || !D.keep || !D.keepEverything) { box.hidden = true; return; }
    box.hidden = false;
    var all = D.keep().all, parts = D.parts ? D.parts() : [];
    var missing = parts.filter(function (p) { return !p.always && !(p.kept && p.state === 'done'); });
    var size = missing.reduce(function (a, p) { return a + (p.bytes || p.raw || 0); }, 0);
    var done = all && !missing.length && parts.length;
    box.innerHTML = '<p class="lw-state' + (done ? ' is-ok' : '') + '">' + (done ? ic('check') + '<span>Everything is kept offline on this device.</span>' :
        'Fonts, graphics and tools download the first time you use them. Keep them all now so every feature works with no connection' + (size ? ' (about ' + esc(mb(size)) + ')' : '') + '.') + '</p>' +
      (done ? '' : '<button type="button" class="btn btn-ghost lw-act" data-lw-keep-go>' + ic('keep') + '<span>Keep everything offline</span></button>') +
      '<p class="lw-note" role="status" aria-live="polite" data-lw-keep-msg>' + esc(note || '') + '</p>';
    var go = box.querySelector('[data-lw-keep-go]'), msg = box.querySelector('[data-lw-keep-msg]');
    if (go) go.onclick = function () {
      go.disabled = true;
      msg.textContent = 'Downloading for offline use. You can keep working.';
      Promise.resolve().then(function () { return D.keepEverything(); }).then(function (r) {
        var bad = (r || []).filter(function (x) { return x && !x.ok && x.why !== 'not-now'; }).length;
        var no = (r || []).some(function (x) { return x && x.why === 'not-now'; });
        paintKeep(no ? 'Not downloaded for now. Choose it again any time in Settings › Offline.' : bad ? 'Some parts did not download. Try again when the connection is steady.' : 'Done. Everything is kept offline on this device.');
      }, function () { paintKeep('That did not download. Try again when the connection is steady.'); });
    };
  }

  /* ---------- The sheet ---------- */
  function loadCss() {
    if (cssReady) return cssReady;
    cssReady = new Promise(function (resolve) {
      var l = document.createElement('link');
      l.rel = 'stylesheet';
      l.href = base + 'assets/css/le-welcome.css';
      l.onload = l.onerror = function () { resolve(); };
      document.head.appendChild(l);
      setTimeout(resolve, 3000);
    });
    return cssReady;
  }
  function build() {
    var S = steps(), n = S.list.length;
    var node = document.createElement('dialog');
    node.className = 'lw';
    node.setAttribute('aria-labelledby', 'lw-h');
    node.setAttribute('data-studio', studio);
    node.innerHTML = '<div class="lw-card">' +
      '<header class="lw-head"><ol class="lw-dots" aria-hidden="true">' + S.list.map(function () { return '<li></li>'; }).join('') + '</ol>' +
        '<span class="lw-count" data-lw-count></span>' +
        '<button type="button" class="lw-x has-label" data-lw-close aria-label="Close the welcome">' + ic('x') + '<span>Close</span></button></header>' +
      '<div class="lw-body">' + S.list.map(function (s, i) {
        return '<section class="lw-page" data-lw-page="' + i + '"' + (i ? ' hidden' : '') + '><span class="lw-badge" aria-hidden="true">' + ic(s.icon) + '</span><h2' + (i ? '' : ' id="lw-h"') + ' tabindex="-1">' + esc(s.title) + '</h2>' + s.body + '</section>';
      }).join('') + '</div>' +
      '<footer class="lw-foot">' +
        '<a class="btn btn-ghost lw-coffee" href="' + COFFEE + '" target="_blank" rel="noopener noreferrer" data-lw-coffee>' + ic('coffee') + '<span>Buy us a coffee</span></a>' +
        '<span class="lw-nav"><button type="button" class="btn btn-ghost" data-lw-back>Back</button>' +
        '<button type="button" class="btn btn-gold lw-next" data-lw-next>Next</button></span>' +
      '</footer></div>';
    node._n = n;
    node._start = S.start;
    node.addEventListener('cancel', function (e) { e.preventDefault(); close(); });
    node.addEventListener('mousedown', function (e) { if (e.target === node) close(); });
    node.addEventListener('click', function (e) {
      var t = e.target.closest ? e.target.closest('button') : null;
      if (!t) return;
      if (t.hasAttribute('data-lw-close')) close();
      else if (t.hasAttribute('data-lw-back')) show(at - 1);
      else if (t.hasAttribute('data-lw-next')) { if (at >= n - 1) close(); else show(at + 1); }
      else if (t.hasAttribute('data-lw-photos')) photos();
    });
    node.addEventListener('keydown', function (e) {
      if (e.target && /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
      if (e.key === 'ArrowRight' && at < n - 1) { e.preventDefault(); show(at + 1); }
      else if (e.key === 'ArrowLeft' && at > 0) { e.preventDefault(); show(at - 1); }
    });
    return node;
  }
  function show(i) {
    if (!d) return;
    var n = d._n;
    at = Math.max(0, Math.min(n - 1, i));
    [].forEach.call(d.querySelectorAll('[data-lw-page]'), function (p) {
      var on = Number(p.getAttribute('data-lw-page')) === at;
      p.hidden = !on;
      var h = p.querySelector('h2');
      if (h) { if (on) h.id = 'lw-h'; else h.removeAttribute('id'); }
    });
    [].forEach.call(d.querySelectorAll('.lw-dots li'), function (li, k) { li.className = k < at ? 'is-done' : k === at ? 'is-on' : ''; });
    d.querySelector('[data-lw-count]').textContent = 'Step ' + (at + 1) + ' of ' + n;
    d.querySelector('[data-lw-back]').hidden = at === 0;
    var next = d.querySelector('[data-lw-next]');
    next.textContent = at === n - 1 ? d._start : 'Next';
    if (at === n - 1) { paintInstall(); paintKeep(); }
    var st = d.querySelector('[data-lw-photo-state]');
    if (st) st.textContent = photoState();
    try { next.focus({ preventScroll: true }); } catch (e) { next.focus(); }
  }
  function photos() {
    var c = studioCtx();
    if (!c) return;
    /* The welcome closes (it counts as seen) and the photo sources setup opens in its place. */
    close({ keep: true });
    if (c.cmd) c.cmd('photoSetup');
    else if (c.openPanel) c.openPanel('settings');
  }
  function open(opts) {
    opts = opts || {};
    if (d) return Promise.resolve(d);
    return loadCss().then(function () {
      if (d) return d;
      var c = studioCtx();
      if (c && c.coach) try { c.coach('hide'); } catch (e) { /* optional */ }
      d = build();
      document.body.appendChild(d);
      try { d.showModal(); } catch (e) { d.setAttribute('open', ''); }
      if (window.IT && IT.sheet) IT.sheet(d, { mq: '(max-width: 640px)', head: '.lw-head', close: function () { close(); } });   /* a phone: grip and drag */
      document.documentElement.classList.add('lw-open');
      show(opts.step || 0);
      requestAnimationFrame(function () { requestAnimationFrame(function () { if (d) d.classList.add('is-on'); }); });
      try { window.dispatchEvent(new CustomEvent('le-welcome', { detail: { open: true, from: opts.from || 'first' } })); } catch (e) { /* old browsers */ }
      return d;
    });
  }
  function close(o) {
    o = o || {};
    if (!d) return;
    var node = d;
    d = null;
    markSeen();
    node.classList.remove('is-on');
    node.classList.add('is-off');
    document.documentElement.classList.remove('lw-open');
    setTimeout(function () { try { node.close(); } catch (e) { /* closed */ } node.remove(); }, reduced() ? 0 : 200);
    try { window.dispatchEvent(new CustomEvent('le-welcome', { detail: { open: false } })); } catch (e) { /* old browsers */ }
    var c = studioCtx();
    if (!o.keep && c && c.coach) setTimeout(function () { try { c.coach(0); } catch (e) { /* optional */ } }, 600);
  }
  /* The first visit: wait until the studio has drawn and no other dialog is open (a deep link may open one first). */
  function due() { return !seen() && !automated() && !framed() && !agent(); }
  function maybe() {
    if (!due()) return;
    var tries = 0;
    (function wait() {
      if (!due() || d) return;
      if (busy() && tries++ < 40) { setTimeout(wait, 1500); return; }
      if (busy()) return;
      open({ from: 'first' });
    })();
  }
  function boot() { setTimeout(maybe, 900); }
  if (document.readyState === 'complete') boot(); else window.addEventListener('load', boot);
  /* Install state can change while it is open (a prompt arrives, the app is installed). */
  window.addEventListener('le-pwa-ready', function () { var P = pwa(); if (P && P.on) { P.on('installable', paintInstall); P.on('installed', paintInstall); } });
  if (pwa() && pwa().on) { pwa().on('installable', paintInstall); pwa().on('installed', paintInstall); }
  window.addEventListener('le-online-libs', function () { var st = d && d.querySelector('[data-lw-photo-state]'); if (st) st.textContent = photoState(); });

  window.LEWelcome = { open: open, close: close, due: due, seen: seen, studio: studio, KEY: KEY, COFFEE: COFFEE, isOpen: function () { return !!d; }, step: function () { return at; } };
})();
