/* JustEdit Design Studio: set up photo libraries (module "stocksetup" in le-studio-lazy.js; styles in studio-stock-setup.css).
   - The first-run setup (owner, 20 Nov 2026): shown once, the first time Photos, Elements › Photos or the large gallery
     opens (LEStudioStock.maybeSetup), and from Settings and the gallery's Connect button. Step 1 says what is sent and to
     whom, with Openverse on; Continue is the one question before any online search (LE.stock.setConsent "allow", stored in
     localStorage le-online-libs), Not now keeps everything on this device ("deny"). Step 2 (optional): connect Openverse
     for faster searches and higher limits, Pixabay, Pexels, Unsplash. Step 3: done.
   - Each library's connect guide: one step at a time with a progress bar, the library's page opening in a new tab, paste
     (and, where the browser already allows it, the key found on the clipboard), an instant key check with one test
     request, the key shown masked, "What do I get?". Openverse: register with an email, confirm it, connect.
   - One dialog above whatever is open (the gallery's own layers: Tab stays inside, Escape closes, focus goes back).
   Keys stay in localStorage le-stock-keys (LE.stock.setKeys); nothing here is logged or sent anywhere but the library. */
(function () {
  'use strict';
  var LE = window.LE = window.LE || {};
  function S() { return window.LEStudioStock || null; }
  function U() { return (S() && S()._ui) || {}; }
  function api() { return LE.stock || null; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (ch) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]; }); }
  function el(html) { var t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstChild; }
  function toast(m) { var c = dlg && dlg.c || window.LEStudio; if (c && c.toast) c.toast(m); }
  function reduced() { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } }
  function tail(k) { k = String(k || ''); return k ? '••••' + k.slice(-4) : ''; }
  function num(n) { try { return Number(n).toLocaleString('en-GB'); } catch (e) { return String(n); } }

  var IC = {
    x: '<path d="M6 6l12 12M18 6L6 18"/>',
    left: '<path d="M15 5l-7 7 7 7"/>',
    right: '<path d="M9 5l7 7-7 7"/>',
    check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
    ext: '<path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 01-1 1H5a1 1 0 01-1-1V7a1 1 0 011-1h5"/>',
    shield: '<path d="M12 3.5l7 2.6v5.4c0 4.3-2.9 7.7-7 9-4.1-1.3-7-4.7-7-9V6.1z"/><path d="M9 12l2.2 2.2L15.5 10"/>',
    down: '<path d="M12 4v11M7.5 10.5L12 15l4.5-4.5M5 19.5h14"/>',
    gear: '<circle cx="12" cy="12" r="3"/><path d="M12 3.5v2.2M12 18.3v2.2M3.5 12h2.2M18.3 12h2.2M6 6l1.6 1.6M16.4 16.4L18 18M6 18l1.6-1.6M16.4 7.6L18 6"/>',
    eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>',
    eyeOff: '<path d="M3 3l18 18M10.6 6a9 9 0 011.4-.1c6 0 9.5 6.5 9.5 6.5a17 17 0 01-2.7 3.4M6.2 7.6C3.9 9.3 2.5 12 2.5 12S6 18.5 12 18.5a9 9 0 004-.9"/><path d="M9.9 9.9a3 3 0 004.2 4.2"/>',
    paste: '<rect x="6" y="4.5" width="12" height="16" rx="2"/><path d="M9.5 4.5V3.5h5v1M9 10h6M9 13.5h6M9 17h3.5"/>',
    key: '<circle cx="8" cy="15" r="3.5"/><path d="M10.5 12.5L19 4M16 7l2.5 2.5M14 9l2 2"/>',
    copy: '<rect x="8.5" y="8.5" width="11" height="11" rx="2"/><path d="M15.5 8.5V6a1.5 1.5 0 0 0-1.5-1.5H6A1.5 1.5 0 0 0 4.5 6v8A1.5 1.5 0 0 0 6 15.5h2.5"/>',
    mail: '<rect x="3.5" y="5.5" width="17" height="13" rx="2"/><path d="M4 7l8 6 8-6"/>',
    bolt: '<path d="M13 3L5 13.5h6L10.5 21 19 10h-6z"/>',
    photos: '<rect x="3.5" y="5" width="17" height="14" rx="2.5"/><path d="M3.5 15.5l4.5-4.5 4 4 3-3 5.5 5.5"/><circle cx="15.5" cy="9.5" r="1.5"/>',
    licence: '<path d="M7 3.5h7l4 4v13H7z"/><path d="M14 3.5v4h4M9.5 12h6M9.5 15.5h6"/>',
    warn: '<path d="M12 4l9 16H3z"/><path d="M12 10v4.5M12 17.2v.3"/>',
    spin: '<path d="M12 3.5a8.5 8.5 0 108.5 8.5"/>'
  };
  function ic(n, cls) { return '<svg class="pls-ic' + (cls ? ' ' + cls : '') + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (IC[n] || '') + '</svg>'; }

  /* ---------- What each library gives (plain words; numbers rounded down from each library's own figures) ---------- */
  var INFO = {
    justedit: { name: 'JustEdit collection', mark: 'LE', photos: 'Made for your designs', speed: 'Instant, works offline', licence: 'Free to use, no credit needed' },
    openverse: { name: 'Openverse', mark: 'Ov', photos: '800 million+ images', speed: 'Slower without an account', speedOn: 'Faster with your account', licence: 'Creative Commons, credit shown',
      get: 'Openverse gathers openly licensed images from museums, Flickr, Wikimedia and more. Free, and no account is needed to search. A free account makes searches faster and raises the limit from 200 a day.',
      time: 'Free · needs an email address' },
    pixabay: { name: 'Pixabay', mark: 'Pb', photos: '5 million+ photos and illustrations', speed: 'Fast · 100 searches a minute', licence: 'Pixabay licence, no credit needed',
      get: 'Bright, free photos, illustrations and vectors. No credit is needed when you use them.', time: 'Free key · about 2 minutes' },
    pexels: { name: 'Pexels', mark: 'Pe', photos: '3 million+ photos', speed: 'Fast · 200 searches an hour', licence: 'Pexels licence, credit appreciated',
      get: 'High-quality free photos by photographers around the world. A credit is appreciated, not required.', time: 'Free key · about 2 minutes' },
    unsplash: { name: 'Unsplash', mark: 'Un', photos: '5 million+ photos', speed: '50 searches an hour for new apps', licence: 'Unsplash licence, credit appreciated',
      get: 'Beautiful, high-resolution photography. A credit is appreciated, not required.', time: 'Free key · about 3 minutes' }
  };
  /* The connect guides. Links open in a new tab only when pressed (noopener). Each ends in "Paste your key". */
  var GUIDE = {
    pixabay: [
      { label: 'Account', title: 'Create a free Pixabay account', text: 'Sign up with an email address, or log in if you already have an account.', link: ['Open Pixabay sign-up', 'https://pixabay.com/accounts/register/'] },
      { label: 'Key', title: 'Find your key', text: 'While signed in, open the API page and scroll to “Parameters”. The first row, “key”, shows your personal key: one line of numbers and letters. Copy all of it.', link: ['Open the Pixabay API page', 'https://pixabay.com/api/docs/'] }
    ],
    pexels: [
      { label: 'Account', title: 'Join Pexels or log in', text: 'Joining is free and takes an email address.', link: ['Open Pexels', 'https://www.pexels.com/join/'] },
      { label: 'Key', title: 'Ask for your key', text: 'Open the API page and choose “Your API Key”. Pexels asks a few short questions: describe your use as “Personal design work in JustEdit” and accept the terms. Your key appears on the page. Copy all of it.', link: ['Open the Pexels API page', 'https://www.pexels.com/api/'] }
    ],
    unsplash: [
      { label: 'Account', title: 'Join Unsplash or log in', text: 'Joining is free and takes an email address.', link: ['Open Unsplash', 'https://unsplash.com/join'] },
      { label: 'App', title: 'Create an app', text: 'Open “Your apps” and choose “New Application”. Tick the boxes to accept the guidelines, then name it “My JustEdit” with a one-line description.', link: ['Open “Your apps” on Unsplash', 'https://unsplash.com/oauth/applications'] },
      { label: 'Key', title: 'Copy the Access Key', text: 'On your app’s page, scroll to “Keys” and copy the Access Key. Never the Secret key: JustEdit does not need it.', link: null }
    ]
  };
  /* What a pasted key looks like, to check it at once (anything else is still checked when the person presses Check). */
  var LOOKS = { pixabay: /^\d{4,12}-[0-9a-f]{16,40}$/i, pexels: /^[A-Za-z0-9]{40,70}$/, unsplash: /^[A-Za-z0-9_-]{30,64}$/ };
  var LABEL = { pixabay: 'API key', pexels: 'API key', unsplash: 'Access Key' };

  /* ---------- The dialog ---------- */
  var dlg = null;
  function libs() { return (U().providers ? U().providers() : []).filter(function (p) { return INFO[p.id]; }); }
  function prov(id) { return libs().filter(function (p) { return p.id === id; })[0] || null; }
  function connected(p) { return U().connected ? U().connected(p) : !!(p && p.hasKey); }
  function consent() { return U().consent ? U().consent() : ''; }
  function setConsent(v) { if (U().setConsent) U().setConsent(v); }
  function ovState() {
    var a = api(), o = a && a.keys ? a.keys().openverse || {} : {};
    if (o.token && o.tokenExp > Date.now()) return 'connected';
    if (o.clientId && o.clientSecret) return 'pending';
    return 'none';
  }
  function hasKey(id) { if (id === 'openverse') return ovState() === 'connected'; var a = api(); return !!(a && a.keys && a.keys()[id]); }

  /* o: { step: 'welcome' | 'libraries' | 'guide', id, c, first, onDone } */
  function open(o) {
    o = o || {};
    if (dlg) { dlg.c = o.c || dlg.c; go(o); return dlg; }
    var node = el('<div class="sx-modal pls-ov" role="dialog" aria-modal="true" aria-labelledby="pls-h">' +
      '<div class="pls-sheet">' +
        '<header class="pls-head"><button type="button" class="sx-iconbtn pls-back has-label" aria-label="Back" title="Back">' + ic('left') + '<span>Back</span></button>' +
          '<div class="pls-prog"></div>' +
          '<button type="button" class="sx-iconbtn pls-close has-label" aria-label="Close" title="Close">' + ic('x') + '<span>Close</span></button></header>' +
        '<div class="pls-body"></div>' +
        '<footer class="pls-foot"></footer>' +
      '</div></div>');
    document.body.appendChild(node);
    dlg = { node: node, c: o.c || window.LEStudio, wizard: false, back: null, made: {} };
    window.__lePlsOpen = true;
    var layer = { node: node, close: function () { close(); } };
    layer.escape = function () { close(); };
    dlg.layer = layer;
    if (U().pushLayer) U().pushLayer(layer);
    /* a phone: a sheet with a grip that follows the finger (le-motion.js) */
    if (LE.motion && LE.motion.tall) LE.motion.tall(node.querySelector('.pls-sheet'), { head: node.querySelector('.pls-head'), on: function () { return !!dlg && dlg.node === node; }, close: function () { close(); } });
    node.querySelector('.pls-close').onclick = function () { close(); };
    node.querySelector('.pls-back').onclick = function () { if (dlg && dlg.back) dlg.back(); };
    node.addEventListener('mousedown', function (e) { if (e.target === node) close(); });
    requestAnimationFrame(function () { node.classList.add('is-on'); });
    go(o);
    return dlg;
  }
  function go(o) {
    if (o.step === 'guide' && o.id && INFO[o.id]) { dlg.wizard = false; guide(o.id, null, function () { libraries(); }); }
    else if (o.step === 'libraries' || (o.step !== 'welcome' && consent() === 'allow')) { dlg.wizard = false; libraries(); }
    else welcome(!!o.first);
  }
  function close() {
    if (!dlg) return;
    var d = dlg;
    dlg = null;
    window.__lePlsOpen = false;
    if (U().popLayer) U().popLayer(d.layer);
    d.node.classList.remove('is-on');
    setTimeout(function () { d.node.remove(); }, reduced() ? 0 : 180);
  }
  /* One view: its progress, body and footer; the heading takes focus so a screen reader starts there. */
  function view(o) {
    var node = dlg.node, body = node.querySelector('.pls-body'), foot = node.querySelector('.pls-foot'), prog = node.querySelector('.pls-prog');
    node.setAttribute('data-view', o.name);
    body.innerHTML = '';
    foot.innerHTML = '';
    prog.innerHTML = '';
    dlg.back = o.back || null;
    node.querySelector('.pls-back').hidden = !o.back;
    if (o.steps) {
      var ol = el('<ol class="pls-steps" aria-label="Progress"></ol>');
      o.steps.forEach(function (lab, i) {
        var li = el('<li class="' + (i < o.at ? 'is-done' : i === o.at ? 'is-on' : '') + '"><span class="pls-dot" aria-hidden="true">' + (i < o.at ? ic('check') : i + 1) + '</span><span class="pls-lab">' + esc(lab) + '</span></li>');
        if (i === o.at) li.setAttribute('aria-current', 'step');
        ol.appendChild(li);
      });
      prog.appendChild(ol);
      prog.appendChild(el('<span class="sr-only">Step ' + (o.at + 1) + ' of ' + o.steps.length + '</span>'));
    }
    body.appendChild(o.body);
    (o.foot || []).forEach(function (b) { foot.appendChild(b); });
    foot.hidden = !foot.children.length;
    body.scrollTop = 0;
    var h = body.querySelector('h2');
    if (h) { h.id = 'pls-h'; h.tabIndex = -1; }
    var put = function () { var f = o.focus ? body.querySelector(o.focus) : null; try { (f || h).focus({ preventScroll: true }); } catch (e) {} };
    /* at once (the button pressed has just gone: focus must not fall to the page), and again once the dialog is drawn */
    put();
    requestAnimationFrame(function () { if (!dlg || !dlg.node.contains(document.activeElement) || document.activeElement === document.body) put(); });
  }
  function btn(label, cls, fn, extra) {
    var sub = /type="submit"/.test(extra || '');
    var b = el('<button' + (sub ? '' : ' type="button"') + ' class="btn ' + cls + '"' + (extra || '') + '>' + label + '</button>');
    if (fn) b.onclick = fn;
    return b;
  }
  function mark(id, big) { return '<span class="pls-mark' + (big ? ' is-big' : '') + '" data-p="' + esc(id) + '" aria-hidden="true">' + esc(INFO[id].mark) + '</span>'; }
  function facts(id) {
    var f = INFO[id], speed = id === 'openverse' && ovState() === 'connected' ? f.speedOn : f.speed;
    return '<ul class="pls-facts">' +
      '<li>' + ic('photos') + '<span>' + esc(f.photos) + '</span></li>' +
      '<li>' + ic('bolt') + '<span>' + esc(speed) + '</span></li>' +
      '<li>' + ic('licence') + '<span>' + esc(f.licence) + '</span></li></ul>';
  }

  /* ---------- Step 1: what is sent, to whom; the one question ---------- */
  var WIZ = ['Online search', 'More libraries', 'Done'];
  function welcome(first) {
    dlg.wizard = true;
    /* Off until the person turns it on (privacy first); a choice made before is kept. */
    var ovOn = !!(U().sources && U().sources().openverse === true);
    var b = el('<div class="pls-view pls-welcome">' +
      '<div class="pls-hero" aria-hidden="true"><span class="pls-tile t1"></span><span class="pls-tile t2"></span><span class="pls-tile t3"></span><span class="pls-hero-ic">' + ic('photos') + '</span></div>' +
      '<h2>Find more free photos online</h2>' +
      '<p class="pls-lede">The JustEdit collection works offline. Search free online libraries too, and millions more photos join your results.</p>' +
      '<label class="pls-switchrow" data-provider="openverse">' + mark('openverse') +
        '<span class="pls-switch-t"><b>Search Openverse</b><small>' + esc(INFO.openverse.photos) + ' · free · no account needed</small></span>' +
        '<input type="checkbox" role="switch" class="pls-switch-in"' + (ovOn ? ' checked' : '') + '><i aria-hidden="true"></i></label>' +
      '<ul class="pls-points">' +
        '<li>' + ic('shield') + '<span>Only the words you search for are sent. Nothing else leaves this device.</span></li>' +
        '<li>' + ic('down') + '<span>A photo you choose is downloaded from its library, with its credit.</span></li>' +
        '<li>' + ic('gear') + '<span>Change this any time in Settings.</span></li></ul>' +
      '</div>');
    var sw = b.querySelector('.pls-switch-in');
    view({ name: 'welcome', steps: WIZ, at: 0, body: b, foot: [
      btn('Not now', 'btn-ghost pls-notnow', function () {
        setConsent('deny');
        toast('Only the JustEdit collection is searched. Change it in Settings.');
        close();
      }),
      btn('Continue' + ic('right'), 'btn-gold pls-primary pls-continue', function () {
        if (U().setSource) U().setSource('openverse', sw.checked);
        setConsent('allow');
        libraries();
      })
    ], focus: first ? '.pls-continue' : null });
    /* The primary button is in the footer: give it focus there on a first run (Enter continues). */
    if (first) requestAnimationFrame(function () { var p = dlg && dlg.node.querySelector('.pls-continue'); if (p) try { p.focus({ preventScroll: true }); } catch (e) {} });
  }

  /* ---------- Step 2 (or Settings, Connect): every library, what it gives, connect or manage ---------- */
  function libraries() {
    var wiz = dlg.wizard;
    var b = el('<div class="pls-view pls-libraries">' +
      '<h2>' + (wiz ? 'Add more libraries' : 'Photo libraries') + (wiz ? ' <span class="pls-opt">Optional</span>' : '') + '</h2>' +
      '<p class="pls-lede">' + (wiz ? 'Each one adds more photos to your searches with a free personal key. Skip any you like: you can add them later.' : 'Where your photo searches look. Keys are stored only on this device.') + '</p>' +
      '<div class="pls-libs" role="list"></div>' +
      '<p class="pls-private">' + ic('shield') + '<span>JustEdit has no server. A key is only ever sent to its own library, when you search.</span></p>' +
      '</div>');
    var list = b.querySelector('.pls-libs');
    var n = U().libraryCount ? U().libraryCount() : 0;
    list.appendChild(el('<div class="pls-lib is-on" role="listitem" data-provider="justedit">' + mark('justedit') + '<div class="pls-lib-main"><div class="pls-lib-h"><b>JustEdit collection</b><span class="pls-pill is-on">' + ic('check') + 'Built in</span></div>' +
      '<p class="pls-lib-p">' + (n ? num(n) + ' photos made for designs. ' : '') + 'Works offline, no key, no credit needed.</p></div></div>'));
    libs().forEach(function (p) {
      var on = connected(p), id = p.id, key = id !== 'openverse' && hasKey(id), a = api();
      var pill = id === 'openverse' ? (ovState() === 'connected' ? '<span class="pls-pill is-on">' + ic('check') + 'Connected</span>' : on ? '<span class="pls-pill is-on">' + ic('check') + 'On</span>' : '<span class="pls-pill">Off</span>')
        : key ? '<span class="pls-pill is-on">' + ic('check') + 'Connected</span>' : '<span class="pls-pill">' + esc(INFO[id].time) + '</span>';
      var card = el('<div class="pls-lib' + (on ? ' is-on' : '') + '" role="listitem" data-provider="' + esc(id) + '">' + mark(id) +
        '<div class="pls-lib-main"><div class="pls-lib-h"><b>' + esc(p.name) + '</b>' + pill + '</div>' + facts(id) +
        '<details class="pls-get"><summary>What do I get?</summary><p>' + esc(INFO[id].get) + '</p></details>' +
        (key ? '<p class="pls-saved">Key <code>' + esc(tail(a.keys()[id])) + '</code> · stored only on this device</p>' : '') +
        '<div class="pls-lib-acts"></div></div></div>');
      var acts = card.querySelector('.pls-lib-acts');
      if (id === 'openverse') {
        var sw = el('<label class="pls-switchrow is-inline"><span class="pls-switch-t"><b>Search Openverse</b></span><input type="checkbox" role="switch" class="pls-switch-in"' + (on ? ' checked' : '') + '><i aria-hidden="true"></i></label>');
        sw.querySelector('input').onchange = function (e) { if (U().setSource) U().setSource('openverse', e.target.checked); toast(e.target.checked ? 'Openverse joins your searches' : 'Openverse turned off'); libraries(); var f = dlg && dlg.node.querySelector('.pls-lib[data-provider="openverse"] .pls-switch-in'); if (f) f.focus(); };
        acts.appendChild(sw);
        acts.appendChild(btn(ovState() === 'connected' ? 'Manage' : 'Connect for faster searches', (ovState() === 'connected' ? 'btn-ghost' : 'btn-secondary') + ' btn-sm pls-go', function () { guide('openverse', null, libraries); }, ' data-connect="openverse"'));
      } else {
        acts.appendChild(btn(key ? 'Manage' : 'Connect ' + esc(p.name), (key ? 'btn-ghost' : 'btn-secondary') + ' btn-sm pls-go', function () { guide(id, null, libraries); }, ' data-connect="' + esc(id) + '"'));
      }
      list.appendChild(card);
    });
    var anyNew = Object.keys(dlg.made).length > 0;
    view({ name: 'libraries', steps: wiz ? WIZ : null, at: 1, body: b, back: wiz ? function () { welcome(false); } : null,
      foot: wiz ? [btn(anyNew ? 'Continue' + ic('right') : 'Skip for now' + ic('right'), 'btn-gold pls-primary pls-next', done)] : [btn('Done', 'btn-gold pls-primary pls-done', function () { close(); })] });
  }

  /* ---------- Step 3: done ---------- */
  function done() {
    var rows = [['justedit', 'Built in, works offline', true]];
    libs().forEach(function (p) {
      var id = p.id, st = id === 'openverse' ? (!connected(p) ? ['Off', false] : ovState() === 'connected' ? ['Connected with your account', true] : ['On, no account', true]) : hasKey(id) ? ['Connected', true] : ['Not connected', false];
      rows.push([id, st[0], st[1]]);
    });
    var b = el('<div class="pls-view pls-done">' +
      '<span class="pls-success" aria-hidden="true">' + ic('check') + '</span>' +
      '<h2>You are all set</h2>' +
      '<p class="pls-lede">Type a search in Photos and every library below answers together. Change any of this in Settings › Online photo libraries.</p>' +
      '<ul class="pls-summary">' + rows.map(function (r) { return '<li data-provider="' + esc(r[0]) + '" class="' + (r[2] ? 'is-on' : '') + '">' + mark(r[0]) + '<b>' + esc(INFO[r[0]].name) + '</b><span>' + (r[2] ? ic('check') : '') + esc(r[1]) + '</span></li>'; }).join('') + '</ul>' +
      petOffer() +
      '</div>');
    view({ name: 'done', steps: WIZ, at: 2, body: b, back: libraries, foot: [btn('Start searching' + ic('right'), 'btn-gold pls-primary pls-start', function () {
      var want = b.querySelector('.pls-pet input');
      close();
      /* Optional pet companion: its code loads only now, and only when ticked (le-studio-lazy.js P._petPick). */
      if (want && want.checked && window.LEStudioPanels && window.LEStudioPanels._petPick) window.LEStudioPanels._petPick().catch(function () {});
      else focusSearch();
    })] });
  }
  /* Optional, off by default: a pet companion (le-studio-pets.js). Shown only when no pet lives here yet. */
  function petOffer() {
    var P = window.LEStudioPanels;
    if (!P || !P._petOn || P._petOn()) return '';
    return '<label class="pls-switchrow pls-pet"><span class="pls-switch-t"><b>Add a pet companion (optional)</b>' +
      '<small>A little pet in the top bar that checks your design and answers questions. Runs on this device; turn it off any time in Settings.</small></span>' +
      '<input type="checkbox" role="switch" class="pls-switch-in"><i aria-hidden="true"></i></label>';
  }
  function focusSearch() {
    var f = document.querySelector('.lsg-ov .lsg-bigsearch input') || document.querySelector('#sx-panel-body .pk-page.is-top input[type="search"]') || document.querySelector('#sx-panel-body input[type="search"]');
    if (f) setTimeout(function () { try { f.focus(); } catch (e) {} }, reduced() ? 0 : 200);
  }

  /* ---------- A library's guide: one step at a time ---------- */
  function guide(id, at, back) {
    if (id === 'openverse') { openverse(at, back); return; }
    var steps = GUIDE[id], p = prov(id);
    if (!steps || !p) { libraries(); return; }
    var labels = steps.map(function (s) { return s.label; }).concat(['Paste', 'Done']);
    var KEY = steps.length, DONE = steps.length + 1;
    if (at == null) at = hasKey(id) ? DONE : 0;
    var toList = back || libraries;
    var head = headFor(id, p, at, labels.length);
    if (at < KEY) {
      var s = steps[at];
      var b = el('<div class="pls-view pls-guide" data-provider="' + esc(id) + '" data-step="' + at + '">' + head +
        '<h2>' + esc(s.title) + '</h2><p class="pls-lede">' + esc(s.text) + '</p>' +
        (s.link ? '<a class="btn btn-secondary pls-ext" href="' + esc(s.link[1]) + '" target="_blank" rel="noopener noreferrer">' + esc(s.link[0]) + ic('ext') + '</a><p class="pls-fine">Opens in a new tab. Come back here when you are done.</p>' : '') +
        (at === 0 ? '<p class="pls-get-line"><b>What do I get?</b> ' + esc(INFO[id].get) + '</p>' : '') +
        '<button type="button" class="sx-link pls-skip">I already have a key</button>' +
        '</div>');
      b.querySelector('.pls-skip').onclick = function () { guide(id, KEY, back); };
      view({ name: 'guide', steps: labels, at: at, body: b, back: at ? function () { guide(id, at - 1, back); } : toList,
        foot: [btn(at ? 'Back' : 'All libraries', 'btn-ghost pls-prev', at ? function () { guide(id, at - 1, back); } : toList), btn('Next' + ic('right'), 'btn-gold pls-primary pls-next', function () { guide(id, at + 1, back); })] });
      return;
    }
    if (at === KEY) { keyStep(id, p, labels, head, back); return; }
    connectedStep(id, p, labels, head, back, null);
  }
  function headFor(id, p, at, n) { return '<div class="pls-gh">' + mark(id, true) + '<p class="pls-kicker">Connect ' + esc(p.name) + ' · step ' + (at + 1) + ' of ' + n + '</p></div>'; }
  function keyStep(id, p, labels, head, back) {
    var KEY = labels.length - 2;
    var b = el('<div class="pls-view pls-guide" data-provider="' + esc(id) + '" data-step="key">' + head +
      '<h2>Paste your ' + esc(LABEL[id]) + '</h2>' +
      '<p class="pls-lede">Copy the key from the ' + esc(p.name) + ' page, then paste it here. One test search checks it at once.</p>' +
      '<form class="pls-keyform" id="pls-kf" autocomplete="off" novalidate>' +
        '<label class="pls-label" for="pls-key">' + esc(p.name + ' ' + LABEL[id]) + '</label>' +
        '<div class="pls-keyrow"><input id="pls-key" class="sx-input pls-key-in" type="password" name="key" autocomplete="off" spellcheck="false" autocapitalize="off" aria-describedby="pls-key-st">' +
          '<button type="button" class="sx-iconbtn pls-reveal" aria-label="Show the key" aria-pressed="false">' + ic('eye') + '</button></div>' +
        '<div class="pls-keyacts"><button type="button" class="btn btn-secondary btn-sm pls-paste">' + ic('paste') + '<span>Paste</span></button>' +
          '<button type="button" class="sx-link pls-justsave">Save without checking</button></div>' +
        '<p id="pls-key-st" class="pls-status" role="status" aria-live="polite"></p>' +
      '</form></div>');
    var form = b.querySelector('form'), input = b.querySelector('.pls-key-in'), status = b.querySelector('.pls-status'), reveal = b.querySelector('.pls-reveal');
    var checking = false, timer = 0;
    function say(state, text) {
      status.setAttribute('data-state', state);
      status.innerHTML = (state === 'ok' ? ic('check') : state === 'err' ? ic('warn') : state === 'checking' ? ic('spin', 'is-spin') : '') + '<span>' + esc(text) + '</span>';
      input.setAttribute('aria-invalid', state === 'err' ? 'true' : 'false');
    }
    function clean(v) { return String(v || '').replace(/^\s+|\s+$/g, '').replace(/^bearer\s+/i, ''); }
    function save(v) {
      var part = {}; part[id] = v;
      try { api().setKeys(part); } catch (e) { say('err', e.message || 'This browser blocked saving the key.'); return false; }
      if (consent() !== 'allow') setConsent('allow');
      dlg.made[id] = 1;
      return true;
    }
    function check() {
      var v = clean(input.value);
      clearTimeout(timer);
      if (checking) return;
      if (!v) { say('err', 'Paste the key first.'); input.focus(); return; }
      checking = true;
      var go = dlg.node.querySelector('.pls-check');
      if (go) go.disabled = true;
      say('checking', 'Checking with ' + p.name + '…');
      api().verify(id, v).then(function (res) {
        checking = false;
        if (!dlg) return;
        if (!save(v)) { if (go) go.disabled = false; return; }
        toast(p.name + ' connected');
        connectedStep(id, prov(id), labels, head, back, 'It works: ' + p.name + ' found ' + (res.total ? num(res.total) + ' photos' : 'photos') + ' for a test search. Your searches now include ' + p.name + '.');
      }, function (err) {
        checking = false;
        if (!dlg) return;
        if (go) go.disabled = false;
        say('err', (err && err.message) || 'That key did not work.');
        input.focus();
      });
    }
    form.onsubmit = function (e) { e.preventDefault(); check(); };
    reveal.onclick = function () {
      var show = input.type === 'password';
      input.type = show ? 'text' : 'password';
      reveal.setAttribute('aria-pressed', String(show));
      reveal.setAttribute('aria-label', show ? 'Hide the key' : 'Show the key');
      reveal.innerHTML = ic(show ? 'eyeOff' : 'eye');
    };
    /* Pasted (or typed) and it looks like a key of this library: checked at once. */
    input.addEventListener('paste', function () { setTimeout(function () { if (clean(input.value)) check(); }, 0); });
    input.addEventListener('input', function () {
      clearTimeout(timer);
      if (status.getAttribute('data-state') === 'err') say('idle', '');
      var v = clean(input.value);
      if (LOOKS[id] && LOOKS[id].test(v)) timer = setTimeout(check, 450);
    });
    b.querySelector('.pls-paste').onclick = function () {
      var cb = navigator.clipboard;
      if (!cb || !cb.readText) { say('idle', 'Click the box and press Ctrl V (⌘ V on a Mac) to paste.'); input.focus(); return; }
      cb.readText().then(function (t) {
        t = clean(t);
        if (!t) { say('idle', 'The clipboard is empty. Copy the key on the ' + p.name + ' page first.'); input.focus(); return; }
        input.value = t;
        check();
      }, function () { say('idle', 'This browser did not allow pasting from here. Click the box and press Ctrl V (⌘ V on a Mac).'); input.focus(); });
    };
    b.querySelector('.pls-justsave').onclick = function () {
      var v = clean(input.value);
      if (!v) { say('err', 'Paste the key first.'); input.focus(); return; }
      if (save(v)) { toast(p.name + ' key saved on this device'); connectedStep(id, prov(id), labels, head, back, 'Saved without a check. If searches fail, check the key here.'); }
    };
    view({ name: 'guide', steps: labels, at: KEY, body: b, back: function () { guide(id, KEY - 1, back); }, focus: '.pls-key-in',
      foot: [btn('Back', 'btn-ghost pls-prev', function () { guide(id, KEY - 1, back); }), btn('Check key', 'btn-gold pls-primary pls-check', null, ' type="submit" form="pls-kf"')] });
    /* Where this browser already allows reading the clipboard (never asked from here): a key found there is filled in. */
    try {
      if (navigator.permissions && navigator.permissions.query && navigator.clipboard && navigator.clipboard.readText) {
        navigator.permissions.query({ name: 'clipboard-read' }).then(function (r) {
          if (!r || r.state !== 'granted') return null;
          return navigator.clipboard.readText().then(function (t) {
            t = clean(t);
            if (!dlg || !input.isConnected || input.value || !(LOOKS[id] && LOOKS[id].test(t))) return;
            input.value = t;
            say('checking', 'Found a ' + p.name + ' key on your clipboard. Checking it…');
            check();
          });
        }).catch(function () {});
      }
    } catch (e) {}
  }
  function connectedStep(id, p, labels, head, back, msg) {
    var a = api(), key = a.keys()[id] || '';
    head = headFor(id, p, labels.length - 1, labels.length);
    var toList = back || libraries;
    var b = el('<div class="pls-view pls-guide pls-connected" data-provider="' + esc(id) + '" data-step="done">' + head +
      '<span class="pls-success" aria-hidden="true">' + ic('check') + '</span>' +
      '<h2>' + esc(p.name) + ' is connected</h2>' +
      (msg ? '<p class="pls-status" data-state="ok" role="status">' + ic('check') + '<span>' + esc(msg) + '</span></p>' : '<p class="pls-lede">Your photo searches include ' + esc(p.name) + '.</p>') +
      (key ? '<p class="pls-saved">' + esc(LABEL[id]) + ' <code>' + esc(tail(key)) + '</code> · stored only on this device</p>' : '') +
      '<p class="pls-get-line"><b>What do I get?</b> ' + esc(INFO[id].get) + '</p>' +
      facts(id) +
      '<div class="pls-keyacts"><button type="button" class="btn btn-ghost btn-sm pls-replace">Replace key</button><button type="button" class="sx-link pls-remove" data-le-help="stock-key-remove" data-le-help-at="none">Remove key</button></div>' +
      (p.termsUrl ? '<p class="pls-fine"><a href="' + esc(p.termsUrl) + '" target="_blank" rel="noopener noreferrer">' + esc(p.name) + ' terms and licence</a></p>' : '') +
      '</div>');
    b.querySelector('.pls-replace').onclick = function () { guide(id, labels.length - 2, back); };
    b.querySelector('.pls-remove').onclick = function () {
      var part = {}; part[id] = '';
      try { a.setKeys(part); } catch (e) {}
      delete dlg.made[id];
      toast(p.name + ' key removed from this device');
      guide(id, 0, back);
    };
    view({ name: 'guide', steps: labels, at: labels.length - 1, body: b, back: toList, foot: [btn(dlg.wizard ? 'Back to libraries' : 'All libraries', 'btn-gold pls-primary pls-tolist', toList)] });
  }

  /* ---------- Openverse: register this device (email), confirm, connect ---------- */
  var OV = ['Register', 'Confirm', 'Done'];
  function openverse(at, back) {
    var a = api(), o = a.keys().openverse || {}, p = prov('openverse');
    var toList = back || libraries;
    var stNow = ovState();
    if (at == null) at = stNow === 'connected' ? 2 : stNow === 'pending' ? 1 : 0;
    var head = '<div class="pls-gh">' + mark('openverse', true) + '<p class="pls-kicker">Connect Openverse · step ' + (at + 1) + ' of 3</p></div>';
    var b, foot;
    if (at === 0) {
      var B = a.budget ? a.budget() : null;
      b = el('<div class="pls-view pls-guide" data-provider="openverse" data-step="0">' + head +
        '<h2>Faster Openverse searches</h2>' +
        '<p class="pls-lede">Without an account, Openverse allows 20 searches a minute and 200 a day' + (B && B.anonymous ? ' (' + B.day.left + ' left today)' : '') + ', and it can be slow. A free registration raises both. Openverse sends one email to confirm it.</p>' +
        '<form class="pls-keyform" id="pls-kf" novalidate><label class="pls-label" for="pls-email">Your email address</label>' +
          '<input id="pls-email" class="sx-input" name="email" type="email" autocomplete="email" required value="' + esc(o.email || '') + '" aria-describedby="pls-key-st">' +
          '<p id="pls-key-st" class="pls-status" role="status" aria-live="polite"></p></form>' +
        '<p class="pls-fine">Your email goes only to Openverse, to confirm the registration.</p>' +
        '<details class="pls-own"><summary>I already have a client ID and secret</summary><form class="pls-keyform pls-ownform" novalidate>' +
          '<label class="pls-label" for="pls-cid">Client ID</label><input id="pls-cid" class="sx-input" name="id" autocomplete="off" spellcheck="false">' +
          '<label class="pls-label" for="pls-csec">Client secret</label><input id="pls-csec" class="sx-input" name="secret" type="password" autocomplete="off" spellcheck="false">' +
          '<div class="pls-keyacts"><button type="submit" class="btn btn-secondary btn-sm">Save and connect</button></div></form></details>' +
        '</div>');
      var f = b.querySelector('#pls-kf'), stl = f.querySelector('.pls-status');
      f.onsubmit = function (e) {
        e.preventDefault();
        var go = dlg.node.querySelector('.pls-register');
        var email = f.querySelector('[name=email]').value.trim();
        if (!email || email.indexOf('@') < 1) { stl.setAttribute('data-state', 'err'); stl.innerHTML = ic('warn') + '<span>Enter the email address Openverse should confirm.</span>'; f.querySelector('input').focus(); return; }
        if (go) go.disabled = true;
        stl.setAttribute('data-state', 'checking'); stl.innerHTML = ic('spin', 'is-spin') + '<span>Registering with Openverse…</span>';
        a.registerOpenverse({ base: 'JustEdit', email: email }).then(function () {
          if (U().setSource) U().setSource('openverse', true);
          if (consent() !== 'allow') setConsent('allow');
          toast('Check your email to confirm Openverse');
          if (dlg) openverse(1, back);
        }, function (err) {
          if (go) go.disabled = false;
          stl.setAttribute('data-state', 'err'); stl.innerHTML = ic('warn') + '<span>' + esc((err && err.message) || 'Could not register.') + '</span>';
        });
      };
      var own = b.querySelector('.pls-ownform');
      own.onsubmit = function (e) {
        e.preventDefault();
        var id = own.querySelector('[name=id]').value.trim(), sec = own.querySelector('[name=secret]').value.trim();
        if (!id || !sec) { toast('Paste both the client ID and the secret.'); return; }
        try { a.setKeys({ openverse: { clientId: id, clientSecret: sec, token: '', tokenExp: 0 } }); } catch (err) { toast(err.message); return; }
        if (U().setSource) U().setSource('openverse', true);
        openverse(1, back);
      };
      foot = [btn('All libraries', 'btn-ghost pls-prev', toList), btn('Register', 'btn-gold pls-primary pls-register', null, ' type="submit" form="pls-kf"')];
      view({ name: 'guide', steps: OV, at: 0, body: b, back: toList, foot: foot });
      return;
    }
    if (at === 1) {
      b = el('<div class="pls-view pls-guide" data-provider="openverse" data-step="1">' + head +
        '<span class="pls-success is-wait" aria-hidden="true">' + ic('mail') + '</span>' +
        '<h2>Check your email</h2>' +
        '<p class="pls-lede">Openverse sent a link to ' + esc(o.email || 'your inbox') + '. Open it, then come back and press Connect. Until then, searches work as before.</p>' +
        '<p class="pls-saved">Client ID <code>' + esc(tail(o.clientId)) + '</code> · secret <code>' + esc(tail(o.clientSecret)) + '</code></p>' +
        (o.clientId && o.clientSecret ? '<div class="pls-keep" role="group" aria-labelledby="pls-keep-h"><p class="pls-keep-h" id="pls-keep-h">' + ic('key') + '<b>Keep a copy of your client ID and secret</b></p>' +
          '<p class="pls-keep-p">Openverse shows them only once. They are saved in this browser, so you can use them on another browser or device later: paste them under "I already have a client ID and secret". If you lose them, you can register again with the same email.</p>' +
          '<div class="pls-keep-acts"><button type="button" class="btn btn-secondary btn-sm pls-keep-dl">' + ic('download') + 'Save as a file</button>' +
          '<button type="button" class="btn btn-ghost btn-sm pls-keep-copy">' + ic('copy') + 'Copy both</button></div>' +
          '<p class="pls-keep-st" role="status" aria-live="polite"></p></div>' : '') +
        '<p class="pls-status" role="status" aria-live="polite"></p>' +
        '<button type="button" class="sx-link pls-forget">Forget these and start again</button></div>');
      var st1 = b.querySelector('.pls-status');
      var keepTxt = 'Openverse app for JustEdit\nEmail: ' + (o.email || '') + '\nClient ID: ' + (o.clientId || '') + '\nClient secret: ' + (o.clientSecret || '') +
        '\n\nKeep this file private. To use it on another browser or device: Photos, Photo sources, Openverse, "I already have a client ID and secret".\n';
      var kst = b.querySelector('.pls-keep-st');
      if (b.querySelector('.pls-keep-dl')) b.querySelector('.pls-keep-dl').onclick = function () {
        var url = URL.createObjectURL(new Blob([keepTxt], { type: 'text/plain' })), d = document.createElement('a');
        d.href = url; d.download = 'justedit-openverse-keys.txt'; document.body.appendChild(d); d.click(); d.remove();
        setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
        kst.textContent = 'Saved justedit-openverse-keys.txt to your downloads.';
      };
      if (b.querySelector('.pls-keep-copy')) b.querySelector('.pls-keep-copy').onclick = function () {
        (navigator.clipboard && navigator.clipboard.writeText ? navigator.clipboard.writeText(keepTxt) : Promise.reject()).then(function () { kst.textContent = 'Copied. Paste it somewhere safe, such as a password manager.'; },
          function () { kst.textContent = 'Could not copy here. Use Save as a file instead.'; });
      };
      b.querySelector('.pls-forget').onclick = function () { a.setKeys({ openverse: { clientId: '', clientSecret: '', token: '', tokenExp: 0 } }); openverse(0, back); };
      var conn = btn('I confirmed it: connect', 'btn-gold pls-primary pls-connect', function () {
        conn.disabled = true;
        st1.setAttribute('data-state', 'checking'); st1.innerHTML = ic('spin', 'is-spin') + '<span>Connecting to Openverse…</span>';
        a.tokenOpenverse().then(function (t) {
          if (!dlg) return;
          if (t) { dlg.made.openverse = 1; toast('Openverse connected'); openverse(2, back); }
          else { conn.disabled = false; st1.setAttribute('data-state', 'err'); st1.innerHTML = ic('warn') + '<span>Openverse has not confirmed it yet. Open the link in the email, then try again.</span>'; }
        }, function (err) {
          conn.disabled = false;
          st1.setAttribute('data-state', 'err'); st1.innerHTML = ic('warn') + '<span>' + esc((err && err.message) || 'Open the link in the email, then try again.') + '</span>';
        });
      });
      view({ name: 'guide', steps: OV, at: 1, body: b, back: function () { openverse(0, back); }, foot: [btn('Back', 'btn-ghost pls-prev', function () { openverse(0, back); }), conn] });
      return;
    }
    b = el('<div class="pls-view pls-guide pls-connected" data-provider="openverse" data-step="done">' + head +
      '<span class="pls-success" aria-hidden="true">' + ic('check') + '</span>' +
      '<h2>Openverse is connected</h2>' +
      '<p class="pls-status" data-state="ok">' + ic('check') + '<span>Faster searches and a higher limit. ' + (o.tokenExp ? 'Connected until ' + esc(new Date(o.tokenExp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })) + '; it renews by itself.' : '') + '</span></p>' +
      '<p class="pls-fine pls-quota"></p>' + facts('openverse') +
      '<button type="button" class="sx-link pls-forget">Forget these credentials</button>' +
      (p && p.disclaimer ? '<p class="pls-fine">' + esc(p.disclaimer) + '</p>' : '') + '</div>');
    var quota = b.querySelector('.pls-quota');
    if (a.rateLimit) a.rateLimit().then(function (r) { if (r && r.requestsToday != null) quota.textContent = r.requestsToday + ' searches today'; }).catch(function () {});
    b.querySelector('.pls-forget').onclick = function () { a.setKeys({ openverse: { clientId: '', clientSecret: '', token: '', tokenExp: 0 } }); toast('Openverse credentials removed from this device'); openverse(0, back); };
    view({ name: 'guide', steps: OV, at: 2, body: b, back: toList, foot: [btn(dlg.wizard ? 'Back to libraries' : 'All libraries', 'btn-gold pls-primary pls-tolist', toList)] });
  }

  window.LEStudioStockSetup = { open: open, close: close, isOpen: function () { return !!dlg; }, _info: INFO, _guides: GUIDE, _looks: LOOKS };
})();
