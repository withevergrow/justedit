/* JustEdit: "Understand the business", the setup questions for a business profile (LE.profileSetup), opened by
   LE.profile.setup(). One question per screen with big answers and progress dots: kind of business, country, tax
   registration (the country's own name for it and its threshold in one line), currency, what they make most, then name,
   logo and contact. Every question can be skipped; "Skip setup" fills smart defaults. Answers save as they are given.
   Rules and labels: assets/data/profile-rules.json. Styles: assets/css/le-profile.css (.bps-*). */
(function () {
  'use strict';
  var LE = window.LE;
  if (!LE || !LE.profile) return;
  var P = LE.profile;

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function el(html) { var t = document.createElement('template'); t.innerHTML = String(html).trim(); return t.content.firstChild; }
  function svg(d, size) { return '<svg viewBox="0 0 24 24" width="' + (size || 24) + '" height="' + (size || 24) + '" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + d + '"/></svg>'; }
  var KIND_IC = {
    freelancer: 'M4 5.5h16v10H4zM2 18.5h20M10 8.5l-2 2 2 2M14 8.5l2 2-2 2',
    shop: 'M4 9l1.5-5h13L20 9M4 9v11h16V9M4 9h16M4 9a2.7 2.7 0 005.3 0 2.7 2.7 0 005.4 0A2.7 2.7 0 0020 9M10 20v-5h4v5',
    restaurant: 'M7 3v7a2 2 0 002 2v9M11 3v7a2 2 0 01-2 2M9 3v6M17 21V3c-2 1-3 3.5-3 7 0 1.7 1.3 3 3 3',
    salon: 'M6 9a3 3 0 100-6 3 3 0 000 6zM6 21a3 3 0 100-6 3 3 0 000 6zM8.4 7.6L20 18.5M8.4 16.4L20 5.5',
    agency: 'M12 3l9 5-9 5-9-5zM3 12.5l9 5 9-5M3 17l9 5 9-5',
    trade: 'M14.5 5.5a4 4 0 00-5.2 5.2L3.5 16.5a2.1 2.1 0 003 3l5.8-5.8a4 4 0 005.2-5.2l-2.6 2.6-2.4-.6-.6-2.4z',
    manufacturer: 'M3 21V10.5l5.5 3.5V10.5l5.5 3.5V6.5l2.5-1.5L19 6.5V21zM3 21h18M7 17.5h2M12 17.5h2M16.5 17.5h1',
    school: 'M2 9l10-5 10 5-10 5zM6 11v5c0 1.6 2.7 3 6 3s6-1.4 6-3v-5M21.5 9v6',
    ngo: 'M12 20s-7.5-4.6-7.5-10.2A4.1 4.1 0 0112 7.6a4.1 4.1 0 017.5 2.2C19.5 15.4 12 20 12 20z',
    legal: 'M12 3.5v17M7 20.5h10M5 7h14M12 5.5V7M5 7l-3 7a3 3 0 006 0zM19 7l-3 7a3 3 0 006 0z',
    landlord: 'M3 11l9-7 9 7M5 9.5V20h14V9.5M10 20v-5.5h4V20',
    photographer: 'M4 8h3l2-3h6l2 3h3v11H4zM12 16.5a3.5 3.5 0 100-7 3.5 3.5 0 000 7z',
    events: 'M5 5.5h14V20H5zM5 9.5h14M9 3.5v4M15 3.5v4M12 12.2l1 2.1 2.3.3-1.7 1.6.4 2.3-2-1.1-2 1.1.4-2.3-1.7-1.6 2.3-.3z',
    other: 'M5 5h5v5H5zM14 5h5v5h-5zM5 14h5v5H5zM14 14h5v5h-5z'
  };
  var MAKE_IC = {
    invoice: 'M6 3h9l3 3v15H6zM15 3v3h3M9 10h6M9 13.5h6M9 17h3.5',
    quote: 'M6 3h12v18H6zM9 7.5h6M9 11h6M9 14.5h4M14 17.5l1.2 1.2 2.3-2.4',
    receipt: 'M6 3h12v18l-2-1.4-2 1.4-2-1.4-2 1.4-2-1.4-2 1.4zM9 8h6M9 11.5h6M9 15h3',
    menu: 'M6 3h12v18H6zM12 6.5v2M9 11h6M9 14h6M9 17h6',
    pricelist: 'M3.5 12V4h8l9 9-8 8zM8 8.5h.01',
    poster: 'M5 3h14v18H5zM5 15.5l4-4 4 4 2-2 4 4M14.5 8h.01',
    card: 'M3 6h18v12H3zM7 10h6M7 13.5h4M15.5 12.5h2',
    letterhead: 'M6 3h12v18H6zM9 6.5h3M9 11h6M9 14h6M9 17h4',
    certificate: 'M4 4h16v12H4zM8 8h8M8 11h5M14 16v5l2-1.3 2 1.3v-5',
    voucher: 'M3 7h18v3.5a1.5 1.5 0 000 3V17H3v-3.5a1.5 1.5 0 000-3zM10 7v10',
    social: 'M4 4h16v16H4zM4 15l5-5 4 4 2.5-2.5L20 16',
    payment: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2.5v2.5H14zM17.5 17.5H20V20h-2.5zM14 18.5h1.5'
  };
  var CHECK = svg('M5 12.5l4.5 4.5L19 7.5', 16);
  var BACK = svg('M15 5l-7 7 7 7', 22);
  var COUNTRIES = ['IN', 'GB', 'US', 'AU', 'CA', 'AE', 'DE', 'FR', 'NL', 'IE', 'SG', 'NZ', 'ZA', 'JP', 'BR', 'CN'];
  var ALL_STEPS = ['kind', 'country', 'tax', 'currency', 'makes', 'details'];
  var W = { segment: 'business', setupTitle: 'Last thing: your business', setupLine: 'This goes on everything you make. Add the address, tax numbers and bank details later in the full profile.', nameLabel: 'Business name', namePlaceholder: 'Harbour Bakery', aria: 'Set up your business profile' };
  var STEPS = ALL_STEPS.slice();   /* a school segment asks only the last screen (no tax or business questions) */

  var ST = null;

  function currencyName(code) {
    try { if (Intl.DisplayNames) { var n = new Intl.DisplayNames([navigator.language || 'en'], { type: 'currency' }).of(code); if (n && n !== code) return n; } } catch (e) {}
    return code;
  }
  function currencySymbol(code) {
    try {
      var parts = new Intl.NumberFormat(navigator.language || 'en', { style: 'currency', currency: code, currencyDisplay: 'narrowSymbol' }).formatToParts(0);
      for (var i = 0; i < parts.length; i++) if (parts[i].type === 'currency') return parts[i].value;
    } catch (e) {}
    return code;
  }
  function kindOf(id) { return P.kinds().filter(function (k) { return k.id === id; })[0] || null; }
  function countryName(c) { var t = P.taxInfo(c); return c && t.code === c ? t.name : (c || 'Other country'); }
  function taxQuestion(c) { var t = P.taxInfo(c); return t.ask || ('Are you registered for ' + t.tax + '?'); }

  /* Smart defaults for anything not answered (Skip setup, or skipped questions at the end). */
  function defaults(p) {
    var patch = {};
    var country = p.country || P.localeCountry();
    if (!p.country && country) patch.country = country;
    if (!p.currency) { var cur = P.taxInfo(country).currency; if (cur) patch.currency = cur; }
    if (!p.makes || !p.makes.length) { var k = kindOf(p.kind); patch.makes = (k && k.makes) || ['invoice', 'receipt']; }
    return patch;
  }

  function close(result) {
    if (!ST) return;
    var s = ST;
    ST = null;
    document.removeEventListener('keydown', onKey, true);
    s.node.classList.remove('is-on');
    s.node.setAttribute('inert', '');
    s.node.style.pointerEvents = 'none';
    setTimeout(function () { s.node.remove(); }, 260);
    if (s.prev && s.prev.focus) try { s.prev.focus({ preventScroll: true }); } catch (e) {}
    s.resolve(result || null);
  }
  function skipAll() {
    var p = P.get(), patch = defaults(p);
    if (p.setup !== 'done') patch.setup = 'skipped';
    P.set(patch);
    close(P.get());
  }
  function onKey(e) {
    if (!ST) return;
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); skipAll(); return; }
    if (e.key !== 'Tab') return;
    var f = [].slice.call(ST.node.querySelectorAll('button:not([disabled]),input:not([disabled]),[tabindex="0"]')).filter(function (x) { return x.offsetParent !== null; });
    if (!f.length) return;
    if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
    else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
  }

  function dots() {
    var d = ST.node.querySelector('.bps-dots');
    d.innerHTML = '';
    STEPS.forEach(function (s, i) { d.appendChild(el('<i class="' + (i < ST.i ? 'is-done' : i === ST.i ? 'is-on' : '') + '"></i>')); });
    d.setAttribute('aria-label', ST.i < STEPS.length ? 'Question ' + (ST.i + 1) + ' of ' + STEPS.length : 'Finished');
    d.setAttribute('aria-valuenow', String(Math.min(ST.i + 1, STEPS.length)));
    ST.node.querySelector('.bps-back').hidden = ST.i === 0 || ST.i >= STEPS.length;
    ST.node.querySelector('.bps-skipall').hidden = ST.i >= STEPS.length;
  }
  function go(i, dir) {
    ST.i = i;
    var stage = ST.node.querySelector('.bps-stage');
    /* the screen on show: the last child (earlier ones may still be sliding away after a quick Back or Next) */
    var old = [].filter.call(stage.children, function (x) { return !x.hasAttribute('inert'); }).pop() || null;
    var screen = i < STEPS.length ? build(STEPS[i]) : finish();
    quiet(screen);
    screen.classList.add(dir < 0 ? 'from-left' : 'from-right');
    if (old) {
      /* The leaving screen is inert and gives up its ids, so the new one's fields are the only ones found. */
      old.setAttribute('inert', '');
      [].forEach.call(old.querySelectorAll('[id]'), function (x) { x.removeAttribute('id'); });
      old.classList.add(dir < 0 ? 'to-right' : 'to-left');
      setTimeout(function () { old.remove(); }, 280);
    }
    stage.appendChild(screen);
    requestAnimationFrame(function () { requestAnimationFrame(function () { screen.classList.remove('from-left', 'from-right'); }); });
    dots();
    var h = screen.querySelector('.bps-title');
    if (h) setTimeout(function () { try { h.focus({ preventScroll: true }); } catch (e) {} }, 40);
    screen.scrollTop = 0;
  }
  /* Big answers carry their explainer as a hover card and ? / F1, without the corner "i" (le-panelux "none"):
     the "i" would sit on the tick and steal the tap from the small Back button. */
  function quiet(root) { [].forEach.call(root.querySelectorAll('[data-le-help]'), function (x) { x.setAttribute('data-le-help-at', 'none'); }); }
  function next() { go(ST.i + 1, 1); }
  function back() { if (ST.i > 0) go(ST.i - 1, -1); }

  /* A screen: eyebrow, title, line, answers, and a footer with Skip and (for some) Continue. */
  function screenShell(o) {
    var s = el('<section class="bps-screen" data-step="' + esc(o.step) + '" aria-labelledby="bps-t-' + esc(o.step) + '">' +
      '<div class="bps-scroll"><p class="bps-eyebrow">' + esc(o.eyebrow) + '</p><h2 class="bps-title" id="bps-t-' + esc(o.step) + '" tabindex="-1">' + esc(o.title) + '</h2>' +
      (o.line ? '<p class="bps-line">' + o.line + '</p>' : '') + '<div class="bps-answers"></div></div>' +
      '<div class="bps-foot"><button type="button" class="bps-skip" data-le-help="profile-setup-skip-one">Skip this question</button>' +
      (o.cont ? '<button type="button" class="btn btn-gold bps-next" data-le-help="profile-setup-continue">' + esc(o.cont) + '</button>' : '') + '</div></section>');
    s.querySelector('.bps-skip').onclick = function () { if (o.onSkip) o.onSkip(); next(); };
    var c = s.querySelector('.bps-next');
    if (c) c.onclick = function () { if (o.onNext) o.onNext(); next(); };
    return s;
  }
  function tile(o) {
    var b = el('<button type="button" class="bps-tile' + (o.cls ? ' ' + o.cls : '') + '" aria-pressed="' + (o.on ? 'true' : 'false') + '" data-le-help="' + esc(o.help) + '" data-value="' + esc(o.value) + '">' +
      (o.icon ? '<span class="bps-tile-ic">' + o.icon + '</span>' : '') +
      '<span class="bps-tile-txt"><b>' + esc(o.label) + '</b>' + (o.sub ? '<small>' + esc(o.sub) + '</small>' : '') + '</span><span class="bps-tick">' + CHECK + '</span></button>');
    return b;
  }
  function pickOne(box, b) {
    [].forEach.call(box.querySelectorAll('.bps-tile'), function (x) { x.setAttribute('aria-pressed', String(x === b)); });
  }

  function build(step) {
    var p = P.get(), n = STEPS.indexOf(step) + 1, eyebrow = 'Question ' + n + ' of ' + STEPS.length;
    var s, box;
    if (step === 'kind') {
      s = screenShell({ step: step, eyebrow: eyebrow, title: 'What kind of business is it?', line: 'So we only ask for what your invoices, receipts and cards really need.', onSkip: function () {} });
      box = s.querySelector('.bps-answers'); box.classList.add('is-grid');
      P.kinds().forEach(function (k) {
        var b = tile({ value: k.id, label: k.label, icon: svg(KIND_IC[k.id] || KIND_IC.other, 26), on: p.kind === k.id, help: 'profile-setup-kind' });
        b.onclick = function () {
          pickOne(box, b);
          var patch = { kind: k.id };
          /* What they make follows the kind until they choose it themselves. */
          if (!ST.makesTouched) patch.makes = k.makes || [];
          P.set(patch);
          setTimeout(function () { if (ST && STEPS[ST.i] === 'kind') next(); }, 220);
        };
        box.appendChild(b);
      });
      return s;
    }
    if (step === 'country') {
      var guess = p.country || (ST.opts.country && String(ST.opts.country).toUpperCase()) || P.localeCountry();
      var cur = guess;
      s = screenShell({ step: step, eyebrow: eyebrow, title: 'Where is it based?', line: guess ? 'We guessed from this device. Change it if that is not right.' : 'Your country decides the tax numbers and the date and money formats.',
        cont: 'Continue', onNext: function () { if (cur) P.set({ country: cur === '_' ? '' : cur }); }, onSkip: function () {} });
      box = s.querySelector('.bps-answers'); box.classList.add('is-grid', 'is-dense');
      var order = COUNTRIES.slice();
      if (guess && order.indexOf(guess) > 0) { order.splice(order.indexOf(guess), 1); order.unshift(guess); }
      if (guess && order.indexOf(guess) < 0) order.unshift(guess);
      order.forEach(function (c) {
        var t = P.taxInfo(c);
        var b = tile({ value: c, label: countryName(c), sub: t.code === c ? t.tax.charAt(0).toUpperCase() + t.tax.slice(1) : '', on: c === guess, help: 'profile-setup-country', cls: 'is-row' });
        b.onclick = function () { pickOne(box, b); cur = c; };
        b.ondblclick = function () { cur = c; P.set({ country: c }); next(); };
        box.appendChild(b);
      });
      var other = tile({ value: '_', label: 'Somewhere else', sub: 'Tax shown as optional', on: false, help: 'profile-setup-country', cls: 'is-row' });
      other.onclick = function () { pickOne(box, other); cur = '_'; };
      box.appendChild(other);
      return s;
    }
    if (step === 'tax') {
      var t = P.taxInfo(p.country);
      s = screenShell({ step: step, eyebrow: eyebrow, title: taxQuestion(p.country), line: esc(t.threshold || '') + (t.threshold ? ' <span class="bps-fine">Check with your tax office or accountant if unsure.</span>' : ''), onSkip: function () {} });
      box = s.querySelector('.bps-answers'); box.classList.add('is-list');
      var idName = (t.ids || []).map(function (k) { return P.ID_LABELS[k]; }).filter(Boolean)[0] || 'tax number';
      [['yes', 'Yes, registered', 'Your ' + idName + ' and the tax on each line go on every invoice.'],
        ['no', 'Not registered', 'We keep tax numbers and tax columns out of the way.'],
        ['', 'Not sure yet', 'Tax fields stay visible but optional.']].forEach(function (a) {
        var b = tile({ value: a[0] || 'unsure', label: a[1], sub: a[2], on: p.setup && p.taxReg === a[0], help: 'profile-setup-tax', cls: 'is-row is-big' });
        b.onclick = function () { pickOne(box, b); P.set({ taxReg: a[0] }); setTimeout(function () { if (ST && STEPS[ST.i] === 'tax') next(); }, 220); };
        box.appendChild(b);
      });
      return s;
    }
    if (step === 'currency') {
      var sug = p.currency || P.taxInfo(p.country).currency || 'USD';
      var pick = sug;
      s = screenShell({ step: step, eyebrow: eyebrow, title: 'Which currency do you charge in?', line: 'Used for prices, totals and payment codes. You can change it on any single document.',
        cont: 'Continue', onNext: function () { P.set({ currency: pick }); }, onSkip: function () {} });
      box = s.querySelector('.bps-answers'); box.classList.add('is-grid', 'is-dense');
      var all = ((P.rules() || {}).currencies || ['USD', 'EUR', 'GBP', 'INR']).slice();
      if (all.indexOf(sug) >= 0) all.splice(all.indexOf(sug), 1);
      all.unshift(sug);
      all.slice(0, 15).forEach(function (code) {
        var sym = currencySymbol(code);
        var b = tile({ value: code, label: code + (sym && sym !== code ? '  ' + sym : ''), sub: currencyName(code), on: code === sug, help: 'profile-setup-currency', cls: 'is-row' });
        b.onclick = function () { pickOne(box, b); pick = code; };
        box.appendChild(b);
      });
      return s;
    }
    if (step === 'makes') {
      var k = kindOf(p.kind);
      var chosen = (p.makes && p.makes.length ? p.makes : (k && k.makes) || ['invoice']).slice();
      s = screenShell({ step: step, eyebrow: eyebrow, title: 'What do you make most?', line: 'Choose any. These come first in the makers and Documents.',
        cont: 'Continue', onNext: function () { P.set({ makes: chosen }); }, onSkip: function () {} });
      box = s.querySelector('.bps-answers'); box.classList.add('is-grid', 'is-multi');
      ((P.rules() || {}).makes || P.MAKES.map(function (m) { return { id: m, label: m }; })).forEach(function (m) {
        var b = tile({ value: m.id, label: m.label, icon: svg(MAKE_IC[m.id] || MAKE_IC.poster, 22), on: chosen.indexOf(m.id) >= 0, help: 'profile-setup-makes' });
        b.onclick = function () {
          var i = chosen.indexOf(m.id);
          if (i >= 0) chosen.splice(i, 1); else if (chosen.length < 8) chosen.push(m.id);
          b.setAttribute('aria-pressed', String(chosen.indexOf(m.id) >= 0));
          ST.makesTouched = true;
        };
        box.appendChild(b);
      });
      return s;
    }
    /* details */
    s = screenShell({ step: step, eyebrow: eyebrow, title: W.setupTitle, line: W.setupLine,
      cont: 'Finish', onNext: function () {}, onSkip: function () {} });
    box = s.querySelector('.bps-answers'); box.classList.add('is-details');
    var id = el('<div class="bps-ident">' +
      '<label class="bps-logo" data-le-help="profile-setup-logo"><span class="bps-logo-av"></span><span class="bps-logo-txt">Add logo</span><input type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" class="bps-file"></label>' +
      '<div class="bps-namebox" data-le-help="profile-setup-name"><label for="bps-name">' + esc(W.nameLabel) + '</label><input id="bps-name" class="bps-input is-name" maxlength="80" autocomplete="organization" placeholder="' + esc(W.namePlaceholder) + '"></div></div>');
    box.appendChild(id);
    var list = el('<div class="bps-group" role="group" aria-label="Contact details"></div>');
    var PHONE = { IN: '+91 98765 43210', GB: '+44 20 7946 0000', US: '+1 555 010 0100', CA: '+1 555 010 0100', AU: '+61 2 5550 1234', AE: '+971 4 555 0100', DE: '+49 30 5550 1234', FR: '+33 1 55 50 12 34', IE: '+353 1 555 0100' };
    [['email', 'Email', 'email', 'email', 'hello@yourbusiness.com', 120], ['phone', 'Phone', 'tel', 'tel', PHONE[p.country] || 'Your phone number', 40], ['website', 'Website', 'url', 'url', 'yourbusiness.com', 160]].forEach(function (f) {
      var row = el('<div class="bps-row" data-le-help="profile-setup-' + f[0] + '"><label for="bps-' + f[0] + '">' + f[1] + '</label><input id="bps-' + f[0] + '" class="bps-input" type="' + f[2] + '" inputmode="' + f[3] + '" maxlength="' + f[5] + '" autocomplete="' + (f[0] === 'website' ? 'url' : f[0]) + '" placeholder="' + esc(f[4]) + '"></div>');
      var inp = row.querySelector('input');
      inp.value = p[f[0]] || '';
      inp.spellcheck = false;
      var t;
      inp.addEventListener('input', function () { clearTimeout(t); t = setTimeout(function () { var o = {}; o[f[0]] = inp.value; P.set(o); }, 200); });
      list.appendChild(row);
    });
    box.appendChild(list);
    var msg = el('<p class="bps-msg" role="status" aria-live="polite"></p>');
    box.appendChild(msg);
    var nameIn = id.querySelector('#bps-name'), av = id.querySelector('.bps-logo-av'), lt = id.querySelector('.bps-logo-txt');
    nameIn.value = p.name || '';
    function drawAv() {
      var cur = P.get();
      av.innerHTML = P.avatarHTML(cur);
      lt.textContent = cur.logo ? 'Change logo' : 'Add logo';
    }
    var nt;
    nameIn.addEventListener('input', function () { clearTimeout(nt); nt = setTimeout(function () { P.set({ name: nameIn.value }); drawAv(); }, 150); });
    id.querySelector('input[type=file]').onchange = function (e) {
      var f = e.target.files && e.target.files[0];
      e.target.value = '';
      if (!f) return;
      msg.textContent = 'Reading the picture…';
      var reader = LE.profileUI && LE.profileUI.toDataUrl;
      if (!reader) { msg.textContent = 'Pictures can be added in the full profile.'; return; }
      reader(f, 720).then(function (url) { P.set({ logo: url }); msg.textContent = 'Logo saved on this device'; drawAv(); }).catch(function (err) { msg.textContent = err.message; });
    };
    drawAv();
    var nx = s.querySelector('.bps-next');
    nx.onclick = function () { clearTimeout(nt); if (nameIn.value !== P.get().name) P.set({ name: nameIn.value }); [].forEach.call(list.querySelectorAll('input'), function (i) { var o = {}; o[i.id.slice(4)] = i.value; if (i.value !== P.get()[i.id.slice(4)]) P.set(o); }); next(); };
    return s;
  }

  /* The last screen: what we learnt, and what their documents will ask for. */
  function finish() {
    var p = P.get(), patch = defaults(p);
    patch.setup = 'done';
    P.set(patch);
    p = P.get();
    var t = P.taxInfo(p.country), k = kindOf(p.kind);
    var reg = p.taxReg === 'yes' ? 'Registered for ' + t.tax : p.taxReg === 'no' ? 'Not registered for ' + t.tax : t.tax.charAt(0).toUpperCase() + t.tax.slice(1) + ': not sure';
    var R = P.rules() || { fields: {} };
    var keys = ['gstin', 'pan', 'vat', 'company', 'abn', 'trn', 'ein', 'bn', 'taxNo', 'siret', 'kvk', 'jpReg', 'cnpj', 'uscc', 'hsn', 'placeOfSupply', 'taxColumn', 'hours', 'rate', 'qty', 'unit', 'dueDate', 'deposit', 'tip', 'table', 'period', 'upi', 'iban'];
    var req = keys.filter(function (x) { return P.needs(x) === 'required'; }).map(function (x) { return (R.fields[x] || {}).label || x; });
    /* What we folded away that this country's documents could have asked for (never other countries' numbers). */
    var local = (t.ids || []).concat(p.country === 'IN' ? ['hsn', 'placeOfSupply'] : []).concat(['taxColumn', 'hours', 'rate', 'qty', 'unit']);
    var hid = local.filter(function (x) { return P.needs(x) === 'hidden'; }).map(function (x) { return (R.fields[x] || {}).label || x; });
    var s = el('<section class="bps-screen is-finish" aria-labelledby="bps-t-done"><div class="bps-scroll">' +
      '<div class="bps-hero">' + P.avatarHTML(p).replace('class="bp-av ', 'class="bp-av bps-hero-av ') + '</div>' +
      '<h2 class="bps-title" id="bps-t-done" tabindex="-1">' + esc(p.name ? 'You’re all set, ' + p.name : 'You’re all set') + '</h2>' +
      '<p class="bps-line">Saved on this device only. Every invoice, receipt and maker now starts from this profile.</p>' +
      '<dl class="bps-sum">' +
      '<div><dt>Business</dt><dd>' + esc(k ? k.label : 'Not chosen') + '</dd></div>' +
      '<div><dt>Country</dt><dd>' + esc(p.country ? countryName(p.country) : 'Not chosen') + '</dd></div>' +
      '<div><dt>Tax</dt><dd>' + esc(reg) + '</dd></div>' +
      '<div><dt>Currency</dt><dd>' + esc(p.currency || 'Not chosen') + '</dd></div></dl>' +
      (req.length ? '<div class="bps-needs" data-le-help="profile-setup-needs"><p class="bps-needs-h">Your invoices will ask for</p><p class="bps-chips">' + req.map(function (x) { return '<span class="bps-chip is-req">' + esc(x) + '</span>'; }).join('') + '</p>' +
        (hid.length ? '<p class="bps-needs-h">Kept out of the way</p><p class="bps-chips">' + hid.map(function (x) { return '<span class="bps-chip">' + esc(x) + '</span>'; }).join('') + '</p>' : '') + '</div>' : '') +
      '</div><div class="bps-foot"><button type="button" class="btn btn-ghost bps-more" data-le-help="profile-setup-more">Add more details</button><button type="button" class="btn btn-gold bps-done" data-le-help="profile-setup-done">Done</button></div></section>');
    s.querySelector('.bps-done').onclick = function () { close(P.get()); };
    s.querySelector('.bps-more').onclick = function () { var where = ST && ST.opts.where; close(P.get()); P.open({ where: where, focus: 'address' }); };
    return s;
  }

  /* opts: { where, id (a profile to set up), fresh (start a new profile when the active one is in use) } */
  function open(opts) {
    opts = opts || {};
    W = P.words ? P.words(opts.segment) : W;
    STEPS = W.segment === 'school' ? ['details'] : ALL_STEPS.slice();
    if (ST) close(null);
    if (opts.id && P.active() !== opts.id) P.use(opts.id);
    else if (opts.fresh) {
      var cur = P.get();
      if (!(P.isEmpty(cur) && !cur.setup)) P.create({});
    }
    return new Promise(function (resolve) {
      var n = el('<div class="bps-sheet" role="dialog" aria-modal="true" aria-label="' + esc(W.aria) + '">' +
        '<div class="bps-card">' +
        '<div class="bps-top"><button type="button" class="bps-iconbtn bps-back" aria-label="Previous question" data-le-help="profile-setup-back">' + BACK + '</button>' +
        '<div class="bps-dots" role="progressbar" aria-valuemin="1" aria-valuemax="' + STEPS.length + '"></div>' +
        '<button type="button" class="bps-skipall" data-le-help="profile-setup-skip">Skip setup</button></div>' +
        '<div class="bps-stage"></div></div></div>');
      ST = { node: n, i: 0, opts: opts, resolve: resolve, prev: document.activeElement, makesTouched: !!(P.get().makes || []).length };
      quiet(n);
      n.querySelector('.bps-back').onclick = back;
      n.querySelector('.bps-skipall').onclick = skipAll;
      document.body.appendChild(n);
      document.addEventListener('keydown', onKey, true);
      var start = Math.max(0, STEPS.indexOf(opts.step || 'kind'));
      go(start, 1);
      requestAnimationFrame(function () { n.classList.add('is-on'); });
    });
  }

  LE.profileSetup = { open: open, close: function () { close(null); }, isOpen: function () { return !!ST; }, STEPS: STEPS.slice(), defaults: defaults };
})();
