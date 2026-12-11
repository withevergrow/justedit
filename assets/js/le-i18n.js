/* JustEdit language support (docs/I18N.md). A tiny runtime: no build step, no network beyond one small JSON file per language.

   LE.i18n.t(key, vars)     → the string for a stable id ("btn.download"), with {name} placeholders filled from vars.
                              Falls back to the English string built into this file, then to the key itself.
   LE.i18n.lang()           → the active code ("en" by default)
   LE.i18n.set(code)        → Promise; loads assets/i18n/<code>.json, sets <html lang> and dir (rtl for ar and ur),
                              remembers the choice (localStorage "le-lang"), re-applies the page, fires "le-i18n" on document
   LE.i18n.apply(root)      → translate every [data-i18n] and [data-i18n-attr] under root (default: the whole document).
                              Call it after you render new markup. There is no MutationObserver on purpose.
   LE.i18n.picker(opts)     → a labelled <select> of native language names; LE.i18n.mountPicker(container) appends one
   LE.i18n.suggest()        → the one-time "Use JustEdit in <language>?" banner (runs by itself at page load when the
                              browser language is a supported one and nobody has chosen yet; the page is never switched on its own)
   LE.i18n.langs / info(code) / dir(code) / supported(code) / has(key) / load(code)

   Markup:  <span data-i18n="drawer.home">Home</span>
            <input data-i18n-attr="placeholder:search.placeholder;aria-label:header.search" placeholder="Search tools">
            data-i18n-vars='{"name":"x"}' fills {name} in the string. The element's own text is replaced, so put data-i18n on
            the text span, not on a button that also holds an icon.
   The English text stays in the HTML as the no-script and first-paint text; the key list lives in the EN block below
   (assets/i18n/en.json is the same list and is what translators copy). */
