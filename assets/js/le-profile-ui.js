/* JustEdit: the Business profile editor (LE.profileUI), opened by LE.profile.open() from the studio's Settings and
   makers gallery, the PDF Studio's Documents and Settings, and the first-run card. Fields in folds, a live preview of the
   logo and colours, format checks for tax numbers (Documents' own validators when they are loaded), autosave on this
   device, export and import as a small .json file. Styles: assets/css/le-profile.css. */
(function () {
  'use strict';
  var LE = window.LE;
  if (!LE || !LE.profile) return;
  var P = LE.profile;

  var COUNTRIES = [['', 'Choose a country'], ['AU', 'Australia'], ['BR', 'Brazil'], ['CA', 'Canada'], ['CN', 'China'], ['FR', 'France'], ['DE', 'Germany'], ['IN', 'India'],
    ['IE', 'Ireland'], ['JP', 'Japan'], ['NL', 'Netherlands'], ['NZ', 'New Zealand'], ['SG', 'Singapore'], ['ZA', 'South Africa'], ['AE', 'United Arab Emirates'],
    ['GB', 'United Kingdom'], ['US', 'United States']];
  var REGION = { IN: 'State', US: 'State', AU: 'State or territory', CA: 'Province', AE: 'Emirate', GB: 'County', IE: 'County', BR: 'State', JP: 'Prefecture', CN: 'Province' };
  var POSTCODE = { IN: 'PIN code', US: 'ZIP code', GB: 'Postcode', CA: 'Postal code', IE: 'Eircode', AU: 'Postcode', JP: 'Postal code', BR: 'CEP' };
  var BANKCODE = { IN: 'IFSC', GB: 'Sort code', US: 'Routing number (ABA)', AU: 'BSB', CA: 'Transit and institution no.', NZ: 'Bank and branch', ZA: 'Branch code', JP: 'Bank and branch code' };
  var SOCIAL_NAMES = { instagram: 'Instagram', facebook: 'Facebook', x: 'X', linkedin: 'LinkedIn', tiktok: 'TikTok', youtube: 'YouTube', whatsapp: 'WhatsApp', pinterest: 'Pinterest' };

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function el(html) { var t = document.createElement('template'); t.innerHTML = String(html).trim(); return t.content.firstChild; }
  function ic(name) {
    var paths = { x: 'M6 6l12 12M18 6L6 18', check: 'M5 12l5 5 9-10', upload: 'M12 16V4M7 9l5-5 5 5M5 20h14', download: 'M12 4v12M7 11l5 5 5-5M5 20h14',
      user: 'M4 7.5A1.5 1.5 0 015.5 6h13A1.5 1.5 0 0120 7.5v10a1.5 1.5 0 01-1.5 1.5h-13A1.5 1.5 0 014 17.5zM9 13.2a2 2 0 100-4 2 2 0 000 4zM5.8 16.5a3.4 3.4 0 016.4 0M14 10.5h3.5M14 13.5h3.5' };
    return '<svg class="bp-ic" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + (paths[name] || paths.check) + '"/></svg>';
  }
  /* Colour maths for the preview (WCAG relative luminance). */
  function rgb(h) { h = String(h || '').replace('#', ''); return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)]; }
  function lum(h) { return rgb(h).map(function (v) { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }).reduce(function (a, v, i) { return a + v * [0.2126, 0.7152, 0.0722][i]; }, 0); }
  function contrast(a, b) { var x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); }
  function onColour(bg) { return contrast('#FFFFFF', bg) >= contrast('#16131C', bg) ? '#FFFFFF' : '#16131C'; }

  var ST = { node: null, timer: 0, off: null };

  /* ---------- Pictures: logo and signature become a small PNG (or JPEG) data URL on this device ---------- */
  function toDataUrl(file, maxEdge) {
    return new Promise(function (res, rej) {
      if (!file || (file.type && !/^image\//.test(file.type))) { rej(new Error('Choose a picture file (PNG, JPEG, WebP or SVG).')); return; }
      if (file.size > 20 * 1024 * 1024) { rej(new Error('That picture is over 20 MB.')); return; }
      var url = URL.createObjectURL(file), im = new Image();
      im.onload = function () {
        URL.revokeObjectURL(url);
        var w = im.naturalWidth || 600, h = im.naturalHeight || 300, out = '';
        [maxEdge, Math.round(maxEdge * 0.8), Math.round(maxEdge * 0.62), Math.round(maxEdge * 0.48)].some(function (edge) {
          var k = Math.min(1, edge / Math.max(w, h)), cv = document.createElement('canvas');
          cv.width = Math.max(1, Math.round(w * k)); cv.height = Math.max(1, Math.round(h * k));
          cv.getContext('2d').drawImage(im, 0, 0, cv.width, cv.height);
          out = cv.toDataURL('image/png');
          if (out.length > 380000) {
            /* Too big as PNG: JPEG on white keeps it small (a logo with a clear background should be a PNG under the cap). */
            var cj = document.createElement('canvas'); cj.width = cv.width; cj.height = cv.height;
            var g = cj.getContext('2d'); g.fillStyle = '#FFFFFF'; g.fillRect(0, 0, cj.width, cj.height); g.drawImage(cv, 0, 0);
            var j = cj.toDataURL('image/jpeg', 0.86);
            if (j.length <= 380000) out = j;
          }
          return out.length <= 380000;
        });
        if (out.length > 380000) rej(new Error('That picture is too detailed to keep. Try a simpler or smaller file.')); else res(out);
      };
      im.onerror = function () { URL.revokeObjectURL(url); rej(new Error('That picture could not be read.')); };
      im.src = url;
    });
  }

  /* ---------- Editor ---------- */
  /* silent: closing only to open again (another profile, an import): no focus return, no onClose. */
  function close(silent) {
    if (!ST.node) return;
    clearTimeout(ST.timer);
    flush();
    var n = ST.node, opts = ST.opts || {};
    ST.node = null;
    if (ST.off) ST.off();
    if (ST.sw) { ST.sw.destroy(); ST.sw = null; }
    if (silent === true) n.remove();
    else { n.classList.remove('is-on'); setTimeout(function () { n.remove(); }, 180); }
    document.removeEventListener('keydown', onKey, true);
    if (silent === true) return;
    if (ST.prev && ST.prev.focus) try { ST.prev.focus({ preventScroll: true }); } catch (e) {}
    if (typeof opts.onClose === 'function') try { opts.onClose(P.get()); } catch (e) {}
  }
  function reopen() { var keep = ST.opts, prev = ST.prev; close(true); open(keep, true); ST.prev = prev; }
  function onKey(e) {
    if (!ST.node) return;
    if (e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); close(); return; }
    if (e.key !== 'Tab') return;
    var f = [].slice.call(ST.node.querySelectorAll('button:not([disabled]),input:not([type="hidden"]):not([disabled]),select,textarea,summary,a[href]')).filter(function (x) { return x.offsetParent !== null; });
    if (!f.length) return;
    if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
    else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
  }
  var pending = null;
  function save(patch) {
    pending = Object.assign(pending || {}, patch);
    ['colors', 'ids', 'social'].forEach(function (k) { if (patch[k]) pending[k] = Object.assign({}, (pending && pending[k]) || {}, patch[k]); });
    clearTimeout(ST.timer);
    ST.timer = setTimeout(flush, 220);
    status('Saving…');
  }
  function flush() {
    if (!pending) return;
    var r = P.set(pending);
    pending = null;
    status(r.ok ? 'Saved on this device' : 'This browser’s storage is full: not saved');
  }
  function status(t) { var s = ST.node && ST.node.querySelector('.bp-status'); if (s) s.textContent = t; }

  function field(o) {
    /* o: { key, label, path ('ids.gstin'), type, value, placeholder, hint, help, max, inputmode, autocomplete, check } */
    var id = 'bp-' + o.path.replace(/\./g, '-');
    var w = el('<div class="bp-field" data-path="' + esc(o.path) + '"' + (o.help ? ' data-le-help="' + esc(o.help) + '"' : '') + (o.need ? ' data-need="' + esc(o.need) + '"' : '') + '><label for="' + id + '">' + esc(o.label) + (o.need === 'required' ? '<span class="bp-req">Needed on your invoices</span>' : '') + '</label></div>');
    var inp = el(o.type === 'select' ? '<select class="bp-input"></select>' : '<input class="bp-input">');
    inp.id = id;
    if (o.type === 'select') (o.options || []).forEach(function (x) { var op = document.createElement('option'); op.value = x[0]; op.textContent = x[1]; inp.appendChild(op); });
    else {
      inp.type = o.type || 'text';
      inp.maxLength = o.max || 120;
      inp.autocomplete = o.autocomplete || 'off';
      if (o.placeholder) inp.placeholder = o.placeholder;
      if (o.inputmode) inp.setAttribute('inputmode', o.inputmode);
      if (o.caps) inp.setAttribute('autocapitalize', 'characters');
      inp.spellcheck = false;
    }
    inp.value = o.value || '';
    w.appendChild(inp);
    if (o.hint) w.appendChild(el('<small class="bp-hint">' + esc(o.hint) + '</small>'));
    var msg = el('<small class="bp-msg" aria-live="polite"></small>');
    w.appendChild(msg);
    function check() {
      if (!o.check) return;
      var r = o.check(inp.value);
      msg.className = 'bp-msg' + (r === false ? ' is-bad' : r === true ? ' is-ok' : '');
      msg.textContent = r === false ? o.bad || 'That does not look right.' : r === true ? (o.good || 'Format looks right') : '';
      if (r === false) inp.setAttribute('aria-invalid', 'true'); else inp.removeAttribute('aria-invalid');
    }
    inp.addEventListener(o.type === 'select' ? 'change' : 'input', function () {
      var parts = o.path.split('.'), patch = {};
      if (parts.length === 2) { patch[parts[0]] = {}; patch[parts[0]][parts[1]] = inp.value; } else patch[o.path] = inp.value;
      save(patch);
      check();
      if (o.onInput) o.onInput(inp.value);
      preview();
    });
    check();
    return w;
  }
  function fold(id, title, open, count) {
    var d = el('<details class="le-fold bp-fold" data-le-fold-keep data-le-fold="profile-' + id + '"><summary><span>' + esc(title) + '</span>' + (count ? '<small class="bp-count">' + esc(count) + '</small>' : '') + '</summary><div class="bp-fold-body"></div></details>');
    if (open) d.open = true;
    return d;
  }
  function picture(key, label, help, maxEdge) {
    var p = P.get();
    var w = el('<div class="bp-field bp-pic" data-path="' + key + '" data-le-help="' + help + '"><span class="bp-label">' + esc(label) + '</span><div class="bp-pic-row"><span class="bp-pic-box' + (key === 'signature' ? ' is-sign' : '') + '"></span><div class="bp-pic-acts"></div></div></div>');
    var box = w.querySelector('.bp-pic-box'), acts = w.querySelector('.bp-pic-acts');
    function draw() {
      var src = P.get()[key];
      box.innerHTML = src ? '<img alt="' + esc(label) + '" src="' + src + '">' : '<span>' + (key === 'logo' ? 'No logo yet' : 'No signature yet') + '</span>';
      acts.innerHTML = '';
      var pick = el('<label class="btn btn-sm bp-file">' + ic('upload') + '<span>' + (src ? 'Replace' : 'Choose a picture') + '</span><input type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" hidden></label>');
      pick.querySelector('input').onchange = function (e) {
        var f = e.target.files && e.target.files[0];
        e.target.value = '';
        if (!f) return;
        status('Reading the picture…');
        toDataUrl(f, maxEdge).then(function (url) { var o = {}; o[key] = url; flush(); P.set(o); status('Saved on this device'); draw(); preview(); }).catch(function (err) { status(err.message); });
      };
      acts.appendChild(pick);
      if (src) {
        var rm = el('<button type="button" class="btn btn-sm btn-ghost">Remove</button>');
        rm.onclick = function () { var o = {}; o[key] = ''; flush(); P.set(o); draw(); preview(); status('Removed'); };
        acts.appendChild(rm);
      }
      acts.appendChild(el('<small class="bp-hint">' + (key === 'logo' ? 'PNG with a clear background works best. Kept small, on this device.' : 'Your own signature or company stamp on white or clear.') + '</small>'));
    }
    draw();
    return w;
  }
  function colours() {
    var p = P.get();
    var w = el('<div class="bp-field bp-colours" data-path="colors" data-le-help="profile-colors"><span class="bp-label">Brand colours</span><div class="bp-swatches"></div><div class="bp-kit" hidden></div></div>');
    var row = w.querySelector('.bp-swatches');
    [['primary', 'Main colour'], ['accent', 'Accent']].forEach(function (c) {
      var v = p.colors[c[0]];
      var s = el('<label class="bp-swatch"><input type="color"><span class="bp-swatch-txt"><b>' + c[1] + '</b><small></small></span><button type="button" class="bp-swatch-x" aria-label="Clear ' + c[1].toLowerCase() + '">' + ic('x') + '</button></label>');
      var inp = s.querySelector('input'), sm = s.querySelector('small'), x = s.querySelector('button');
      inp.setAttribute('aria-label', c[1]);
      function show(val) { sm.textContent = val || 'Not set'; x.hidden = !val; s.classList.toggle('is-empty', !val); }
      inp.value = v || (c[0] === 'primary' ? '#1F3A5F' : '#C9A55B');
      show(v);
      inp.addEventListener('input', function () { var o = { colors: {} }; o.colors[c[0]] = inp.value.toUpperCase(); save(o); show(inp.value.toUpperCase()); preview(); });
      x.onclick = function (e) { e.preventDefault(); var o = { colors: {} }; o.colors[c[0]] = ''; save(o); show(''); preview(); };
      row.appendChild(s);
    });
    /* The studio's Brand kit, when there is one: use its colours here, or open it. */
    var kitBox = w.querySelector('.bp-kit');
    if (LE.project && LE.project.brandKit) LE.project.brandKit().then(function (k) {
      var cols = (k && k.colors) || [];
      kitBox.hidden = false;
      if (!cols.length) {
        kitBox.innerHTML = '<small class="bp-hint">Makers can also use your studio <b>Brand kit</b> (colours and fonts) as a style.</small>';
      } else {
        kitBox.innerHTML = '<span class="bp-kit-sw" aria-hidden="true">' + cols.slice(0, 6).map(function (c) { return '<i style="background:' + esc(c) + '"></i>'; }).join('') + '</span><small class="bp-hint">Your Brand kit</small>';
        var use = el('<button type="button" class="btn btn-sm btn-ghost" data-le-help="profile-use-kit">Use these colours</button>');
        use.onclick = function () {
          var chroma = cols.filter(function (c) { var r = rgb(c); return Math.max.apply(null, r) - Math.min.apply(null, r) > 24; });
          var pr = chroma[0] || cols[0], ac = chroma[1] || chroma[0] || cols[1] || cols[0];
          flush(); P.set({ colors: { primary: pr.toUpperCase(), accent: ac.toUpperCase() } });
          var fresh = colours(); w.replaceWith(fresh); preview(); status('Saved on this device');
        };
        kitBox.appendChild(use);
      }
      var c = window.LEStudio;
      if (c && c.openPanel) {
        var go = el('<button type="button" class="btn btn-sm btn-ghost" data-le-help="profile-open-kit">Open Brand kit</button>');
        go.onclick = function () { close(); c.openPanel('brand'); };
        kitBox.appendChild(go);
      }
    }).catch(function () {});
    return w;
  }

  function preview() {
    var host = ST.node && ST.node.querySelector('.bp-preview');
    if (!host) return;
    var p = P.get();
    var pr = p.colors.primary || '#1F3A5F', ac = p.colors.accent || pr;
    var on = onColour(pr), cr = contrast(on, pr), accOnWhite = contrast(ac, '#FFFFFF');
    var name = p.name || 'Your business', tag = p.tagline || 'Your tagline', line = [p.phone, P.siteText(p) || p.email].filter(Boolean).join(' · ') || 'Phone · website';
    var logo = p.logo ? '<img class="bp-pv-logo" alt="" src="' + p.logo + '">' : '<span class="bp-pv-mono" style="background:' + esc(pr) + ';color:' + on + '">' + esc((name.match(/\b\w/g) || ['B']).slice(0, 2).join('').toUpperCase()) + '</span>';
    host.innerHTML =
      '<div class="bp-pv-card is-light">' + logo + '<b class="bp-pv-name" style="color:' + esc(contrast(pr, '#FFFFFF') >= 4.5 ? pr : '#16131C') + '">' + esc(name) + '</b><span class="bp-pv-tag">' + esc(tag) + '</span><i class="bp-pv-rule" style="background:' + esc(ac) + '"></i><span class="bp-pv-line">' + esc(line) + '</span></div>' +
      '<div class="bp-pv-card is-brand" style="background:' + esc(pr) + ';color:' + on + '">' + (p.logo ? '<span class="bp-pv-plate"><img class="bp-pv-logo" alt="" src="' + p.logo + '"></span>' : '') + '<b class="bp-pv-name">' + esc(name) + '</b><span class="bp-pv-tag" style="color:' + on + '">' + esc(tag) + '</span></div>' +
      '<p class="bp-pv-note"><span class="bp-dot ' + (cr >= 4.5 ? 'is-ok' : 'is-bad') + '"></span>Text on your main colour: ' + cr.toFixed(1) + ':1 ' + (cr >= 4.5 ? '(passes AA)' : '(below AA: makers will use a deeper shade for text)') + '</p>' +
      (p.colors.accent ? '<p class="bp-pv-note"><span class="bp-dot ' + (accOnWhite >= 3 ? 'is-ok' : 'is-warn') + '"></span>Accent on white: ' + accOnWhite.toFixed(1) + ':1 ' + (accOnWhite >= 3 ? '(fine for rules and large text)' : '(light: used for marks, not text)') + '</p>' : '');
    var count = ST.node.querySelector('.bp-filled');
    if (count) { var n = P.filled(p); count.textContent = n ? n + ' detail' + (n === 1 ? '' : 's') + ' saved' : 'Nothing saved yet'; }
  }

  /* How much a field matters for this business (LE.profile.needs); a field that holds a value always shows. */
  function rel(key, value) {
    if (value) return 'suggested';
    return P.needs ? P.needs(key) : 'suggested';
  }
  /* A "More fields" fold at the end of a group for the ones this business rarely needs. */
  function moreBox(body, label, n) {
    var d = el('<details class="bp-more-fields" data-le-help="profile-more-fields"><summary>' + esc(label) + ' (' + n + ')</summary></details>');
    body.appendChild(d);
    return d;
  }
  function taxFields(body) {
    var p = P.get();
    body.innerHTML = '';
    var base = (P.COUNTRY_IDS[p.country] || ['vat', 'ein', 'gstin', 'abn', 'trn']).slice();
    /* Numbers already filled for another country stay visible, so nothing is hidden that would still be printed. */
    P.IDS.forEach(function (k) { if (p.ids[k] && base.indexOf(k) < 0) base.push(k); });
    var rank = { required: 0, suggested: 1, hidden: 2 };
    var list = base.filter(function (k) { return rel(k, p.ids[k]) !== 'hidden'; });
    list.sort(function (a, b) { return rank[rel(a, p.ids[a])] - rank[rel(b, p.ids[b])]; });
    if (p.taxReg === 'no' && !list.length) {
      body.appendChild(el('<p class="bp-hint">You said you are not registered for ' + esc(P.taxInfo ? P.taxInfo(p.country).tax : 'tax') + ', so no tax numbers are needed on your documents. Add one below if you have it.</p>'));
    }
    list.forEach(function (k) {
      body.appendChild(field({ path: 'ids.' + k, label: P.ID_LABELS[k], value: p.ids[k], max: 40, caps: true, help: 'profile-id-' + k, need: rel(k, p.ids[k]),
        hint: P.idHint(k), check: function (v) { return P.checkId(k, v, P.get().country); }, bad: 'Check this number: ' + (P.idHint(k) || 'the format looks wrong') + '.' }));
    });
    var more = P.IDS.filter(function (k) { return list.indexOf(k) < 0; });
    if (more.length) {
      var sel = el('<div class="bp-field" data-le-help="profile-id-more"><label for="bp-id-add">Add another number</label><select id="bp-id-add" class="bp-input"><option value="">Choose…</option></select></div>');
      var s = sel.querySelector('select');
      more.forEach(function (k) { var o = document.createElement('option'); o.value = k; o.textContent = P.ID_LABELS[k]; s.appendChild(o); });
      s.onchange = function () {
        var k = s.value;
        if (!k) return;
        var f = field({ path: 'ids.' + k, label: P.ID_LABELS[k], value: '', max: 40, caps: true, help: 'profile-id-' + k, hint: P.idHint(k), check: function (v) { return P.checkId(k, v, P.get().country); } });
        body.insertBefore(f, sel);
        s.querySelector('option[value="' + k + '"]').remove();
        s.value = '';
        f.querySelector('input').focus();
      };
      body.appendChild(sel);
    }
    body.appendChild(el('<p class="bp-hint">Format checks only: a number that passes is well formed, not necessarily registered.</p>'));
  }

  function open(opts, instant) {
    opts = opts || {};
    if (ST.node) close(true);
    ST.opts = opts;
    var W = P.words ? P.words(opts.segment) : { segment: 'business', title: 'Business profile', nameLabel: 'Business name', namePlaceholder: 'Harbour Bakery', person: 'Your name', signature: 'Signature', signatureLabel: 'Signature or stamp', tax: true };
    var school = W.segment === 'school';
    ST.prev = document.activeElement;
    /* Documents' validators (GSTIN and ABN check digits) when they are on this page; plain format rules otherwise. */
    if (!LE.docs && LE.lazy) {
      var r = document.documentElement.getAttribute('data-root') || '../';
      if (r.charAt(r.length - 1) !== '/') r += '/';
      Promise.resolve(LE.lazy(r + 'assets/js/le-docs-core.js')).then(function () { if (ST.node) ST.node.querySelectorAll('.bp-field[data-path^="ids."] input').forEach(function (i) { i.dispatchEvent(new Event('input')); }); }).catch(function () {});
    }
    var p = P.get();
    var n = ST.node = el('<div class="bp-sheet" role="dialog" aria-modal="true" aria-labelledby="bp-title">' +
      '<div class="bp-card">' +
      '<div class="bp-head"><div><span class="bp-eyebrow">' + ic('user') + 'Kept on this device only</span><h2 id="bp-title">' + esc(W.title) + '</h2></div>' +
      '<button type="button" class="bp-iconbtn bp-x" aria-label="Close">' + ic('x') + '</button></div>' +
      '<div class="bp-body"><aside class="bp-side"><div class="bp-preview" aria-label="Preview of your logo and colours"></div><p class="bp-lede">Fill this in once. Business cards, letterheads, vouchers, loyalty cards, payment displays, certificates and your invoices and quotes fill themselves from it. Nothing leaves this device.</p></aside>' +
      '<form class="bp-form" novalidate></form></div>' +
      '<div class="bp-foot"><span class="bp-status" role="status">Saved on this device</span><span class="bp-filled"></span><button type="button" class="btn btn-gold bp-done" data-le-help="profile-done">Done</button></div>' +
      '</div></div>');
    var form = n.querySelector('.bp-form');
    form.onsubmit = function (e) { e.preventDefault(); };

    /* 0. Which profile, and what kind of business it is */
    var strip = el('<div class="bp-profiles" data-le-help="profile-profiles"><div class="bp-profiles-row"></div><div class="bp-kindline"></div></div>');
    var srow = strip.querySelector('.bp-profiles-row');
    if (P.mountSwitcher) ST.sw = P.mountSwitcher(srow, { where: opts.where, noEdit: true, before: flush, label: 'Editing' });
    if (P.duplicate) {
      var dup = el('<button type="button" class="btn btn-sm btn-ghost" data-le-help="profile-duplicate">Duplicate</button>');
      dup.onclick = function () { flush(); var id = P.duplicate(P.active()); if (id) { P.use(id); status('Made a copy: now editing it'); } else status('This device already holds the most profiles allowed.'); };
      srow.appendChild(dup);
    }
    function kindLine() {
      var q = P.get(), box = strip.querySelector('.bp-kindline'), t = P.taxInfo ? P.taxInfo(q.country) : { tax: 'tax' };
      var bits = [];
      if (q.kind && P.kindLabel) bits.push(P.kindLabel(q.kind));
      if (q.country) bits.push((COUNTRIES.filter(function (c) { return c[0] === q.country; })[0] || ['', q.country])[1]);
      if (q.taxReg && W.tax) bits.push((q.taxReg === 'yes' ? 'Registered for ' : 'Not registered for ') + t.tax);
      if (q.currency) bits.push(q.currency);
      box.innerHTML = bits.map(function (b) { return '<span class="bp-tagchip">' + esc(b) + '</span>'; }).join('');
      if (P.setup) {
        var go = el('<button type="button" class="bp-linkbtn" data-le-help="profile-setup">' + (q.setup === 'done' ? 'Change answers' : 'Answer 6 quick questions') + '</button>');
        go.onclick = function () { flush(); var keep = ST.opts; close(); P.setup({ where: keep.where, id: P.active() }).then(function () { open(keep); }).catch(function () {}); };
        box.appendChild(go);
      }
    }
    kindLine();
    form.appendChild(strip);

    /* 1. Business */
    var f1 = fold('business', 'Business', true);
    var b1 = f1.querySelector('.bp-fold-body');
    b1.appendChild(field({ path: 'name', label: W.nameLabel, value: p.name, max: 80, placeholder: W.namePlaceholder, help: 'profile-name', autocomplete: 'organization' }));
    var more1 = [];
    more1.push(field({ path: 'legal', label: 'Legal name (if different)', value: p.legal, max: 120, placeholder: 'Harbour Bakery Pvt Ltd', help: 'profile-legal' }));
    var tagF = field({ path: 'tagline', label: 'Tagline', value: p.tagline, max: 120, placeholder: 'Fresh bread since 1998', help: 'profile-tagline' });
    if (rel('tagline', p.tagline) === 'hidden') more1.push(tagF); else b1.appendChild(tagF);
    b1.appendChild(picture('logo', 'Logo', 'profile-logo', 720));
    b1.appendChild(colours());
    /* The business itself: these decide which fields the editors show (assets/data/profile-rules.json). */
    if (P.kinds) {
      var g1 = el('<div class="bp-grid2"></div>');
      var tax = P.taxInfo(p.country);
      g1.appendChild(field({ path: 'kind', label: 'Type of business', type: 'select', value: p.kind, help: 'profile-kind',
        options: [['', 'Choose…']].concat(P.kinds().map(function (k) { return [k.id, k.label]; })), onInput: function () { flush(); refresh(); } }));
      var regF = field({ path: 'taxReg', label: 'Registered for ' + tax.tax, type: 'select', value: p.taxReg, help: 'profile-taxreg',
        options: [['', 'Not sure'], ['yes', 'Yes, registered'], ['no', 'Not registered']], onInput: function () { flush(); refresh(); } });
      g1.appendChild(regF);
      var curs = ((P.rules && P.rules()) || {}).currencies || ['USD', 'EUR', 'GBP', 'INR'];
      if (p.currency && curs.indexOf(p.currency) < 0) curs = [p.currency].concat(curs);
      g1.appendChild(field({ path: 'currency', label: 'Currency', type: 'select', value: p.currency, help: 'profile-currency', options: [['', 'Choose…']].concat(curs.map(function (c) { return [c, c]; })) }));
      b1.appendChild(g1);
      ST.regLabel = function () { var t2 = P.taxInfo(P.get().country); regF.querySelector('label').textContent = 'Registered for ' + t2.tax; };
    }
    if (more1.length) { var m1 = moreBox(b1, 'More business details', more1.length); more1.forEach(function (x) { m1.appendChild(x); }); }
    form.appendChild(f1);

    /* 2. Contact */
    var f2 = fold('contact', 'Contact', true);
    var b2 = f2.querySelector('.bp-fold-body');
    var more2 = [];
    var personF = field({ path: 'person', label: W.person, value: p.person, max: 80, placeholder: school ? 'Shown on certificates and notes' : 'For business cards', help: 'profile-person', autocomplete: 'name' });
    var roleF = field({ path: 'role', label: 'Your role', value: p.role, max: 80, placeholder: 'Owner', help: 'profile-role', autocomplete: 'organization-title' });
    if (!school && rel('person', p.person) === 'hidden') more2.push(personF); else b2.appendChild(personF);
    if (rel('role', p.role) === 'hidden') more2.push(roleF); else b2.appendChild(roleF);
    b2.appendChild(field({ path: 'email', label: 'Email', type: 'email', value: p.email, max: 120, help: 'profile-email', autocomplete: 'email', inputmode: 'email', check: P.emailOk, bad: 'That email address looks incomplete.', good: ' ' }));
    b2.appendChild(field({ path: 'phone', label: 'Phone', type: 'tel', value: p.phone, max: 40, help: 'profile-phone', autocomplete: 'tel', inputmode: 'tel' }));
    b2.appendChild(field({ path: 'website', label: 'Website', type: 'url', value: p.website, max: 160, placeholder: 'harbourbakery.com', help: 'profile-website', autocomplete: 'url', inputmode: 'url' }));
    if (more2.length) { var m2 = moreBox(b2, 'More contact details', more2.length); more2.forEach(function (x) { m2.appendChild(x); }); }
    form.appendChild(f2);

    /* 3. Address */
    var f3 = fold('address', 'Address', !!(p.address1 || p.city));
    var b3 = f3.querySelector('.bp-fold-body');
    b3.appendChild(field({ path: 'address1', label: 'Address line 1', value: p.address1, max: 120, help: 'profile-address', autocomplete: 'address-line1' }));
    b3.appendChild(field({ path: 'address2', label: 'Address line 2', value: p.address2, max: 120, help: 'profile-address', autocomplete: 'address-line2' }));
    var grid = el('<div class="bp-grid2"></div>');
    grid.appendChild(field({ path: 'city', label: 'City', value: p.city, max: 60, help: 'profile-address', autocomplete: 'address-level2' }));
    var regF = field({ path: 'region', label: REGION[p.country] || 'Region or state', value: p.region, max: 60, help: 'profile-address', autocomplete: 'address-level1' });
    var pcF = field({ path: 'postcode', label: POSTCODE[p.country] || 'Postcode', value: p.postcode, max: 20, help: 'profile-address', autocomplete: 'postal-code' });
    grid.appendChild(regF); grid.appendChild(pcF);
    b3.appendChild(grid);
    var bankF;
    b3.appendChild(field({ path: 'country', label: 'Country', type: 'select', options: COUNTRIES, value: p.country, help: 'profile-country', onInput: function (v) {
      regF.querySelector('label').textContent = REGION[v] || 'Region or state';
      pcF.querySelector('label').textContent = POSTCODE[v] || 'Postcode';
      flush();
      refresh();
    } }));
    form.appendChild(f3);

    /* 4. Tax and registration: the numbers this country and business need first, the rest under "Add another number" */
    function taxCount() {
      var q = P.get(), name = q.country ? (COUNTRIES.filter(function (c) { return c[0] === q.country; })[0] || ['', ''])[1] : '';
      var t = P.taxInfo ? P.taxInfo(q.country).tax : '';
      return [name, q.taxReg === 'yes' ? t + ' registered' : q.taxReg === 'no' ? 'not registered' : ''].filter(Boolean).join(' · ') || ' ';
    }
    var needTax = P.IDS.some(function (k) { return !p.ids[k] && rel(k, '') === 'required'; });
    var f4 = fold('tax', 'Tax and registration', opts.focus === 'tax' || !!P.taxLine(p) || needTax, taxCount());
    var b4 = f4.querySelector('.bp-fold-body');
    taxFields(b4);
    if (W.tax) form.appendChild(f4);

    /* 5. Payments: UPI in India, IBAN in Europe, bank code elsewhere; the others under "More ways to get paid" */
    var f5 = fold('payments', 'Getting paid', opts.focus === 'payments' || !!(p.upi || p.iban || p.accountNo));
    var b5 = f5.querySelector('.bp-fold-body');
    function payFields() {
      var q = P.get();
      b5.innerHTML = '';
      var more = [];
      function put(key, f) { if (rel(key, q[key]) === 'hidden') more.push(f); else b5.appendChild(f); }
      put('upi', field({ path: 'upi', label: 'UPI ID', value: q.upi, max: 80, placeholder: 'shopname@okbank', help: 'profile-upi', check: P.upiOk, bad: 'A UPI ID looks like name@bank.', inputmode: 'email' }));
      put('iban', field({ path: 'iban', label: 'IBAN', value: q.iban, max: 42, caps: true, help: 'profile-iban', check: P.ibanOk, bad: 'The IBAN check digits do not add up. Check each character.', good: 'Check digits add up' }));
      put('bic', field({ path: 'bic', label: 'BIC / SWIFT', value: q.bic, max: 11, caps: true, help: 'profile-bic', check: P.bicOk, bad: 'A BIC is 8 or 11 letters and digits.' }));
      var g5 = el('<div class="bp-grid2"></div>');
      g5.appendChild(field({ path: 'bankName', label: 'Bank', value: q.bankName, max: 80, help: 'profile-bank' }));
      g5.appendChild(field({ path: 'accountName', label: 'Account name', value: q.accountName, max: 80, help: 'profile-bank' }));
      g5.appendChild(field({ path: 'accountNo', label: 'Account number', value: q.accountNo, max: 34, help: 'profile-bank', inputmode: 'numeric' }));
      bankF = field({ path: 'bankCode', label: BANKCODE[q.country] || 'Bank or branch code', value: q.bankCode, max: 20, caps: true, help: 'profile-bank' });
      if (rel('bankCode', q.bankCode) === 'hidden') more.push(bankF); else g5.appendChild(bankF);
      b5.appendChild(g5);
      if (more.length) { var m = moreBox(b5, 'More ways to get paid', more.length); more.forEach(function (x) { m.appendChild(x); }); }
    }
    payFields();
    form.appendChild(f5);
    /* Country, type or registration changed: show the fields that now matter. */
    function refresh() {
      taxFields(b4);
      payFields();
      kindLine();
      if (ST.regLabel) ST.regLabel();
      f4.querySelector('.bp-count').textContent = taxCount();
    }

    /* 6. Social */
    var f6 = fold('social', 'Social', false);
    var b6 = f6.querySelector('.bp-fold-body'), g6 = el('<div class="bp-grid2"></div>');
    P.SOCIAL.forEach(function (k) { g6.appendChild(field({ path: 'social.' + k, label: SOCIAL_NAMES[k], value: p.social[k], max: 120, placeholder: k === 'whatsapp' ? '+91 98…' : '@handle', help: 'profile-social' })); });
    b6.appendChild(g6);
    form.appendChild(f6);

    /* 7. Signature */
    var f7 = fold('signature', W.signature, !!p.signature);
    f7.querySelector('.bp-fold-body').appendChild(picture('signature', W.signatureLabel, 'profile-signature', 900));
    form.appendChild(f7);

    /* 8. Backup */
    var f8 = fold('backup', 'Backup and other devices', false);
    var b8 = f8.querySelector('.bp-fold-body');
    var acts = el('<div class="bp-acts"></div>');
    var many = P.list ? P.list().length : 1;
    var ex = el('<button type="button" class="btn btn-sm" data-le-help="profile-export">' + ic('download') + '<span>' + (many > 1 ? 'Export this profile' : 'Export .json') + '</span></button>');
    ex.onclick = function () { flush(); P.download(); status('Exported your profile file'); };
    acts.appendChild(ex);
    if (many > 1 && P.downloadAll) {
      var exAll = el('<button type="button" class="btn btn-sm" data-le-help="profile-export-all">' + ic('download') + '<span>Export all ' + many + '</span></button>');
      exAll.onclick = function () { flush(); P.downloadAll(); status('Exported all your profiles in one file'); };
      acts.appendChild(exAll);
    }
    var im = el('<label class="btn btn-sm" data-le-help="profile-import">' + ic('upload') + '<span>Import .json</span><input type="file" accept="' + LE.files.accept('profile') + '" hidden></label>');
    im.querySelector('input').onchange = function (e) {
      var f = e.target.files && e.target.files[0];
      e.target.value = '';
      if (!f) return;
      if (f.size > 2000000) { status('That file is too large to be a profile.'); return; }
      f.text().then(function (t) {
        flush();
        /* Into an empty profile it fills this one; otherwise it arrives as a new profile beside this one. */
        var r = P.importJSON(t, { add: !P.isEmpty() });
        if (!r.ok) { status(r.errors[0]); return; }
        reopen(); status(r.count > 1 ? 'Imported ' + r.count + ' profiles' : 'Imported');
      });
    };
    acts.appendChild(im);
    var docsP = P.fromDocuments();
    if (docsP) {
      var fromDocs = el('<button type="button" class="btn btn-sm btn-ghost" data-le-help="profile-from-docs">Bring in from Documents</button>');
      fromDocs.onclick = function () {
        flush();
        var cur = P.get(), patch = {};
        /* Only fills what is empty here: nothing typed in the profile is replaced. */
        P.FIELDS.forEach(function (k) { if (!cur[k] && docsP[k]) patch[k] = docsP[k]; });
        ['logo', 'signature'].forEach(function (k) { if (!cur[k] && docsP[k]) patch[k] = docsP[k]; });
        patch.ids = {}; P.IDS.forEach(function (k) { if (!cur.ids[k] && docsP.ids[k]) patch.ids[k] = docsP.ids[k]; });
        P.set(patch);
        reopen(); status('Filled the empty fields from Documents');
      };
      acts.appendChild(fromDocs);
    }
    var del = many > 1 && P.remove;
    var clrLabel = del ? 'Delete this profile' : 'Clear profile';
    var clr = el('<button type="button" class="btn btn-sm btn-ghost bp-danger" data-le-help="' + (del ? 'profile-remove' : 'profile-clear') + '">' + clrLabel + '</button>');
    clr.onclick = function () {
      if (clr.getAttribute('data-sure') !== '1') { clr.setAttribute('data-sure', '1'); clr.textContent = del ? 'Tap again to delete it' : 'Tap again to clear everything'; setTimeout(function () { clr.removeAttribute('data-sure'); clr.textContent = clrLabel; }, 4000); return; }
      pending = null;
      if (del) P.remove(P.active()); else P.clear();
      reopen(); status(del ? 'Profile deleted' : 'Profile cleared');
    };
    acts.appendChild(clr);
    b8.appendChild(acts);
    b8.appendChild(el('<p class="bp-hint">This file holds your bank details and signature. Send it only to people you trust.</p>'));
    b8.appendChild(el('<p class="bp-hint">The file holds only these details (and the logo). Import it on another device or browser to carry your profile over.</p>'));
    form.appendChild(f8);

    document.body.appendChild(n);
    n.querySelector('.bp-x').onclick = close;
    n.querySelector('.bp-done').onclick = close;
    n.addEventListener('click', function (e) { if (e.target === n) close(); });
    document.addEventListener('keydown', onKey, true);
    ST.off = P.onChange(function (q, info) {
      var why = info && info.reason;
      /* Another profile is now active (the switcher, Duplicate, another tab): show that one. */
      if (why === 'use' || why === 'create' || why === 'remove' || why === 'storage') { pending = null; setTimeout(function () { if (ST.node) reopen(); }, 0); return; }
      if (!pending) preview();
    });
    preview();
    if (instant) { n.classList.add('is-on'); var chip = n.querySelector('.bp-chip'); if (chip) chip.focus({ preventScroll: true }); return n; }
    requestAnimationFrame(function () {
      n.classList.add('is-on');
      var target = opts.focus && n.querySelector('[data-le-fold="profile-' + opts.focus + '"]');
      if (target) { target.open = true; target.scrollIntoView({ block: 'start' }); var fi = target.querySelector('input,select'); if (fi) fi.focus({ preventScroll: true }); }
      else { var first = n.querySelector('#bp-name'); if (first) first.focus({ preventScroll: true }); }
    });
    return n;
  }

  /* ---------- First-run card ---------- */
  function prompt(opts) {
    opts = opts || {};
    return new Promise(function (resolve) {
      var old = document.querySelector('.bp-prompt');
      if (old) old.remove();
      var card = el('<div class="bp-prompt" role="dialog" aria-labelledby="bp-prompt-t" data-le-help="profile-first-run">' +
        '<div class="bp-prompt-art" aria-hidden="true">' + ic('user') + '</div>' +
        '<div class="bp-prompt-txt"><b id="bp-prompt-t">' + esc(opts.title || 'Save your business details once') + '</b><span>' + esc(opts.text || 'Your name, logo, colours, address and tax numbers fill in every business maker and document from now on. Kept on this device only.') + '</span></div>' +
        '<div class="bp-prompt-acts"><button type="button" class="btn btn-sm btn-ghost bp-later">Not now</button><button type="button" class="btn btn-sm btn-gold bp-go">Set up profile</button></div></div>');
      function done(v) { P.markAsked(opts.where || 'any'); card.classList.remove('is-on'); setTimeout(function () { card.remove(); }, 180); resolve(v); }
      card.querySelector('.bp-later').onclick = function () { done(false); };
      card.querySelector('.bp-go').onclick = function () {
        done(true);
        /* The friendly questions first (le-profile-setup.js); the full editor when they are not available. */
        if (P.setup) P.setup({ where: opts.where }).then(function (p) { if (typeof opts.onClose === 'function') try { opts.onClose(p || P.get()); } catch (e) {} })
          .catch(function () { open({ where: opts.where, onClose: opts.onClose }); });
        else open({ where: opts.where, onClose: opts.onClose });
      };
      if (opts.before && opts.before.parentNode) { card.classList.add('is-inline'); opts.before.parentNode.insertBefore(card, opts.before); }
      else if (opts.host) { card.classList.add('is-inline'); opts.host.insertBefore(card, opts.host.firstChild); }
      else document.body.appendChild(card);
      requestAnimationFrame(function () { card.classList.add('is-on'); });
    });
  }

  LE.profileUI = { open: open, close: close, prompt: prompt, isOpen: function () { return !!ST.node; }, toDataUrl: toDataUrl };
})();
