/* "What are you making?": the job chooser and a start screen per job (a short checklist, the right templates, one
   action per step). Loaded on demand in both studios (le-studio-lazy.js, le-pdf-studio-lazy.js): ?start=<job>, the
   Start button, a first-run tile. The home page and the studio's first-run section draw the same tiles as plain links
   (index.html, le-studio-lazy.js); tests/trust.test.js keeps the three lists in step.
   Every action names what it opens and a fallback: a maker, panel or workflow another module has not registered (or
   an unknown id) falls back to the nearest thing that exists, never to an error. */
(function () {
  'use strict';
  var LE = window.LE = window.LE || {};
  if (LE.start && !LE.start.__leStub) return;
  var d = document;
  var KEY = 'le-start';

  /* ---------- Icons (24 px stroke) ---------- */
  var IC = {
    pdf: '<path d="M7 3h7l5 5v13H7z"/><path d="M14 3v5h5"/><path d="m9.5 17 4.8-4.8a1.3 1.3 0 0 1 1.8 1.8L11.3 18.8 9 19.3z"/>',
    gst: '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6M9 16h3"/>',
    hra: '<path d="M3 11 12 4l9 7"/><path d="M5 10v10h14V10"/><path d="M10 20v-5h4v5"/>',
    shop: '<path d="M4 9h16l-1.2 10.2a2 2 0 0 1-2 1.8H7.2a2 2 0 0 1-2-1.8z"/><path d="M8.5 9V7a3.5 3.5 0 0 1 7 0v2"/>',
    party: '<path d="M4 20 9 7l8 8z"/><path d="M14 4v2M19 9h2M16.5 6.5 18 5M12 3l.5 1M20 13l1 .5"/>',
    wedding: '<circle cx="9" cy="14" r="5"/><circle cx="15" cy="14" r="5"/><path d="m10 5 2-2 2 2-2 2z"/>',
    legal: '<path d="M12 3v18M7 21h10M5 7h14"/><path d="M5 7 2.5 13a3 3 0 0 0 5 0zM19 7l-2.5 6a3 3 0 0 0 5 0z"/>',
    class: '<path d="M2 9.5 12 5l10 4.5-10 4.5z"/><path d="M6 11.5V16c0 1.4 2.7 3 6 3s6-1.6 6-3v-4.5M22 9.5V15"/>',
    sign: '<path d="M3 17c2.5-2 4-8 6.5-8 2.8 0-.8 8 2.2 8 2 0 2.6-3.5 4.6-3.5 1.6 0 1.7 2.5 4.7 2.5"/><path d="M3 21h18"/>',
    form: '<rect x="4" y="3" width="16" height="18" rx="2.5"/><path d="M8 8h8M8 12h8M8 16h4"/>', merge: '<path d="M8 3v6a4 4 0 0 0 4 4h0a4 4 0 0 1 4 4v4M16 3v6a4 4 0 0 1-4 4"/><path d="m5 6 3-3 3 3M13 6l3-3 3 3"/>',
    shrink: '<path d="M4 14h6v6M20 10h-6V4M14 10l7-7M3 21l7-7"/>',
    split: '<circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M20 4 8.1 15.9M14.5 14.5 20 20M8.1 8.1 12 12"/>',
    scan: '<path d="M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2"/><path d="M4 12h16"/>',
    check: '<path d="m5 12 5 5 9-10"/>', arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>', back: '<path d="M19 12H5M11 18l-6-6 6-6"/>',
    close: '<path d="M6 6l12 12M18 6 6 18"/>', lock: '<rect x="4" y="10" width="16" height="11" rx="2.5"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>'
  };
  function ic(n, cls) { return '<svg class="' + (cls || 'ls-ic') + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (IC[n] || IC.arrow) + '</svg>'; }
  function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }

  /* ---------- The jobs ----------
     Tiles: [id, app ('design' | 'pdf'), title, one line]. Steps: { t, d, act, chips }. An action is one of
       { maker }, { templates: cat }, { panel, opts } (Design Studio), { workflow } (Design Studio, registered by its module),
       { pdf: panel, job }, { doc: kind, country }, { open: true } (choose a PDF), { intent } (PDF start-screen intent),
       { pdfWorkflow } (PDF Studio saved workflow, registered by its module),
     with an optional `else` (another action) used when the first one does not exist on this copy. */
  var JOBS = [
    { id: 'pdf', app: 'pdf', title: 'Edit or sign a PDF', sub: 'Fix text, sign, fill a form', eyebrow: 'For work',
      lead: 'Your PDF opens in this browser and never leaves this device.',
      steps: [
        { t: 'Open your PDF', d: 'Choose it, or drop it anywhere on the page.', act: { open: true, label: 'Choose a PDF' } },
        { t: 'Make the change', d: 'Each of these opens with your PDF.', chips: [
          { label: 'Edit text', pdf: 'edittext', else: { pdf: 'edit' }, help: 'start.pdf.edittext' },
          { label: 'Sign', pdf: 'sign', help: 'start.pdf.sign' },
          { label: 'Fill a form', pdf: 'forms', help: 'start.pdf.forms' },
          { label: 'Merge files', intent: 'merge', help: 'start.pdf.merge' }] },
        { t: 'Save a copy', d: 'Save PDF downloads the finished file to this device.' }] },
    { id: 'gst', app: 'pdf', title: 'GST invoice or quote', sub: 'CGST, SGST or IGST worked out', eyebrow: 'For your business',
      lead: 'Correct GST maths, HSN summary and amount in words, with your customers kept on this device.',
      steps: [
        { t: 'Pick the document', d: 'Each opens ready for India, with the fields the tax rules expect.', chips: [
          { label: 'Tax invoice', doc: 'tax-invoice', country: 'IN', primary: true, help: 'start.gst.invoice' },
          { label: 'Quotation', doc: 'quote', country: 'IN', help: 'start.gst.quote' },
          { label: 'Proforma', doc: 'proforma', country: 'IN', help: 'start.gst.proforma' },
          { label: 'Delivery challan', doc: 'delivery-note', country: 'IN', help: 'start.gst.challan' }] },
        { t: 'Add your business once', d: 'Name, GSTIN, address and logo are remembered on this device for the next one.' },
        { t: 'Download and share', d: 'One PDF, ready for WhatsApp or email. Numbering carries on from the last one.' }] },
    { id: 'hra', app: 'pdf', title: 'Rent receipts for HRA', sub: 'Twelve months in one PDF', eyebrow: 'Tax-proof season',
      lead: 'One page a month, amount in words, your landlord’s PAN where it is needed. Nothing is collected.',
      steps: [
        { t: 'Make the receipts', d: 'Fill the rent, the months and your landlord once.', act: { doc: 'rent-receipt', country: 'IN', label: 'Make rent receipts' } },
        { t: 'Add your other proofs', d: 'Merge the receipts with your other proofs into one file.', act: { pdfWorkflow: 'hra-proof-pack', label: 'Build the proof pack', else: { pdf: 'bulk', job: 'merge', label: 'Merge files' } } },
        { t: 'Fit the portal limit', d: 'Compress to the size your HR portal accepts.', act: { pdf: 'bulk', job: 'compress', label: 'Compress to a size' } }] },
    { id: 'shop', app: 'design', title: 'Shop poster, menu or offer', sub: 'Menus, offers, signs for the counter', eyebrow: 'For your shop',
      lead: 'Print-ready menus, offers and counter signs that look like your shop.',
      tpl: ['food', 'sale'],
      steps: [
        { t: 'Make the menu or price list', d: 'Type your items once; the layout and prices line up for you.', act: { maker: 'menu', label: 'Open the menu maker', else: { maker: 'catalogue', label: 'Open the menu and price list maker' } } },
        { t: 'Or start from a design', d: 'Offers, posters and posts, ready to change.', act: { templates: 'food', label: 'See food and offer templates', else: { templates: 'sale' } } },
        { t: 'For the counter', d: 'Small things every customer sees.', chips: [
          { label: 'Wi-Fi sign', maker: 'wifisign', help: 'start.shop.wifi' },
          { label: 'Loyalty card', maker: 'loyaltycard', help: 'start.shop.loyalty' },
          { label: 'Gift voucher', maker: 'voucher', help: 'start.shop.voucher' }] }] },
    { id: 'party', app: 'design', title: 'Party invitation', sub: 'With a scan-to-RSVP code', eyebrow: 'For the host',
      lead: 'A good-looking invite for the group chat today, and a few printed for the family.',
      tpl: ['party', 'invitations'],
      steps: [
        { t: 'Make the invitation', d: 'Date, place and a code guests scan to reply.', act: { maker: 'qrinvite', label: 'Open the invitation maker', else: { templates: 'invitations' } } },
        { t: 'Or pick a design', d: 'Birthdays, showers, housewarmings and more.', act: { templates: 'party', label: 'See party templates', else: { templates: 'invitations' } } },
        { t: 'Matching extras', d: 'Name tags, a story post and a banner in the same style.', act: { maker: 'eventkit', label: 'Open the event kit' } }] },
    { id: 'wedding', app: 'design', title: 'Wedding invitations', sub: 'A matching card for every function', eyebrow: 'For the family',
      lead: 'Save the date, function cards, welcome sign and menu, all in one style.',
      tpl: ['wedding'],
      steps: [
        { t: 'Make the set', d: 'Names, families and each function’s date, time and place.', act: { maker: 'weddingsuite', label: 'Open the wedding set maker', else: { templates: 'wedding', label: 'See wedding templates' } } },
        { t: 'Pick a style', d: 'Save the dates, invitations, welcome signs and menus.', act: { templates: 'wedding', label: 'See wedding templates' } },
        { t: 'After the day', d: 'Same-day sneak peeks and a collage of the best photos.', act: { workflow: 'sneak-peek', label: 'Sneak-peek kit', else: { panel: 'apps', opts: { app: 'collage' }, label: 'Make a collage' } } }] },
    { id: 'legal', app: 'pdf', title: 'Legal PDF jobs', sub: 'Redact, number, compare', eyebrow: 'For legal work',
      lead: 'Redaction that removes the text, Bates numbers and version compare, on this computer.',
      steps: [
        { t: 'Redact for good', d: 'Removes the text underneath and checks the result.', act: { pdf: 'security', job: 'redact', label: 'Redact a PDF' } },
        { t: 'Number the pages', d: 'Bates numbers with your prefix on every page.', act: { pdf: 'bates', label: 'Add Bates numbers', else: { pdf: 'office', job: 'bundle', label: 'Bundle with Bates numbers' } } },
        { t: 'Compare two versions', d: 'Every changed word, amount and date.', act: { pdf: 'office', job: 'compare', label: 'Compare two PDFs' } }] },
    { id: 'class', app: 'design', title: 'Certificates for a class', sub: 'One for every name on your list', eyebrow: 'For teachers',
      lead: 'Paste your class list and get a certificate for every student. No student data is sent anywhere.',
      tpl: ['education'],
      steps: [
        { t: 'Choose a certificate', d: 'Pick a style and type the event.', act: { maker: 'certificate', label: 'Open the certificate maker' } },
        { t: 'Paste your class list', d: 'In the maker, choose Make one for each row and paste names from a spreadsheet.' },
        { t: 'Print or save', d: 'One PDF, a zip of files, or print sheets.' }] }
  ];
  var BY = {};
  JOBS.forEach(function (j) { BY[j.id] = j; });
  var TILES = JOBS.map(function (j) { return [j.id, j.app, j.title, j.sub]; });

  /* ---------- Where we are ---------- */
  function here() { return d.getElementById('sx') && window.LEStudioPanels ? 'design' : d.getElementById('ps-app') && window.PS ? 'pdf' : 'page'; }
  function root() { var r = d.documentElement.getAttribute('data-root') || ''; if (r && r.charAt(r.length - 1) !== '/') r += '/'; return r; }
  function appUrl(app) { return root() + (app === 'pdf' ? 'pdf-studio/' : 'studio/'); }
  function jobUrl(id) { var j = BY[id]; return appUrl(j ? j.app : 'design') + '?start=' + encodeURIComponent(id); }
  function mem() { try { return JSON.parse(localStorage.getItem(KEY) || 'null') || {}; } catch (e) { return {}; } }
  function remember(o) { try { localStorage.setItem(KEY, JSON.stringify(Object.assign(mem(), o, { at: Date.now() }))); } catch (e) {} }
  function navigate(url) { (LE.start._nav || function (u) { location.href = u; })(url); }
  function toast(msg) {
    var c = window.LEStudio;
    if (c && c.toast) return c.toast(msg);
    if (window.PS && PS.say) return PS.say(msg, 5000);
  }

  /* ---------- Resolving an action: does it exist here? ---------- */
  function mods() { return LE.modules; }
  function needMod(id) { var M = mods(); return M && M.has && M.has(id) ? M.need(id) : Promise.resolve(); }
  /* Promise<boolean>: can this action run on this copy of the app? */
  function exists(a) {
    if (!a) return Promise.resolve(false);
    if (a.maker) return needMod('makers').then(function () { return LE.makers && LE.makers.ready ? LE.makers.ready().then(function () { return !!LE.makers.get(a.maker); }) : false; }, function () { return false; });
    if (a.templates) return needMod('templates').then(function () { return LE.templates ? LE.templates.index().then(function (ix) { return ix.templates.some(function (t) { return t.cats.indexOf(a.templates) >= 0; }); }) : false; }).catch(function () { return false; });
    if (a.workflow) return Promise.resolve(!!(LE.workflows && typeof LE.workflows.open === 'function' && (!LE.workflows.has || LE.workflows.has(a.workflow))));
    if (a.panel) { var P = window.LEStudioPanels; return Promise.resolve(!!(P && P[a.panel])); }
    if (a.pdf) return Promise.resolve(!!(window.PS && PS.panels && PS.panels[a.pdf]));
    if (a.pdfWorkflow) return needMod('office').then(function () { var o = window.PS && PS.office; return !!(o && typeof o.workflow === 'function' && (!o.hasWorkflow || o.hasWorkflow(a.pdfWorkflow))); }).catch(function () { return false; });
    if (a.doc) return Promise.resolve(!!(window.PS && PS.panels && PS.panels.documents));
    if (a.open || a.intent) return Promise.resolve(here() === 'pdf');
    return Promise.resolve(false);
  }
  /* The action that will run: the first, else its fallback chain. Resolves { action, used: 'primary' | 'fallback' } or null. */
  function resolve(a, depth) {
    depth = depth || 0;
    if (!a || depth > 3) return Promise.resolve(null);
    return exists(a).then(function (ok) {
      if (ok) return { action: a, used: depth ? 'fallback' : 'primary' };
      return resolve(a.else, depth + 1);
    });
  }

  /* ---------- Running an action ---------- */
  function runDesign(a) {
    var c = window.LEStudio;
    if (a.maker) return needMod('makers').then(function () { return window.LEStudioMakers.open(a.maker); });
    if (a.templates) {
      return needMod('templates').then(function () {
        LE.templates.filter({ cat: a.templates, size: 'all', q: '' });
        c.openPanel('design', {});
      });
    }
    if (a.panel) { c.openPanel(a.panel, Object.assign({}, a.opts || {})); return Promise.resolve(); }
    if (a.workflow) return Promise.resolve(LE.workflows.open(a.workflow));
    return Promise.resolve();
  }
  function hasDoc() { return !!(PS.S && PS.S.pages && PS.S.pages.length); }
  function pdfPanel(panel, job) {
    var spec = PS.panels[panel];
    var after = function () {
      if (!job) return;
      if (panel === 'security' && PS.security && PS.security.go) PS.security.go(job);
      else if (panel === 'bulk' && PS.bulk && PS.bulk.open) PS.bulk.open(job);
      else if (panel === 'office' && PS.office && PS.office.open) PS.office.open(job);
    };
    var mod = { security: 'security', bulk: 'bulk', office: 'office', docs: 'docs', scan: 'ocr', documents: 'documents' }[panel];
    if (hasDoc() || (spec && spec.noDoc) || panel === 'convert') {
      PS.openPanel(panel);
      return (mod ? needMod(mod) : Promise.resolve()).then(function () { setTimeout(after, 30); });
    }
    /* A panel that needs a PDF: ask for one, then carry on to the panel and job (the studio's own deep-link path). */
    PS.pendingPanel = panel; PS.pendingJob = job || null;
    if (mod) needMod(mod).catch(function () {});
    return PS.pickFiles('.pdf,application/pdf', true).then(function (files) {
      if (!files || !files.length) { PS.pendingPanel = PS.pendingJob = null; return; }
      return PS.addFiles(files, { panel: panel });
    });
  }
  function runPdf(a) {
    if (a.open) return PS.pickFiles('.pdf,application/pdf', true).then(function (files) { if (files && files.length) return PS.addFiles(files); });
    if (a.intent) { var b = d.querySelector('#ps-empty [data-intent="' + a.intent + '"]'); if (b) b.click(); return Promise.resolve(); }
    if (a.pdfWorkflow) return Promise.resolve(PS.office.workflow(a.pdfWorkflow));
    if (a.doc) {
      return needMod('documents').then(function () {
        var D = LE.docs;
        PS.openPanel('documents');
        if (!D || !PS.docs3) return;
        var cc = a.country && D.COUNTRIES[a.country] ? a.country : null;
        if (cc) D.store.prefs({ country: cc });
        cc = cc || (D.store.prefs().country || 'IN');
        var kind = D.kindsFor(cc).indexOf(a.doc) >= 0 ? a.doc : 'invoice';
        setTimeout(function () { PS.docs3.open(D.blank(kind, cc), true); }, 60);
      });
    }
    if (a.pdf) return pdfPanel(a.pdf, a.job);
    return Promise.resolve();
  }
  /* Run an action here, or open its app at this job when it belongs to the other studio. */
  function go(a, job) {
    var app = job ? job.app : (a && (a.maker || a.templates || a.panel || a.workflow) ? 'design' : 'pdf');
    if (here() !== app) { navigate(job ? jobUrl(job.id) : appUrl(app)); return Promise.resolve({ used: 'navigate' }); }
    return resolve(a).then(function (r) {
      if (!r) { toast('That is not part of this copy of JustEdit yet.'); return { used: 'none' }; }
      closeAll();
      var run = app === 'design' ? runDesign(r.action) : runPdf(r.action);
      return Promise.resolve(run).then(function () { return { used: r.used, action: r.action }; }, function () { toast('That did not open. Check your connection and try again.'); return { used: 'error' }; });
    });
  }

  /* ---------- Dialogs ---------- */
  var dlg = null;
  function dialog() {
    if (dlg && dlg.isConnected) return dlg;
    dlg = d.createElement('dialog');
    dlg.className = 'ls-dlg';
    dlg.setAttribute('aria-labelledby', 'ls-dlg-title');
    dlg.addEventListener('click', function (e) { if (e.target === dlg) closeAll(); });
    dlg.addEventListener('cancel', function () { remember({ seen: 1 }); });
    d.body.appendChild(dlg);
    return dlg;
  }
  function show(html, focusSel) {
    var g = dialog();
    g.innerHTML = '<div class="ls-sheet">' + html + '</div>';
    if (!g.open) { try { g.showModal(); } catch (e) { g.setAttribute('open', ''); } }
    if (window.IT && IT.sheet) IT.sheet(g, { mq: '(max-width: 560px)', close: function () { remember({ seen: 1 }); closeAll(); } });   /* a phone: grip and drag */
    var f = g.querySelector(focusSel || '.ls-tile, .btn-gold, .btn-primary, button');
    if (f) try { f.focus({ preventScroll: true }); } catch (e) {}
    var x = g.querySelector('[data-ls-close]');
    if (x) x.onclick = function () { remember({ seen: 1 }); closeAll(); };
    return g;
  }
  function closeAll() { if (dlg && dlg.open) { try { dlg.close(); } catch (e) { dlg.removeAttribute('open'); } } }
  var CLOSE = '<button type="button" class="ls-x" data-ls-close aria-label="Close">' + ic('close') + '</button>';

  function tileHtml(t, last) {
    var j = BY[t[0]];
    return '<a class="ls-tile" href="' + esc(jobUrl(j.id)) + '" data-start-job="' + j.id + '" data-le-help="start.' + j.id + '" data-le-help-at="none">' +
      '<span class="ls-tile-ic">' + ic(j.id) + '</span><span class="ls-tile-t"><b>' + esc(j.title) + '</b><small>' + esc(j.sub) + '</small></span>' +
      (last === j.id ? '<em class="ls-last">Last time</em>' : '') + ic('arrow', 'ls-tile-go') + '</a>';
  }
  /* Tiles anywhere (dialog, first-run section): a job of this studio opens its start screen in place; the other
     studio's jobs are plain links. */
  function wireTiles(host) {
    [].forEach.call(host.querySelectorAll('[data-start-job]'), function (a) {
      a.addEventListener('click', function (e) {
        var j = BY[a.getAttribute('data-start-job')];
        remember({ seen: 1, last: j ? j.id : null });
        if (!j || j.app !== here()) return;   /* follow the link */
        e.preventDefault();
        job(j.id);
      });
    });
  }
  function chooser(o) {
    o = o || {};
    var m = mem();
    var list = TILES.slice();
    var g = show(CLOSE +
      '<header class="ls-head"><p class="ls-eyebrow">' + ic('lock', 'ls-ic ls-ic-sm') + 'Everything stays on this device</p>' +
      '<h2 id="ls-dlg-title">What are you <em>making?</em></h2>' +
      (o.note ? '<p class="ls-note" role="status">' + esc(o.note) + '</p>' : '<p class="ls-lead">Pick one. The right tool opens, with templates ready.</p>') + '</header>' +
      '<div class="ls-tiles">' + list.map(function (t) { return tileHtml(t, m.last); }).join('') + '</div>' +
      '<footer class="ls-foot"><button type="button" class="btn btn-ghost" data-ls-close-plain>Just open the ' + (here() === 'pdf' ? 'PDF Studio' : 'studio') + '</button></footer>');
    wireTiles(g);
    g.querySelector('[data-ls-close-plain]').onclick = function () { remember({ seen: 1 }); closeAll(); };
    return g;
  }

  function actLabel(a) { return a.label || (a.maker ? 'Open' : 'Open'); }
  function stepHtml(s, i, jobId) {
    var acts = '';
    if (s.act) acts = '<button type="button" class="btn ' + (i === 0 ? 'btn-gold' : 'btn-ghost') + ' ls-act" data-ls-step="' + i + '" data-le-help="start.' + jobId + '.' + (i + 1) + '" data-le-help-at="none">' + esc(actLabel(s.act)) + ic('arrow') + '</button>';
    if (s.chips) acts = '<div class="ls-chips">' + s.chips.map(function (c, k) { return '<button type="button" class="ls-chip' + (c.primary || (i === 0 && k === 0) ? ' is-primary' : '') + '" data-ls-step="' + i + '" data-ls-chip="' + k + '" data-le-help="' + esc(c.help || ('start.' + jobId + '.' + (i + 1))) + '" data-le-help-at="none">' + esc(c.label) + '</button>'; }).join('') + '</div>';
    return '<li class="ls-step"><span class="ls-num" aria-hidden="true">' + (i + 1) + '</span><div class="ls-step-b"><h3>' + esc(s.t) + '</h3><p>' + esc(s.d) + '</p>' + acts + '</div></li>';
  }
  function job(id) {
    var j = BY[id];
    if (!j) return chooser({ note: 'That start page is not here. Pick what you are making.' });
    remember({ seen: 1, last: j.id });
    if (j.app !== here() && here() !== 'page') { navigate(jobUrl(j.id)); return null; }
    var g = show(CLOSE +
      '<button type="button" class="ls-back" data-ls-back>' + ic('back') + '<span>All jobs</span></button>' +
      '<header class="ls-head ls-head-job"><span class="ls-job-ic">' + ic(j.id) + '</span><div><p class="ls-eyebrow">' + esc(j.eyebrow) + '</p>' +
      '<h2 id="ls-dlg-title">' + esc(j.title) + '</h2><p class="ls-lead">' + esc(j.lead) + '</p></div></header>' +
      '<ol class="ls-steps">' + j.steps.map(function (s, i) { return stepHtml(s, i, j.id); }).join('') + '</ol>' +
      (j.tpl && here() === 'design' ? '<section class="ls-tpl" aria-labelledby="ls-tpl-t"><div class="ls-tpl-head"><h3 id="ls-tpl-t">Start from a template</h3><button type="button" class="ls-link" data-ls-all-tpl>See all</button></div><div class="ls-tpl-row" aria-busy="true"><span class="skel skel-cards"></span></div></section>' : '') +
      '<p class="ls-priv">' + ic('lock', 'ls-ic ls-ic-sm') + 'Made on this device. Nothing is uploaded.</p>', '.ls-act, .ls-chip');
    g.setAttribute('data-job', j.id);
    g.querySelector('[data-ls-back]').onclick = function () { chooser(); };
    [].forEach.call(g.querySelectorAll('[data-ls-step]'), function (b) {
      b.addEventListener('click', function () {
        var s = j.steps[+b.getAttribute('data-ls-step')];
        var a = b.hasAttribute('data-ls-chip') ? s.chips[+b.getAttribute('data-ls-chip')] : s.act;
        b.setAttribute('aria-busy', 'true');
        go(a, j).then(function () { b.removeAttribute('aria-busy'); });
      });
    });
    var all = g.querySelector('[data-ls-all-tpl]');
    if (all) all.onclick = function () { go({ templates: j.tpl[0], else: { templates: j.tpl[1] } }, j); };
    if (j.tpl && here() === 'design') templatesRow(g, j);
    return g;
  }
  /* Up to six templates of the job's categories, newest-first as the gallery orders them; a tap opens one. */
  function templatesRow(g, j) {
    var row = g.querySelector('.ls-tpl-row');
    needMod('templates').then(function () { return LE.templates.index(); }).then(function (ix) {
      var picks = [], seen = {};
      j.tpl.forEach(function (cat) { ix.templates.forEach(function (t) { if (t.cats.indexOf(cat) >= 0 && !seen[t.id] && picks.length < 6) { seen[t.id] = 1; picks.push(t); } }); });
      row.removeAttribute('aria-busy');
      if (!picks.length) { row.closest('.ls-tpl').hidden = true; return; }
      row.innerHTML = picks.map(function (t) {
        return '<button type="button" class="ls-tpl-card" data-tpl="' + esc(t.id) + '" style="--ar:' + (t.w / t.h).toFixed(3) + '" aria-label="Open the ' + esc(t.name) + ' template">' +
          '<img src="' + root() + 'assets/data/templates/gallery/previews/' + esc(t.id) + '.webp' + (t.rev ? '?v=' + esc(t.rev) : '') + '" alt="" loading="lazy" decoding="async"><span>' + esc(t.name) + '</span></button>';
      }).join('');
      [].forEach.call(row.querySelectorAll('[data-tpl]'), function (b) {
        b.onclick = function () { closeAll(); LE.templates.apply(b.getAttribute('data-tpl')); };
      });
    }).catch(function () { var s = row.closest('.ls-tpl'); if (s) s.hidden = true; });
  }

  /* ---------- The PDF Studio's start screen (WP5; docs/research/UI-REDESIGN-SPEC-2026-11.md §9.2) ----------
     No rail, one drop zone, eight jobs, and "All PDF jobs" (a searchable sheet, grouped as the new rail).
     The PDF Studio owns the page and its shell (WP6); this file owns only what is drawn inside the start screen.

       LE.start.pdfHome(host, opts)  ->  { destroy(), refresh() }
         host   the element to draw into (it is emptied first). Call it when the start screen shows, after
                LE.modules.need('start') has resolved (assets/js/le-start.js and le-start.css).
         opts   all optional; each has a default that uses the PDF Studio's globals (PS):
           choose()          ask for files; default PS.pickFiles(...).then(PS.addFiles)
           addFiles(files)   files dropped on the zone; default PS.addFiles
           intent(name)      'sign' | 'fill' | 'merge' (the existing start intents); default: click #ps-empty [data-intent]
           job(panel, job)   open a panel/job, asking for a PDF first when it needs one; default: this file's pdfPanel
           recent            [{ name, pages, open() }]; the row shows only when this has items. The studio passes it
                             only for files the person allowed to be remembered on this device.
       The one filled button is "Choose files". Every other control is grey. Markup hooks for tests: .pst, .pst-drop,
       [data-pst="choose"], .pst-job[data-pst-job], [data-pst="all"], .pst-sheet. */
  var PST_ALL = [
    ['Pages', [['Organise pages', 'pages', null, 'reorder rotate delete move thumbnails'], ['Merge files', null, 'merge', 'combine join'], ['Split a PDF', 'bulk', 'split', 'extract pages'], ['Compress a PDF', 'bulk', 'compress', 'smaller size shrink']]],
    ['Edit', [['Edit text', 'edittext', null, 'change words typo', 'edit'], ['Add text, shapes and notes', 'edit', null, 'annotate highlight draw stamp whiteout']]],
    ['Sign', [['Sign a document', null, 'sign', 'signature initials date']]],
    ['Fill', [['Fill a form', null, 'fill', 'fields type form']]],
    ['Protect', [['Redact', 'security', 'redact', 'black out hide private'], ['Password protect', 'security', 'protect', 'lock encrypt'], ['Safe to send', 'security', 'safe', 'metadata reveal clean']]],
    ['Convert', [['Convert a file', null, 'convert', 'word excel powerpoint images'], ['Images to PDF', null, 'images', 'photos jpg png'], ['Scan with the camera', 'scan', null, 'scan paper ocr searchable']]],
    ['Tools', [['Invoice or quote', '@doc', 'invoice', 'bill tax receipt business documents'], ['Business documents', 'documents', null, 'invoice quote payslip receipt letter profile'], ['Office tools', 'office', null, 'office kit details compare pack stamps workflows fingerprint'], ['Fill from my details', 'office', 'details', 'autofill name address profile form'], ['Compare two PDFs', 'office', 'compare', 'differences versions'], ['Bates numbers', 'office', 'bundle', 'legal numbering'], ['Fillable form or worksheet', '@worksheets', null, 'teacher quiz fields worksheet build form'], ['HRA proof pack', '@hra', null, 'rent receipts house rent allowance landlord tax'], ['Bulk jobs', 'bulk', null, 'protect mail-merge split watermark compress many files'], ['Blank PDF', null, 'blank', 'empty page new']]]
  ];
  function pdfHome(host, opts) {
    opts = opts || {};
    var PSx = function () { return window.PS; };
    var pick = opts.choose || function () { return PSx().pickFiles('.pdf,application/pdf,image/*,.doc,.docx,.ppt,.pptx,.xls,.xlsx', true).then(function (f) { if (f && f.length) return add(f); }); };
    var add = opts.addFiles || function (f) { return PSx().addFiles(f); };
    var intent = opts.intent || function (n) { var b = d.querySelector('#ps-empty [data-intent="' + n + '"]'); if (b) b.click(); };
    var openJob = opts.job || function (panel, jb) { return pdfPanel(panel, jb); };
    function run(panel, jb, kind) {
      if (kind) return intent(kind);
      if (panel === '@doc') return go({ doc: 'invoice' });
      /* The start screen's old rows (worksheets, HRA) and the Scan tile open their own workbenches, as they did. */
      if (panel === '@worksheets') return needMod('worksheets').then(function () { var P1 = PSx(); if (P1.worksheets) P1.worksheets.open(); });
      if (panel === '@hra') return needMod('hra').then(function () { if (LE.hraPack) LE.hraPack.open(); });
      if (panel === 'scan' && !jb) return needMod('scan').then(function () { var P2 = PSx(); return P2.scan && P2.scan.open ? P2.scan.open() : openJob(panel, jb); });
      if (panel === 'edittext') { var P0 = PSx(); if (!(P0 && P0.panels && P0.panels.edittext)) panel = 'edit'; }
      return openJob(panel, jb);
    }
    var JOBS6 = [
      ['sign', 'Sign', 'Draw, type or upload', IC.sign, null, null, 'sign'],
      ['fill', 'Fill a form', 'Type into any field', IC.form, null, null, 'fill'],
      ['merge', 'Merge', 'Combine into one PDF', IC.merge, null, null, 'merge'],
      ['compress', 'Shrink PDF size', 'Get it under an email limit', IC.shrink, 'bulk', 'compress', null],
      ['split', 'Split pages', 'One file per page', IC.split, null, null, 'split'],
      ['invoice', 'Invoice or quote', 'Tax worked out', IC.gst, '@doc', 'invoice', null],
      ['scan', 'Scan with camera', 'Paper to PDF', IC.scan, 'scan', null, null]
    ];
    host.innerHTML = '<div class="pst">' +
      '<div class="pst-drop" data-le-help="pdfhome.choose" data-le-help-at="none"><span class="pst-drop-ic">' + ic('pdf') + '</span><div class="pst-drop-t"><b>Drop a PDF here</b><small>PDF, Word, PowerPoint, Excel and images. Everything stays on this device.</small></div>' +
      '<button type="button" class="btn btn-primary" data-pst="choose">Choose files</button></div>' +
      '<div class="pst-jobs" role="group" aria-label="PDF jobs">' + JOBS6.map(function (j) {
        return '<button type="button" class="pst-job" data-pst-job="' + j[0] + '" data-le-help="pdfhome.jobs" data-le-help-at="none"><span class="pst-job-ic"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + j[3] + '</svg></span><b>' + esc(j[1]) + '</b><small>' + esc(j[2]) + '</small></button>';
      }).join('') + '<button type="button" class="pst-job" data-pst="all" data-le-help="pdfhome.jobs" data-le-help-at="none"><span class="pst-job-ic"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.5"/></svg></span><b>All PDF jobs</b><small>Search every job</small></button></div>' +
      '<section class="pst-recent" aria-labelledby="pst-recent-t" hidden><h2 id="pst-recent-t">Recent files on this device</h2><ul class="pst-recent-list"></ul></section>' +
      '<p class="pst-foot">' + ic('lock', 'ls-ic ls-ic-sm') + 'Works offline. Your bills, IDs, and photos never leave your device.</p></div>';
    var zone = host.querySelector('.pst-drop');
    host.querySelector('[data-pst="choose"]').onclick = function (e) { e.stopPropagation(); pick(); };
    zone.addEventListener('click', function (e) { if (e.target === zone || e.target.closest('.pst-drop-t, .pst-drop-ic')) pick(); });
    ['dragenter', 'dragover'].forEach(function (n) { zone.addEventListener(n, function (e) { e.preventDefault(); zone.classList.add('is-over'); }); });
    ['dragleave', 'drop'].forEach(function (n) { zone.addEventListener(n, function () { zone.classList.remove('is-over'); }); });
    zone.addEventListener('drop', function (e) { e.preventDefault(); e.stopPropagation(); var f = [].slice.call((e.dataTransfer && e.dataTransfer.files) || []); if (f.length) add(f); });
    [].forEach.call(host.querySelectorAll('[data-pst-job]'), function (b) {
      var j = JOBS6.filter(function (x) { return x[0] === b.getAttribute('data-pst-job'); })[0];
      b.onclick = function () { run(j[4], j[5], j[6]); };
    });
    host.querySelector('[data-pst="all"]').onclick = function () { allJobs(run); };
    function recent() {
      var list = typeof opts.recent === 'function' ? opts.recent() : opts.recent;
      var sec = host.querySelector('.pst-recent'), ul = sec.querySelector('ul');
      ul.innerHTML = '';
      (list || []).slice(0, 5).forEach(function (r) {
        var li = d.createElement('li');
        li.innerHTML = '<span class="pst-recent-n">' + esc(r.name) + '</span><small>' + (r.pages ? r.pages + (r.pages === 1 ? ' page' : ' pages') : '') + '</small><button type="button" class="btn btn-sm btn-ghost">Open</button>';
        li.querySelector('button').onclick = function () { if (r.open) r.open(); };
        ul.appendChild(li);
      });
      sec.hidden = !ul.children.length;
    }
    recent();
    return { destroy: function () { host.innerHTML = ''; closeAll(); }, refresh: recent };
  }
  /* "All PDF jobs": a searchable sheet, grouped as the PDF Studio's rail. Only jobs this copy can open are listed. */
  function allJobs(run) {
    var PSx = window.PS || {};
    var M = mods(), mod = { '@worksheets': 'worksheets', '@hra': 'hra' };
    var have = function (panel) { return !panel || panel === '@doc' || (mod[panel] ? !!(M && M.has && M.has(mod[panel])) : !!(PSx.panels && PSx.panels[panel]) || panel === 'edittext'); };
    var groups = PST_ALL.map(function (g) { return [g[0], g[1].filter(function (j) { return have(j[1]); })]; }).filter(function (g) { return g[1].length; });
    var g = show(CLOSE + '<header class="ls-head"><h2 id="ls-dlg-title">All PDF <em>jobs</em></h2></header>' +
      '<label class="pst-find"><input type="search" placeholder="Search jobs" aria-label="Search PDF jobs" autocomplete="off"></label>' +
      '<div class="pst-sheet">' + groups.map(function (gr) {
        return '<section class="pst-g" data-g="' + esc(gr[0]) + '"><h3>' + esc(gr[0]) + '</h3><div class="pst-g-list">' + gr[1].map(function (j, i) {
          return '<button type="button" class="pst-item" data-hay="' + esc((j[0] + ' ' + (j[3] || '')).toLowerCase()) + '" data-i="' + esc(gr[0] + ':' + i) + '">' + esc(j[0]) + '</button>';
        }).join('') + '</div></section>';
      }).join('') + '<p class="pst-none" hidden>No job matches. Try “sign”, “merge” or “compress”.</p></div>', '.pst-find input');
    g.setAttribute('data-job', 'all');
    var input = g.querySelector('.pst-find input');
    input.oninput = function () {
      var ws = input.value.toLowerCase().split(/\s+/).filter(Boolean), shown = 0;
      [].forEach.call(g.querySelectorAll('.pst-item'), function (b) { var ok = ws.every(function (w) { return b.getAttribute('data-hay').indexOf(w) >= 0; }); b.hidden = !ok; if (ok) shown++; });
      [].forEach.call(g.querySelectorAll('.pst-g'), function (s) { s.hidden = !s.querySelector('.pst-item:not([hidden])'); });
      g.querySelector('.pst-none').hidden = !!shown;
    };
    g.addEventListener('click', function (e) {
      var b = e.target.closest('.pst-item');
      if (!b) return;
      var key = b.getAttribute('data-i').split(':'), gr = groups.filter(function (x) { return x[0] === key[0]; })[0], j = gr && gr[1][+key[1]];
      if (!j) return;
      closeAll();
      run(j[1], j[2], j[1] ? null : j[2]);
    });
  }

  /* ---------- Entry points ---------- */
  function param() { try { return new URLSearchParams(location.search).get('start'); } catch (e) { return null; } }
  function dropParam() {
    try { var u = new URL(location.href); if (!u.searchParams.has('start')) return; u.searchParams.delete('start'); history.replaceState(history.state, '', u.pathname + u.search + u.hash); } catch (e) {}
  }
  function fromLink() {
    var id = param();
    if (id == null) return;
    dropParam();
    id = String(id).replace(/[^a-z-]/g, '').slice(0, 30);
    if (id && BY[id]) job(id); else chooser({ note: id ? 'That start page is not here. Pick what you are making.' : '' });
  }
  function whenReady(fn) {
    if (here() === 'design') {
      var c = window.LEStudio;
      if (c && c.S && c.scene) return setTimeout(fn, 0);
      var H = window.LEStudioPanels._hooks = window.LEStudioPanels._hooks || {};
      (H.ready = H.ready || []).push(function () { setTimeout(fn, 0); });
      return;
    }
    if (here() === 'pdf') {
      if (d.body.classList.contains('ps-ready')) return setTimeout(fn, 0);
      var n = 0, t = setInterval(function () { if (d.body.classList.contains('ps-ready') || ++n > 100) { clearInterval(t); fn(); } }, 50);
      return;
    }
    if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', fn); else setTimeout(fn, 0);
  }

  LE.start = {
    JOBS: JOBS, TILES: TILES, KEY: KEY,
    pdfHome: pdfHome, chooser: chooser, job: job, go: go, resolve: resolve, exists: exists, close: closeAll, jobUrl: jobUrl,
    seen: function () { return !!mem().seen; }, remember: remember, wire: wireTiles, here: here, _nav: null
  };
  /* The Design Studio's Start button (header) and first-run tiles: commands of this module. */
  var P = window.LEStudioPanels;
  if (P) {
    var C = P._cmds = P._cmds || {};
    C.startChooser = function () { chooser(); };
    C.startJob = function (c, arg) { job(arg); };
  }
  whenReady(fromLink);
})();