(function (global) {
  'use strict';
  var LE = global.LE = global.LE || {};
  if (LE.i18n && LE.i18n.version) return;
  var d = global.document, root = d.documentElement;
  var KEY = 'le-lang';
  var SCRIPT = (d.currentScript && d.currentScript.src) || '';

  /* code, name in its own language, writing direction */
  var LANGS = [
    ['en', 'English', 'ltr'], ['es', 'Español', 'ltr'], ['fr', 'Français', 'ltr'], ['de', 'Deutsch', 'ltr'],
    ['pt', 'Português (Brasil)', 'ltr'], ['it', 'Italiano', 'ltr'], ['nl', 'Nederlands', 'ltr'],
    ['hi', 'हिन्दी', 'ltr'], ['bn', 'বাংলা', 'ltr'], ['ta', 'தமிழ்', 'ltr'], ['te', 'తెలుగు', 'ltr'], ['mr', 'मराठी', 'ltr'],
    ['ar', 'العربية', 'rtl'], ['ur', 'اردو', 'rtl'],
    ['id', 'Bahasa Indonesia', 'ltr'], ['tr', 'Türkçe', 'ltr'], ['ru', 'Русский', 'ltr'], ['pl', 'Polski', 'ltr'],
    ['ja', '日本語', 'ltr'], ['ko', '한국어', 'ltr'], ['zh', '简体中文', 'ltr'], ['vi', 'Tiếng Việt', 'ltr'], ['th', 'ไทย', 'ltr'], ['sw', 'Kiswahili', 'ltr']
  ];
  /* The BCP 47 tag each code is announced as (pt is Brazilian, zh is Simplified). */
  var TAG = { pt: 'pt-BR', zh: 'zh-Hans' };
  var ATTRS = { 'placeholder': 1, 'aria-label': 1, 'title': 1, 'alt': 1 };

  /*EN:BEGIN*/
  var EN = {
    "brand.home": "JustEdit home",
    "nav.photo": "Design",
    "nav.pdf": "PDF",
    "nav.convert": "Convert",
    "nav.tools": "Tools",
    "nav.recipes": "Photo looks",
    "nav.sections": "Sections",
    "nav.openMenu": "Open menu",
    "nav.closeMenu": "Close menu",
    "header.search": "Search tools",
    "header.searchShort": "Search",
    "header.appearance": "Appearance",
    "cta.photoStudio": "Start designing",
    "cta.pdfStudio": "Open PDF Studio",
    "cta.recipeStudio": "Open recipe studio",
    "drawer.studios": "Studios",
    "drawer.home": "Home",
    "drawer.photoStudio": "Design Studio",
    "drawer.pdfStudio": "PDF Studio",
    "drawer.convertToPdf": "Convert to PDF",
    "drawer.convertPdf": "Convert PDF to anything",
    "drawer.recipes": "Photo looks",
    "drawer.apps": "Apps",
    "drawer.findAppPh": "Find an app: “shrink pdf”, “cut out”",
    "drawer.findApp": "Find an app",
    "drawer.loading": "Loading apps…",
    "drawer.browse": "Browse by need",
    "drawer.promiseTitle": "Nothing is uploaded",
    "drawer.promiseBody": "Your photos and PDFs are edited by this browser and stay on this device.",
    "drawer.install": "Install app",
    "drawer.worksOffline": "Works offline",
    "drawer.storage": "Storage on this device",
    "drawer.help": "Help and guides",
    "drawer.helpSub": "Step by step",
    "drawer.about": "Privacy and about",
    "drawer.label": "All sections",
    "footer.privacy": "Works offline. Your bills, IDs, and photos never leave your device.",
    "footer.privacyPolicy": "Privacy policy",
    "footer.terms": "Terms of Use",
    "footer.licences": "Licences",
    "footer.checkIt": "Check it yourself",
    "footer.credits": "Image credits",
    "home.title": "The free photo and PDF editor that stays on your device.",
    "home.lead": "Edit photos, make posts and invitations, sign and merge PDFs. It all runs in your browser, so your files are never uploaded.",
    "home.cta": "Edit a photo or design",
    "home.shrink": "Make a PDF smaller",
    "home.merge": "Merge PDFs",
    "home.sign": "Sign a PDF",
    "home.editPdf": "Edit a PDF",
    "home.popular": "Popular free tools",
    "home.quick": "Quick tools for one job.",
    "home.dirSearch": "Search, for example “merge” or “resize”",
    "home.closeTitle": "Make something today.",
    "home.free": "Free",
    "home.noAccount": "No account",
    "home.worksOffline": "Works offline",
    "home.jobCompress": "Compress a PDF",
    "home.jobInvoice": "Make an invoice",
    "home.makeTitle": "What are you making?",
    "home.studiosTitle": "One for pictures, one for paperwork.",
    "home.whyTitle": "Nothing leaves your device.",
    "home.faqTitle": "Short, honest answers.",
    "search.placeholder": "Search tools, topics and studios",
    "search.none": "No tools match. Try “resize”, “sign” or “collage”.",
    "appearance.title": "Appearance",
    "appearance.modeLabel": "Light or dark",
    "appearance.light": "Light",
    "appearance.dark": "Dark",
    "appearance.auto": "Auto",
    "appearance.theme": "Theme",
    "mode.simple": "Simple",
    "mode.expert": "Expert",
    "mode.label": "Workspace",
    "btn.download": "Download",
    "btn.share": "Share",
    "btn.print": "Print",
    "btn.cancel": "Cancel",
    "btn.back": "Back",
    "btn.next": "Next",
    "btn.undo": "Undo",
    "btn.redo": "Redo",
    "btn.delete": "Delete",
    "btn.duplicate": "Duplicate",
    "btn.saveBackup": "Save a backup file",
    "btn.openBackup": "Open a backup",
    "btn.close": "Close",
    "btn.dismiss": "Dismiss",
    "btn.copied": "Copied!",
    "btn.copyName": "Copy file name",
    "btn.downloadAgain": "Download again",
    "btn.tryAgain": "Try again",
    "btn.save": "Save",
    "saveinfo.title": "Where is my work kept?",
    "saveinfo.body": "Your work is kept in this browser on this device. It is not uploaded. Clearing this browser’s data removes it.",
    "saveinfo.seeSent": "See what this page has sent",
    "backup.unavailable": "Backing up is not available here.",
    "backup.packing": "Packing every design…",
    "backup.none": "Nothing to back up yet.",
    "backup.failed": "The backup could not be made.",
    "done.saved": "Saved to your Downloads folder as {name}",
    "done.email": "Email",
    "done.whatsapp": "WhatsApp",
    "done.emailTip": "Opens your email app. Attach the file from Downloads.",
    "done.whatsappTip": "Opens WhatsApp. Attach the file from Downloads.",
    "err.notFoundTitle": "Page not found",
    "err.notFoundLead": "That address does not exist here. Go home, open a studio, or try one of these tools.",
    "offline.eyebrow": "Offline",
    "offline.title": "This page is not on this device yet",
    "offline.lead": "You are offline, and this page was never opened here before. Everything below is saved on this device and works without a connection.",
    "lang.label": "Language",
    "lang.suggest": "Use JustEdit in {lang}?",
    "lang.yes": "Yes, switch",
    "lang.no": "No thanks",
    "help.title": "How do I do that?",
    "help.titleEm": "Pick a job, or search.",
    "help.searchLabel": "Search the guides",
    "help.searchPh": "Try “make my pdf smaller” or “sign”",
    "help.searchBtn": "Search",
    "help.navSearch": "Search help",
    "help.start": "Start here",
    "help.startBlurb": "The basics, if you are new.",
    "help.group.pdf": "PDFs",
    "help.group.pdfBlurb": "Edit, sign, merge, shrink, convert and protect PDF files.",
    "help.group.photos": "Photos",
    "help.group.photosBlurb": "Fix, resize, cut out and tidy up photos.",
    "help.group.designs": "Designs and makers",
    "help.group.designsBlurb": "Posters, invitations, social posts, backgrounds, charts and QR codes.",
    "help.group.business": "Business documents",
    "help.group.businessBlurb": "Invoices, certificates, letterheads, business cards and forms.",
    "help.group.settings": "Settings and help",
    "help.group.settingsBlurb": "Getting started, tutorials, offline use, privacy, and tools for developers.",
    "help.task.shrinkPdf": "Make a PDF smaller",
    "help.task.signPdf": "Sign a PDF",
    "help.task.invoice": "Make an invoice",
    "help.task.certificates": "Make certificates for a class",
    "help.task.fixPhoto": "Fix or resize a photo",
    "help.task.removeBg": "Remove a background",
    "help.task.poster": "Make a poster or invitation",
    "help.task.start": "Get started",
    "nav.menu": "Menu"
  };
  /*EN:END*/

  var has = Object.prototype.hasOwnProperty;
  var cur = 'en', dict = {}, cache = { en: EN }, pending = {}, token = 0;

  function info(code) { for (var i = 0; i < LANGS.length; i++) if (LANGS[i][0] === code) return LANGS[i]; return null; }
  function supported(code) { return !!info(code); }
  function dir(code) { var i = info(code || cur); return i ? i[2] : 'ltr'; }

  function read() { try { var v = global.localStorage.getItem(KEY); return supported(v) ? v : ''; } catch (e) { return ''; } }
  function write(v) { try { global.localStorage.setItem(KEY, v); } catch (e) { /* storage blocked: the choice lasts until reload */ } }

  function base() {
    if (SCRIPT && /js\/le-i18n\.js/.test(SCRIPT)) return SCRIPT.replace(/js\/le-i18n\.js.*$/, 'i18n/');
    return (root.getAttribute('data-root') || '') + 'assets/i18n/';
  }

  /* The text for a key in a given dictionary, else English, else null. */
  function lookup(dc, key) {
    if (dc && has.call(dc, key)) return dc[key];
    if (has.call(EN, key)) return EN[key];
    return null;
  }
  function fill(s, vars) {
    if (!vars) return s;
    return String(s).replace(/\{(\w+)\}/g, function (m, k) { return has.call(vars, k) ? String(vars[k]) : m; });
  }
  function t(key, vars) {
    var s = lookup(dict, key);
    return fill(s == null ? key : s, vars);
  }

  /* Fetch one language file. A failed or missing file resolves to {} so the page simply stays in English. */
  function load(code) {
    if (!supported(code)) return Promise.resolve({});
    if (cache[code]) return Promise.resolve(cache[code]);
    if (pending[code]) return pending[code];
    pending[code] = global.fetch(base() + code + '.json', { credentials: 'same-origin' })
      .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .then(function (j) { cache[code] = j && typeof j === 'object' ? j : {}; return cache[code]; })
      .catch(function () { return {}; })
      .then(function (j) { delete pending[code]; return j; });
    return pending[code];
  }

  function parseVars(el) {
    var raw = el.getAttribute('data-i18n-vars');
    if (!raw) return null;
    try { return JSON.parse(raw); } catch (e) { return null; }
  }

  function apply(scope) {
    scope = scope || d;
    var list = [].slice.call(scope.querySelectorAll('[data-i18n], [data-i18n-attr]'));
    if (scope.nodeType === 1 && (scope.hasAttribute('data-i18n') || scope.hasAttribute('data-i18n-attr'))) list.unshift(scope);
    list.forEach(function (el) {
      var key = el.getAttribute('data-i18n');
      if (key && lookup(dict, key) != null) el.textContent = t(key, parseVars(el));
      var spec = el.getAttribute('data-i18n-attr');
      if (spec) spec.split(';').forEach(function (pair) {
        var i = pair.indexOf(':');
        if (i < 1) return;
        var name = pair.slice(0, i).trim(), k = pair.slice(i + 1).trim();
        if (ATTRS[name] && lookup(dict, k) != null) el.setAttribute(name, t(k, parseVars(el)));
      });
    });
    return scope;
  }

  function mark(code) {
    root.setAttribute('lang', TAG[code] || code);
    root.setAttribute('dir', dir(code));
  }

  function set(code) {
    if (!supported(code)) return Promise.reject(new Error('Unsupported language: ' + code));
    var mine = ++token;
    return load(code).then(function (dc) {
      if (mine !== token) return cur;
      cur = code; dict = dc;
      write(code);
      mark(code);
      apply(d);
      try { d.dispatchEvent(new CustomEvent('le-i18n', { detail: { lang: code, dir: dir(code) } })); } catch (e) { /* old engine */ }
      return code;
    });
  }

  /* ---------- The picker ---------- */
  var CSS = '.le-lang{display:inline-flex;align-items:center;gap:8px;font:inherit;color:inherit}' +
    '.le-lang select{min-height:40px;max-width:100%;padding:0 12px;border-radius:8px;border:1px solid var(--line,rgba(0,0,0,.18));background:var(--surface,transparent);color:inherit;font:inherit;cursor:pointer}' +
    '.le-lang select:focus-visible{outline:2px solid var(--primary,#3f67d9);outline-offset:2px}' +
    '.le-lang-bar{position:fixed;z-index:9000;inset-inline:12px;bottom:calc(16px + env(safe-area-inset-bottom));margin-inline:auto;max-width:460px;box-sizing:border-box;padding:12px 14px;border-radius:16px;background:var(--surface,#fff);color:var(--ink,#111113);border:1px solid var(--line,rgba(0,0,0,.12));box-shadow:0 8px 28px rgba(0,0,0,.18);font:inherit}' +
    '.le-lang-bar p{margin:0 0 10px;font-weight:600}' +
    '.le-lang-bar div{display:flex;flex-wrap:wrap;gap:8px}' +
    '.le-lang-bar button{min-height:40px;padding:0 14px;border-radius:8px;border:1px solid var(--line,rgba(0,0,0,.18));background:transparent;color:inherit;font:inherit;cursor:pointer}' +
    '.le-lang-bar button.le-lang-yes{background:var(--primary,#3f67d9);border-color:transparent;color:#fff}' +
    '.le-lang-bar button:focus-visible{outline:2px solid var(--primary,#3f67d9);outline-offset:2px}';
  function style() {
    if (d.getElementById('le-i18n-css')) return;
    var s = d.createElement('style'); s.id = 'le-i18n-css'; s.textContent = CSS; (d.head || root).appendChild(s);
  }

  /* A labelled <select> with every language by its own name. It follows set() calls made elsewhere. */
  function picker(opts) {
    opts = opts || {};
    style();
    var id = opts.id || 'le-lang-' + Math.random().toString(36).slice(2, 7);
    var wrap = d.createElement('label');
    wrap.className = 'le-lang' + (opts.className ? ' ' + opts.className : '');
    wrap.setAttribute('for', id);
    var text = d.createElement('span');
    text.setAttribute('data-i18n', 'lang.label');
    text.textContent = t('lang.label');
    var sel = d.createElement('select');
    sel.id = id;
    sel.setAttribute('data-le-lang-select', '');
    LANGS.forEach(function (l) {
      var o = d.createElement('option');
      o.value = l[0]; o.textContent = l[1]; o.setAttribute('lang', TAG[l[0]] || l[0]);
      sel.appendChild(o);
    });
    sel.value = cur;
    sel.addEventListener('change', function () { set(sel.value); });
    d.addEventListener('le-i18n', function () { if (sel.value !== cur) sel.value = cur; });
    wrap.appendChild(text);
    wrap.appendChild(sel);
    return wrap;
  }
  function mountPicker(container, opts) {
    if (!container) return null;
    var p = picker(opts);
    container.appendChild(p);
    return p;
  }

  /* ---------- The one-time suggestion ---------- */
  function browserLang() {
    var list = (global.navigator && (global.navigator.languages || [global.navigator.language])) || [];
    for (var i = 0; i < list.length; i++) {
      var p = String(list[i] || '').toLowerCase().split('-')[0];
      if (p === 'in') p = 'id';
      if (supported(p)) return p;
    }
    return '';
  }
  /* Resolves to the banner element, or null when nothing should be offered. Never switches the page itself. */
  function suggest() {
    if (read() || root.getAttribute('data-i18n-suggest') === 'off') return Promise.resolve(null);
    var code = browserLang();
    if (!code || code === 'en') return Promise.resolve(null);
    return load(code).then(function (dc) {
      if (read() || d.querySelector('.le-lang-bar') || !has.call(dc, 'lang.suggest')) return null;
      style();
      var name = info(code)[1];
      var bar = d.createElement('div');
      bar.className = 'le-lang-bar';
      bar.setAttribute('role', 'region');
      bar.setAttribute('aria-label', dc['lang.label'] || 'Language');
      bar.setAttribute('lang', TAG[code] || code);
      bar.setAttribute('dir', dir(code));
      var p = d.createElement('p');
      p.textContent = fill(dc['lang.suggest'], { lang: name });
      var row = d.createElement('div');
      var yes = d.createElement('button'), no = d.createElement('button');
      yes.type = no.type = 'button';
      yes.className = 'le-lang-yes';
      yes.textContent = dc['lang.yes'] || 'Yes'; no.textContent = dc['lang.no'] || 'No thanks';
      yes.addEventListener('click', function () { bar.remove(); set(code); });
      /* "No thanks" is a choice too: English is remembered and the question is not asked again. */
      no.addEventListener('click', function () { bar.remove(); write('en'); });
      row.appendChild(yes); row.appendChild(no);
      bar.appendChild(p); bar.appendChild(row);
      d.body.appendChild(bar);
      return bar;
    });
  }

  LE.i18n = {
    version: 1, langs: LANGS.map(function (l) { return { code: l[0], name: l[1], dir: l[2] }; }),
    t: t, lang: function () { return cur; }, set: set, apply: apply, picker: picker, mountPicker: mountPicker,
    suggest: suggest, load: load, info: info, dir: dir, supported: supported,
    has: function (key) { return has.call(EN, key); }, keys: function () { return Object.keys(EN); }
  };

  /* A stored choice other than English loads as early as possible; the first apply waits for the page. */
  function boot() {
    var saved = read();
    if (saved && saved !== 'en') {
      mark(saved);
      var go = function () { set(saved); };
      if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', go); else go();
    } else if (!saved) {
      var ask = function () { suggest(); };
      if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', ask); else ask();
    }
  }
  if (!root.hasAttribute('data-i18n-manual')) boot();
})(typeof window !== 'undefined' ? window : this);
