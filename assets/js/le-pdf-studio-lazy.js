/* JustEdit PDF Studio: the loader map (docs/LOADING.md). Loaded after le-pdf-studio-office.js.
   The viewer core (open, view, pages, edit, sign, forms, tools, convert, export) loads first. Protect, Bulk, Office kit,
   Business documents, Scan and Read text load when their page, start-screen link or deep link is used, when a document
   needs them (Read text checks scanned pages after a PDF opens), or when the device is idle after the first interaction.
   The rail is seven jobs (le-pdf-studio.js, PS.IA); these panels are pages of Convert, Protect or Tools, opened from
   their hub rows, so nothing here adds a rail tab. */
(function (global) {
  'use strict';
  var LE = global.LE, PS = global.PS, d = document;
  var M = LE && LE.modules;
  if (!M || !PS || !PS.panels) return;
  var JS = '../assets/js/', CSS = '../assets/css/';
  var STROKE = '<svg class="i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">';
  var I = {
    chevron: '<path d="m9 6 6 6-6 6"/>',
    receipt: '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6M9 16h3"/>',
    kit: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M3 13h18"/>',
    scan: '<path d="M4 8V5.5A1.5 1.5 0 0 1 5.5 4H8M16 4h2.5A1.5 1.5 0 0 1 20 5.5V8M20 16v2.5a1.5 1.5 0 0 1-1.5 1.5H16M8 20H5.5A1.5 1.5 0 0 1 4 18.5V16"/><path d="M8 9h8M8 12h8M8 15h5"/>',
    camera: '<path d="M4 8.5A2.5 2.5 0 0 1 6.5 6h1.6l1.4-2h5l1.4 2h1.6A2.5 2.5 0 0 1 20 8.5v8a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 16.5z"/><circle cx="12" cy="12.5" r="3.5"/>',
    shield: '<path d="M12 3 5 6v5c0 4.5 3 8.2 7 10 4-1.8 7-5.5 7-10V6z"/><path d="m9 12 2 2 4-4"/>',
    share: '<path d="M12 3v12M7.5 7.5 12 3l4.5 4.5"/><path d="M5 12v6.5A2.5 2.5 0 0 0 7.5 21h9a2.5 2.5 0 0 0 2.5-2.5V12"/>',
    legal: '<path d="M12 3v18M7 21h10M5 7h14M12 5l-7 2M12 5l7 2"/><path d="M5 7l-3 7a3.5 3.5 0 0 0 6 0zM19 7l-3 7a3.5 3.5 0 0 0 6 0z"/>'
  };
  function ic(name) { return I[name] ? STROKE + I[name] + '</svg>' : (PS.icon ? PS.icon(name) : ''); }
  function $(s, r) { return (r || d).querySelector(s); }
  function node(tag, cls, html, attrs) { var n = d.createElement(tag); if (cls) n.className = cls; if (html != null) n.innerHTML = html; Object.keys(attrs || {}).forEach(function (k) { n.setAttribute(k, attrs[k]); }); return n; }
  /* The rail is fixed at seven (PS.IA). A module's own rail tab is removed by the studio; these stay as hub rows. */
  function railTab() { return null; }
  function q(name) { try { return new URLSearchParams(location.search).get(name); } catch (e) { return null; } }
  var deepPanel = q('panel');

  /* ---------- Placeholder panels: the frame and a skeleton at once; the real panel replaces them on arrival ---------- */
  function placeholder(mod, id, spec) {
    var real = PS.panels[id];
    if (real && !real.__leStub) return;
    PS.panels[id] = Object.assign({}, spec, {
      __leStub: mod,
      build: function (pane) {
        var go = function () {
          pane.innerHTML = '<div class="le-load-wait" role="status" aria-busy="true"><span class="skel skel-row"></span><span class="skel skel-cards"></span><p class="ps-note le-load-msg">Opening…</p></div>';
          var slow = setTimeout(function () { var p = $('.le-load-msg', pane); if (p) p.textContent = 'Downloading ' + spec.title + '…'; }, 800);
          M.need(mod).then(function () { clearTimeout(slow); rebuild(id); }, function () {
            clearTimeout(slow);
            pane.innerHTML = '';
            pane.appendChild(node('p', 'ps-note le-load-error', navigator.onLine === false ? 'You are offline and ' + spec.title + ' is not kept on this device yet. Connect and try again.' : spec.title + ' did not download. Check your connection and try again.', { role: 'alert' }));
            var b = node('button', 'btn btn-sm le-load-retry', 'Try again', { type: 'button' });
            b.addEventListener('click', go);
            pane.appendChild(b);
          });
        };
        go();
      }
    });
  }
  /* A pane built before its module arrived is built again (the open one at once, the others on their next open). */
  function rebuild(id) {
    var pane = $('.ps-pane[data-pane="' + id + '"]');
    if (pane) pane.parentNode.removeChild(pane);
    if (PS.S && PS.S.panel === id && PS.openPanel) PS.openPanel(id);
  }
  function retitle(id, title) { var P = PS.panels[id]; if (P && !P.__leStub) P.title = title; }
  function restub(id) {
    var b = $('#ps-rail [data-le-stub="' + id + '"]');
    var P = PS.panels[id];
    if (!b || !P || P.__leStub || typeof P.init !== 'function') return;
    b.parentNode.removeChild(b);
    P.init();
    var nb = $('#ps-rail [data-panel="' + id + '"]');
    if (nb && PS.S && PS.S.panel === id) { nb.setAttribute('aria-selected', 'true'); nb.classList.add('is-on'); }
  }

  /* Protect opens on four jobs (the module's own page); the fifth, "Password protect", is the Bulk page's protect job. */
  function hookProtect() {
    var P = PS.panels.security;
    if (!P || P.__pw) return;
    P.__pw = 1;
    var b = P.build;
    P.build = function (pane) { var r = b.apply(this, arguments); watchPw(pane); return r; };
    var cur = $('.ps-pane[data-pane="security"]');
    if (cur) watchPw(cur);
  }
  function watchPw(pane) {
    var add = function () {
      var list = $('.sec-cards', pane);
      if (!list || pane.getAttribute('data-view') !== 'home' || $('[data-pw-row]', list)) return;
      var b = node('button', 'sec-entry', '<span class="sec-entry-ic">' + ic('lock') + '</span><span class="sec-entry-t"><strong>Password protect</strong><small>Lock the file with a password, or remove one you know.</small></span>' + ic('chevron'), { type: 'button', 'data-pw-row': '', 'data-le-help': 'pdf.protect.password' });
      b.addEventListener('click', function () { M.need('bulk').then(function () { PS.openPanel('bulk'); if (PS.bulk && PS.bulk.open) PS.bulk.open('protect'); }, function () { if (PS.say) PS.say('That did not download. Check your connection and try again.', 5000); }); });
      list.appendChild(b);
    };
    add();
    if (global.MutationObserver) new MutationObserver(add).observe(pane, { childList: true });
  }

  /* ---------- Agent mode (le-pdf-agent.js): window.LEPdfAgent answers at once and loads the module on its first call ---------- */
  M.defer({ id: 'pdfagent', src: JS + 'le-pdf-agent.js', label: 'agent mode', when: function () { return /^(1|on|console)$/.test(q('agent') || ''); } });
  if (!global.LEPdfAgent) {
    var stub = { protocol: 1, __stub: true };
    ['help', 'begin', 'end', 'state', 'run', 'open', 'undo', 'export'].forEach(function (k) {
      stub[k] = function () { var a = arguments; return M.need('pdfagent').then(function () { if (global.LEPdfAgent === stub) throw new Error('Agent mode did not load.'); return global.LEPdfAgent[k].apply(null, a); }); };
    });
    stub.file = function () { throw new Error('Call LEPdfAgent.help() first (it loads agent mode), then file().'); };
    global.LEPdfAgent = stub;
  }

  /* ---------- The map ---------- */
  /* The file gate (names and safe readers for our own files): only the modules that read or write one bring it. */
  M.defer({ id: 'files', src: JS + 'le-files.js', label: 'file checks' });
  M.defer({ id: 'security', src: JS + 'le-pdf-security.js', css: CSS + 'pdf-security.css', label: 'Protect', idle: 1, features: ['pdf.security'],
    when: function () { return deepPanel === 'security'; }, after: function () { restub('security'); hookProtect(); rebuild('security'); } });
  M.defer({ id: 'bulk', src: JS + 'le-pdf-bulk.js', css: CSS + 'pdf-bulk.css', label: 'Bulk and mail-merge', idle: 3, features: ['pdf.bulk'],
    when: function () { return deepPanel === 'bulk'; }, after: function () { retitle('bulk', 'Bulk and mail-merge'); rebuild('bulk'); } });
  M.defer({ id: 'office', src: JS + 'le-pdf-office.js', css: CSS + 'pdf-office.css', deps: ['files'], label: 'Office tools', idle: 2, features: ['pdf.office'],
    when: function () { return deepPanel === 'office'; },
    /* It adds to Tools, Edit and Forms; workflows use the bulk and protect tools, which follow in the background. */
    after: function () { retitle('office', 'Office tools'); ['office', 'tools', 'edit', 'forms'].forEach(rebuild); M.warm('bulk').catch(function () {}); M.warm('security').catch(function () {}); } });
  M.defer({ id: 'docs', src: JS + 'le-pdf-docs.js', css: CSS + 'pdf-docs.css', deps: ['files'], label: 'Business documents', idle: 4, features: ['pdf.docs'],
    when: function () { return deepPanel === 'docs'; }, after: function () { retitle('docs', 'Business documents'); rebuild('docs'); } });
  /* PDF to Word, Excel and PowerPoint: Save & export, Add & convert, ?panel=export-office. Borderless tables come from Docs. */
  M.defer({ id: 'tooffice', src: JS + 'le-pdf-to-office.js', css: CSS + 'pdf-to-office.css', label: 'Word, Excel & PowerPoint', deps: ['docs'], features: ['pdf.tooffice'],
    when: function () { return deepPanel === 'export-office'; }, after: function () { rebuild('export-office'); } });
  M.defer({ id: 'ocr', src: JS + 'le-pdf-ocr.js', css: CSS + 'pdf-ocr.css', label: 'Make searchable', idle: 5, features: ['pdf.scan'],
    when: function () { return deepPanel === 'scan'; }, after: function () { retitle('scan', 'Make searchable'); rebuild('scan'); } });
  /* Text styles from page pixels and the background rebuild under text (le-ocr-style.js, no dependencies): no trigger of its
     own; Make text editable and the office export ask for it with M.need('ocrstyle'). Never warmed. */
  M.defer({ id: 'ocrstyle', src: JS + 'le-ocr-style.js', label: 'Text styles' });
  M.defer({ id: 'scan', src: JS + 'le-pdf-scan.js', css: CSS + 'pdf-scan.css', label: 'Scan with camera', deps: ['ocr'], idle: 6,
    when: function () { return deepPanel === 'scan'; }, after: function () { rebuild('scan'); } });

  /* Panel UX (le-panelux.js, shared with the Design Studio): fold motion, counts and memory; the "i" explainers. After the
     first paint: when idle after the load event, or at the first tap or key. Folds work natively until it arrives. */
  M.defer({ id: 'panelux', src: JS + 'le-panelux.js', css: CSS + 'le-panelux.css', label: 'help' });
  (function () {
    var asked = false;
    var go = function () { if (asked) return; asked = true; d.removeEventListener('pointerdown', go, true); d.removeEventListener('keydown', go, true); M.warm('panelux').catch(function () { asked = false; }); };
    var arm = function () {
      d.addEventListener('pointerdown', go, true);
      d.addEventListener('keydown', go, true);
      setTimeout(function () { if (global.requestIdleCallback) requestIdleCallback(go, { timeout: 2000 }); else go(); }, 1800);
    };
    if (d.readyState === 'complete') arm(); else global.addEventListener('load', arm);
  })();
  /* The side panel's resize handle (le-panel-resize.js, shared with the Design Studio): after the first paint. The saved
     width is applied by le-pdf-studio.js before the first panel draws. */
  M.defer({ id: 'panelresize', src: JS + 'le-panel-resize.js', label: 'panel width' });
  (function () {
    var go = function () { M.need('panelresize').catch(function () {}); };
    var arm = function () { setTimeout(function () { if (global.requestIdleCallback) requestIdleCallback(go, { timeout: 2500 }); else go(); }, 1200); };
    d.addEventListener('pointerdown', function first() { d.removeEventListener('pointerdown', first, true); go(); }, true);
    if (d.readyState === 'complete') arm(); else global.addEventListener('load', arm);
  })();

  /* Panels (title, icon, tone and sheet height are the modules' own). */
  placeholder('security', 'security', { title: 'Protect', icon: 'shield', tone: 'jade', snap: 'full',
    init: function () {
      var b = railTab('security', '<svg viewBox="0 0 24 24" aria-hidden="true">' + I.shield + '</svg><span>Protect</span>', null, 'convert');
      /* With no document, Protect asks for a PDF first (as the module does). */
      if (b) b.addEventListener('click', function (e) {
        if (PS.S.pages.length) return;
        e.preventDefault(); e.stopPropagation();
        PS.pickFiles('.pdf,application/pdf', false).then(function (files) { if (files.length) PS.addFiles(files, { panel: 'security' }); });
      }, true);
    } });
  placeholder('bulk', 'bulk', { title: 'Bulk and mail-merge', icon: 'lock', tone: 'jade', snap: 'half', noDoc: true,
    init: function () { railTab('bulk', ic('lock') + '<span>Bulk</span>', { title: 'Bulk & protect', 'aria-label': 'Bulk and protect' }, 'export'); } });
  placeholder('office', 'office', { title: 'Office tools', icon: 'checklist', tone: 'sapphire', snap: 'half', noDoc: true });
  placeholder('docs', 'docs', { title: 'Business documents', icon: 'file', tone: 'amber', snap: 'half', noDoc: true,
    init: function () { railTab('docs', ic('receipt') + '<span>Docs</span>', { title: 'Invoices and tables', 'aria-label': 'Business documents' }, 'export'); } });
  /* Documents (docs/DOCUMENTS.md): invoices, tax invoices, quotes, payslips and more for 14 countries; data, designs, panel. */
  M.defer({ id: 'documents-core', src: JS + 'le-docs-core.js', label: 'Documents data' });
  M.defer({ id: 'documents-render', src: JS + 'le-docs-render.js', deps: ['documents-core'], label: 'Document designs' });
  M.defer({ id: 'documents', src: JS + 'le-docs-studio.js', css: CSS + 'pdf-documents.css', deps: ['documents-render'], label: 'Business documents', idle: 7, features: ['pdf.documents'],
    when: function () { return deepPanel === 'documents'; }, after: function () { retitle('documents', 'Business documents'); rebuild('documents'); } });
  placeholder('documents', 'documents', { title: 'Business documents', icon: 'file', tone: 'amber', snap: 'full', noDoc: true,
    init: function () { railTab('documents', ic('file') + '<span>Documents</span>', { title: 'Invoices, tax invoices, quotes and more', 'aria-label': 'Documents' }, 'docs'); } });
  /* CV and résumé (docs/RESUME.md): 39 designs, step by step or on the page, ATS check, PDF and LaTeX. The LaTeX
     writer (le-resume-latex.js) is fetched by the studio module when that download is asked for. */
  M.defer({ id: 'resume-core', src: JS + 'le-resume-core.js', label: 'Résumé data' });
  M.defer({ id: 'resume-render', src: JS + 'le-resume-render.js', deps: ['resume-core'], label: 'Résumé designs' });
  M.defer({ id: 'resume', src: JS + 'le-resume-studio.js', css: CSS + 'pdf-resume.css', deps: ['resume-render'], label: 'CV and résumé', features: ['pdf.resume'],
    when: function () { return deepPanel === 'resume'; }, after: function () { retitle('resume', 'CV and résumé'); rebuild('resume'); } });
  placeholder('resume', 'resume', { title: 'CV and résumé', icon: 'file', tone: 'violet', snap: 'full', noDoc: true });
  PS.openResume = function (opts) {
    return M.need('resume').then(function () { PS.openPanel('resume'); if (opts && PS.resume) PS.resume.open(opts); },
      function () { if (PS.say) PS.say('That did not download. Check your connection and try again.', 5000); });
  };
  /* Documents cards in the right-hand inspector (Create): the panel, and the three most used types preselected. */
  M.defer({ id: 'documents-cards', src: JS + 'le-docs-cards.js', label: 'Documents cards' });
  global.addEventListener('le-load', function (e) { if (e.detail && e.detail.id === 'inspector' && e.detail.state === 'loaded') M.need('documents-cards').catch(function () {}); });
  /* HRA proof pack (le-wf-hra.js): rent receipts + proofs + cover + size limit, as a saved workflow. Start-screen link,
     an inspector card (Create), the deep link ?workflow=hra-proof-pack, and a saved workflow's "rent-receipts" step load it. */
  M.defer({ id: 'hra', src: JS + 'le-wf-hra.js', css: CSS + 'wf-kit.css', deps: ['documents-render', 'office'], label: 'HRA proof pack', features: ['pdf.documents'],
    when: function () { return q('workflow') === 'hra-proof-pack'; } });
  PS.openHra = function () { openHra(); };
  function openHra() { M.need('hra').then(function () { LE.hraPack.open(); }, function () { if (PS.say) PS.say('That did not download. Check your connection and try again.', 5000); }); }
  global.addEventListener('le-load', function (e) {
    if (!(e.detail && e.detail.id === 'inspector' && e.detail.state === 'loaded') || !PS.inspector) return;
    /* after the Documents cards, so Create keeps its order */
    var add = function () { PS.inspector.add({ id: 'hra-proof-pack', cat: 'create', title: 'HRA proof pack', desc: 'Rent receipts for the year, your proofs, one PDF under the HR portal’s limit.', icon: 'receipt', k: 'hra rent receipt house rent allowance landlord pan tax proof india form 12bb investment declaration', noDoc: true, run: openHra }); };
    M.need('documents-cards').then(add, add);
  });
  /* Business profile (docs/FORMAT-BRAND.md "Business profile"): one profile for Documents and the makers. LE.profile
     (data) loads with the Documents panel or any [data-le-profile-open] button; the editor and its styles when opened.
     The Documents panel gets a "Business profile" row, and the first time it opens with no profile, a one-time offer. */
  M.defer({ id: 'profile', src: JS + 'le-profile.js', deps: ['files'], label: 'business profile' });
  M.defer({ id: 'profile-ui', src: JS + 'le-profile-ui.js', css: CSS + 'le-profile.css', deps: ['profile'], label: 'business profile' });
  d.addEventListener('click', function (e) {
    var b = e.target && e.target.closest ? e.target.closest('[data-le-profile-open]') : null;
    if (!b) return;
    e.preventDefault();
    var pop = $('#ps-settings'); if (pop && pop.contains(b)) pop.hidden = true;
    M.need('profile').then(function () { return LE.profile.open({ where: 'pdf', focus: b.getAttribute('data-le-profile-open') || undefined }); }).catch(function () { if (PS.say) PS.say('That did not download. Check your connection and try again.', 5000); });
  });
  (function () {
    var offered = false;
    function docsPane() {
      if (d.body.getAttribute('data-panel') !== 'documents') return;
      docsRow();
      if (offered) return;
      offered = true;
      PROMPT();
    }
    function docsRow() {
      /* One prompt, not two: with no profile the first-run card asks; once there is one, a single row shows which it is. */
      var pane = $('.ps-pane[data-pane="documents"]');
      if (pane && !$('.bp-docs-row', pane)) {
        var row = node('div', 'bp-docs-row', '<span class="bp-docs-note">Your details, logo and tax numbers live in one <b>business profile</b>, shared with the makers.</span>');
        row.appendChild(node('button', 'btn btn-sm btn-ghost', 'Business profile', { type: 'button', 'data-le-profile-open': '', 'data-le-help': 'profile-open' }));
        pane.insertBefore(row, pane.firstChild);
        /* The profile switcher chip (LE.profile.mountSwitcher): which business this document is for. */
        M.need('profile').then(function () {
          if (!LE.profile.mountSwitcher || $('.bp-switch', row)) return;
          var sw = node('span', 'bp-docs-sw');
          row.insertBefore(sw, row.firstChild);
          LE.profile.mountSwitcher(sw, { where: 'pdf' });
          /* While the first-run card shows, the row hides (pdf-studio.css: one prompt, not two). With no profile yet the
             chip hides but the row's Business profile button stays, so Not now or Skip never leaves Documents without a way in. */
          var say = function () { sw.hidden = LE.profile.isEmpty(); };
          say(); LE.profile.onChange(say);
        }).catch(function () {});
      }
    }
    function PROMPT() {
      /* inline at the top of the Documents panel, never floating over the workbench's Save and Download buttons */
      Promise.all([M.need('profile'), M.need('documents').catch(function () {})]).then(function () {
        return new Promise(function (ok) { setTimeout(ok, 60); });
      }).then(function () {
        if (!LE.profile.shouldAsk('documents')) return;
        docsRow();
        var p = $('.ps-pane[data-pane="documents"]');
        return LE.profile.prompt({ where: 'documents', before: p && ($('.bp-docs-row', p) || p.firstChild) });
      }).catch(function () {});
    }
    new MutationObserver(docsPane).observe(d.body, { attributes: true, attributeFilter: ['data-panel'], childList: false });
  })();
  placeholder('tooffice', 'export-office', { title: 'Word, Excel & PowerPoint', icon: 'convert', tone: 'sapphire', snap: 'half' });
  placeholder('ocr', 'scan', { title: 'Make searchable', icon: 'search', tone: 'sapphire', snap: 'half', noDoc: true,
    init: function () { railTab('scan', ic('scan') + '<span>Scan</span>', { title: 'Scan and read text', 'aria-label': 'Scan and read text' }, 'export'); } });

  /* Sharing (le-share.js): Save & export → Share PDF / Share images, and Documents → Share. Loads on the first tap. */
  M.defer({ id: 'share', src: JS + 'le-share.js', css: CSS + 'le-share.css', label: 'sharing' });
  M.defer({ id: 'done', src: JS + 'le-done.js', label: 'sharing' });   /* the done card after a download (app.js IT.download loads it on the first one) */
  PS.shareFiles = function (items, opts) {
    return M.need('share').then(function () {
      return LE.share.send(items, Object.assign({ say: function (m) { if (PS.say) PS.say(m, 3600); }, download: function (b, n) { if (global.IT && IT.download) IT.download(b, n); } }, opts || {}));
    }, function () { if (PS.say) PS.say('Sharing did not download. Check your connection and try again.', 5000); });
  };
  (function () {
    var ex = PS.panels.export;
    if (!ex || typeof ex.build !== 'function') return;
    var b = ex.build;
    function shareBuilt(asImages, btnEl) {
      if (!PS.S.pages.length) { if (PS.say) PS.say('Open a PDF first'); return; }
      btnEl.disabled = true;
      M.need('share').catch(function () {});
      var pr = PS.progress ? PS.progress(asImages ? 'Making images to share' : 'Making the PDF to share', true) : null;
      var name = PS.outName(), baseN = name.replace(/\.pdf$/i, '');
      PS.buildPdf({ progress: pr }).then(function (bytes) {
        if (!asImages) return [{ blob: new Blob([bytes], { type: 'application/pdf' }), name: name }];
        return LE.pdf.toImages(bytes, { format: 'jpeg', scale: 2, quality: 0.88 }).then(function (imgs) {
          return imgs.map(function (im, i) { return { blob: im.blob, name: baseN + (imgs.length > 1 ? ' - page ' + (i + 1) : '') + '.jpg' }; });
        });
      }).then(function (items) {
        if (pr) pr.end();
        return PS.shareFiles(items, { title: baseN, zipName: baseN + ' - pages' });
      }).catch(function (e) { if (pr) pr.end(); if (!(e && e.cancelled) && PS.say) PS.say('Could not share: ' + ((e && e.message) || e), 4200); })
        .then(function () { btnEl.disabled = false; });
    }
    ex.build = function (pane) {
      var r = b.apply(this, arguments);
      var save = pane.querySelector('[data-act="save"]');
      if (save && !pane.querySelector('[data-act="share-pdf"]')) {
        var row = node('div', 'ps-row ps-share-row', null, { style: 'margin-top:8px;flex-wrap:wrap' });
        var s1 = node('button', 'btn btn-sm', ic('share') + '<span>Share PDF</span>', { type: 'button', 'data-act': 'share-pdf', 'data-le-help': 'share.pdf-studio' });
        var s2 = node('button', 'btn btn-sm btn-ghost', '<span>Share as images</span>', { type: 'button', 'data-act': 'share-images', 'data-le-help': 'share.pdf-images' });
        s1.addEventListener('click', function () { shareBuilt(false, s1); });
        s2.addEventListener('click', function () { shareBuilt(true, s2); });
        row.appendChild(s1); row.appendChild(s2);
        save.parentNode.insertBefore(row, save.nextSibling);
      }
      return r;
    };
  })();
  /* Form builder (roadmap 24, le-pdf-forms*.js): the Forms panel's Build tab, field suggestions, answers in and out,
     fillable worksheets. The engine, the panel and the worksheet designs load when the Forms panel or a card needs them. */
  M.defer({ id: 'forms-core', src: JS + 'le-pdf-forms.js', label: 'Form fields' });
  M.defer({ id: 'forms', src: JS + 'le-pdf-forms-studio.js', css: CSS + 'pdf-forms.css', deps: ['forms-core'], label: 'Form builder', idle: 9, features: ['pdf.forms'],
    when: function () { return deepPanel === 'forms'; } });
  M.defer({ id: 'worksheets', src: JS + 'le-pdf-worksheets.js', css: CSS + 'pdf-forms.css', deps: ['forms-core'], label: 'Worksheets' });
  (function () {
    var p = PS.panels.forms;
    if (p && typeof p.build === 'function') {
      var b0 = p.build;
      p.build = function () { var r = b0.apply(this, arguments); if (!M.loaded('forms')) M.need('forms').catch(function () {}); return r; };
    }
    /* A design drawn before a reload waits on its pages (ref.pfb): saving writes it, so the builder loads first. */
    if (!PS.beforeBuild) {
      var bb = PS.beforeBuild = function (opts) {
        if (!PS.S.pages.some(function (r) { return r.pfb; })) return Promise.resolve();
        return M.need('forms').then(function () { if (PS.beforeBuild !== bb) return PS.beforeBuild(opts); }, function () { if (PS.say) PS.say('The form builder did not download, so new form fields are not in this copy.', 5000); });
      };
      bb.__leStub = true;
    }
    var formsNeed = function (fn) { return function () { M.need('forms').then(function () { if (PS.S.panel !== 'forms') PS.openPanel('forms'); fn(); }, function () { if (PS.say) PS.say('That did not download. Check your connection and try again.', 5000); }); }; };
    var sheets = function () { M.need('worksheets').then(function () { PS.worksheets.open(); }, function () { if (PS.say) PS.say('That did not download. Check your connection and try again.', 5000); }); };
    PS.openWorksheets = sheets;
    global.addEventListener('le-load', function (e) {
      if (!e.detail || e.detail.id !== 'inspector' || e.detail.state !== 'loaded' || !PS.inspector) return;
      PS.inspector.add({ id: 'form-build', cat: 'forms', sec: 'Make a form', title: 'Build a fillable form', desc: 'Draw text boxes, ticks, choices and signature fields.', icon: 'forms', run: formsNeed(function () { PS.formBuilder.enter(); }), k: 'create fillable form fields acroform add text box checkbox radio dropdown list signature date tab order' });
      PS.inspector.add({ id: 'form-detect', cat: 'forms', sec: 'Make a form', title: 'Find fields for me', desc: 'Suggests fields from lines, boxes, cells and labels.', icon: 'search', run: formsNeed(function () { PS.formBuilder.detect('all'); }), k: 'detect auto suggest fields blanks underscores table cells' });
      PS.inspector.add({ id: 'form-worksheet', cat: 'forms', sec: 'Make a form', title: 'Fillable worksheet', desc: 'Quizzes, answer lines, maths, spelling and more.', icon: 'pages', run: sheets, noDoc: true, k: 'teacher worksheet quiz multiple choice school class students template permission slip' });
      PS.inspector.add({ id: 'form-bulk', cat: 'forms', sec: 'Answers', title: 'Fill many from a spreadsheet', desc: 'One filled PDF for each row of a CSV or sheet.', icon: 'copy', run: formsNeed(function () { PS.formBuilder.fillMany(); }), k: 'bulk csv excel mail merge batch fill rows' });
      PS.inspector.add({ id: 'form-data', cat: 'forms', sec: 'Answers', title: 'Import or export answers', desc: 'FDF, XFDF or CSV, to and from other apps.', icon: 'download', run: formsNeed(function () { PS.formBuilder.exit(true); }), k: 'fdf xfdf csv import export data answers values' });
    });
  })();

  /* Tools lists the Office kit first: it waits for it (a skeleton). Edit and Forms draw at once and gain their office
     rows when it arrives. */
  (function () {
    var t = PS.panels.tools;
    if (!t || typeof t.build !== 'function') return;
    var b = t.build;
    t.build = function (pane) {
      if (M.loaded('office')) return b.apply(this, arguments);
      var self = this, a = arguments;
      pane.innerHTML = '<div class="le-load-wait" role="status" aria-busy="true"><span class="skel skel-row"></span><span class="skel skel-cards"></span></div>';
      M.need('office').then(null, function () {
        /* The other tools still work: list them, and say plainly what is missing with one way to get it. */
        pane.innerHTML = ''; b.apply(self, a);
        var box = node('div', 'le-load-error', '', { role: 'alert' });
        box.appendChild(node('p', 'ps-note', navigator.onLine === false ? 'You are offline and the Office tools are not kept on this device yet. The tools below still work.' : 'The Office tools did not download. Check your connection and try again. The tools below still work.'));
        var r = node('button', 'btn btn-sm le-load-retry', 'Try again', { type: 'button' });
        r.addEventListener('click', function () { t.build.apply(self, a); });
        box.appendChild(r);
        pane.insertBefore(box, pane.firstChild);
      });
    };
  })();

  ['edit', 'forms'].forEach(function (id) {
    var p = PS.panels[id];
    if (!p || typeof p.build !== 'function') return;
    var b = p.build;
    p.build = function () { var r = b.apply(this, arguments); if (!M.loaded('office')) M.need('office').catch(function () {}); return r; };
  });

  /* Start-screen links (the same markup as the modules'; they keep these). */
  function starts() {
    var s = $('.ps-empty .ps-starts');
    if (!s) return;
    var btn = function (cls, html, mod, fn, attrs) {
      var b = node('button', cls, html, Object.assign({ type: 'button' }, attrs || {}));
      b.addEventListener('click', function () { M.need(mod).then(fn, function () { if (PS.say) PS.say('That did not download. Check your connection and try again.', 5000); }); });
      return b;
    };
    if (!$('.pb-entry')) s.parentNode.insertBefore(btn('pb-entry', ic('lock') + '<span><strong>Bulk jobs</strong> · protect, mail-merge, split, watermark, compress</span>' + ic('chevron'), 'bulk', function () { PS.openPanel('bulk'); }, { 'data-act-bulk': 'open' }), s.nextSibling);
    var after = $('.pb-entry') || s;
    if (!$('.po-entry')) after.parentNode.insertBefore(btn('po-entry', ic('kit') + '<span><strong>Office tools</strong> · fill from my details, compare, packs, stamps, workflows, fingerprints</span>' + ic('chevron'), 'office', function () { PS.openPanel('office'); }, { 'data-act-office': 'open' }), after.nextSibling);
    if (!$('.plg-entry')) after.parentNode.insertBefore(btn('pd-entry plg-entry', ic('legal') + '<span><strong>Legal pack</strong> · Bates numbers, exhibit bundles, redaction log, PDF/A check</span>' + ic('chevron'), 'legal', function () { PS.openPanel('bates'); }, { 'data-act-legal': 'open', 'data-le-help': 'pdf.cat.legal' }), after.nextSibling);
    if (!$('.pdm-entry')) after.parentNode.insertBefore(btn('pd-entry pdm-entry', ic('file') + '<span><strong>Business documents</strong> · tax invoices, quotes, payslips and more, for your country</span>' + ic('chevron'), 'documents', function () { PS.openPanel('documents'); }, { 'data-act-documents': 'open' }), after.nextSibling);
    if (!$('.hra-entry')) { var pdm = $('.pdm-entry') || after; pdm.parentNode.insertBefore(btn('pd-entry hra-entry', ic('receipt') + '<span><strong>HRA proof pack</strong> · 12 rent receipts and your proofs in one PDF, under the HR portal’s limit</span>' + ic('chevron'), 'hra', function () { LE.hraPack.open(); }, { 'data-act-hra': 'open', 'data-le-help': 'wf.hra' }), pdm.nextSibling); }
    if (!$('.rsm-entry')) { var hra = $('.hra-entry') || $('.pdm-entry') || after; hra.parentNode.insertBefore(btn('pd-entry rsm-entry', ic('file') + '<span><strong>CV and résumé</strong> · 39 designs, built for tracking systems, as PDF or LaTeX</span>' + ic('chevron'), 'resume', function () { PS.openPanel('resume'); }, { 'data-act-resume': 'open' }), hra.nextSibling); }
    if (!$('.pfm-entry')) after.parentNode.insertBefore(btn('pd-entry pfm-entry', ic('forms') + '<span><strong>Fillable form or worksheet</strong> · open a PDF to add fields, or start from a worksheet</span>' + ic('chevron'), 'worksheets', function () { PS.worksheets.open(); }, { 'data-act-forms': 'worksheets', 'data-le-help': 'pdf.forms.start' }), after.nextSibling);
    if (!s.querySelector('[data-psn-open]')) {
      var img = s.querySelector('[data-intent="images"]');
      s.insertBefore(btn('ps-start psn-start', '<span class="ic ic-sapphire">' + ic('camera') + '</span><strong>Scan with camera</strong><small>Paper to a clean PDF</small>', 'scan', function () { PS.scan.open(); }, { 'data-psn-open': 'start' }), img ? img.nextSibling : null);
    }
  }
  /* Saved workflows opened from the system (le-pwa.js) ask PS.office.open() straight away. */
  if (!PS.office) PS.office = { __leStub: true, open: function (id) { return M.need('office').then(function () { return PS.office.open(id); }); } };

  /* Read text: after a PDF opens, when the device is idle, it checks for scanned pages (its offer to read them). */
  function watchDocs() {
    var stack = d.getElementById('pv-stack');
    if (!stack || !global.MutationObserver) return;
    var mo = new MutationObserver(function () {
      if (!stack.children.length || M.loaded('ocr')) return;
      mo.disconnect();
      var go = function () { M.need('ocr').catch(function () {}); };
      if (global.requestIdleCallback) requestIdleCallback(go, { timeout: 3000 }); else setTimeout(go, 1500);
    });
    mo.observe(stack, { childList: true });
  }
  /* The tool directory (the old right-hand inspector, now with no rail of its own): search, favourites and the cards other modules add. It arrives with the first document. */
  M.defer({ id: 'inspector', src: JS + 'le-pdf-inspector.js', css: CSS + 'pdf-inspector.css', label: 'Tool directory', idle: 1,
    when: function () { return q('inspector') != null; } });
  function watchInspector() {
    var stack = d.getElementById('pv-stack');
    if (!stack || !global.MutationObserver) return;
    var mo = new MutationObserver(function () { if (!stack.children.length) return; mo.disconnect(); M.need('inspector').catch(function () {}); });
    mo.observe(stack, { childList: true });
  }
  /* Find in the document and the settings popover (le-pdf-studio-find.js): at the first Find (button, Ctrl+F) or
     settings tap; warmed when idle. Until then these stand-ins load it and pass the call on. */
  M.defer({ id: 'find', src: JS + 'le-pdf-studio-find.js', label: 'Find', idle: 8 });
  ['openFind', 'openSettings'].forEach(function (name) {
    if (PS[name]) return;
    var stub = PS[name] = function () {
      var a = arguments;
      M.need('find').then(function () { if (PS[name] !== stub) PS[name].apply(PS, a); }, function () { if (PS.say) PS.say('That did not download. Check your connection and try again.', 5000); });
    };
  });
  if (!PS.closeFind) PS.closeFind = function () { return false; };
  /* Legal pack (docs/research/ICP-AND-ROADMAP-2026-11.md item 18): Bates numbering job, exhibits, redaction log, PDF/A
     check and compare, as panels reachable by ?panel=<id> and cards in the inspector's Legal category. The small hooks
     file (the redaction log recorder and the cards) comes with the inspector or with Protect, before any redaction. */
  var LEGAL = { bates: ['Bates numbering', 'hash'], exhibits: ['Exhibits', 'stamp'], redactlog: ['Redaction log', 'redact'], pdfa: ['PDF/A check', 'checklist'], compare: ['Compare versions', 'compare'] };
  M.defer({ id: 'legal-hooks', src: JS + 'le-pdf-legal-hooks.js', label: 'Legal hooks' });
  M.defer({ id: 'legal-core', src: JS + 'le-pdf-legal.js', label: 'Legal engine' });
  M.defer({ id: 'legal', src: JS + 'le-pdf-legal-studio.js', css: CSS + 'pdf-legal.css', deps: ['legal-core', 'legal-hooks'], label: 'Legal pack', idle: 9, features: ['pdf.legal'],
    when: function () { return Object.prototype.hasOwnProperty.call(LEGAL, deepPanel || ''); }, after: function () { Object.keys(LEGAL).forEach(rebuild); } });
  global.addEventListener('le-load', function (e) { var x = e.detail || {}; if (x.state === 'loaded' && (x.id === 'inspector' || x.id === 'security')) M.need('legal-hooks').catch(function () {}); });
  Object.keys(LEGAL).forEach(function (id) { placeholder('legal', id, { title: LEGAL[id][0], icon: LEGAL[id][1], tone: 'sapphire', snap: 'full', noDoc: true }); });
  /* Private by design (le-trust.js): the header badge at once, the module after the first paint (opening its panel then
     requests nothing). "What are you making?" (le-start.js): ?start=<job>, and a link on the start screen. */
  M.defer({ id: 'trustbrief', src: JS + 'le-trust-brief.js', label: 'privacy' });
  M.defer({ id: 'trust', src: JS + 'le-trust.js', css: CSS + 'le-trust.css', label: 'privacy', deps: ['trustbrief'] });
  M.defer({ id: 'start', src: JS + 'le-start.js', css: CSS + 'le-start.css', label: 'start screens', when: function () { return q('start') != null; } });
  (function () {
    var asked = false;
    var go = function () { if (asked) return; asked = true; d.removeEventListener('pointerdown', go, true); d.removeEventListener('keydown', go, true); M.need('trust').catch(function () { asked = false; }); };
    var arm = function () {
      d.addEventListener('pointerdown', go, true);
      d.addEventListener('keydown', go, true);
      setTimeout(function () { if (global.requestIdleCallback) requestIdleCallback(go, { timeout: 2000 }); else go(); }, 1800);
    };
    if (d.readyState === 'complete') arm(); else global.addEventListener('load', arm);
  })();
  function trustBits() {
    var acts = $('.ps-top-acts');
    if (acts && !$('.lt-badge', acts)) {
      var b = node('button', 'lt-badge ps-trust', ic('shield') + '<span class="lt-badge-t">Private by design</span><span class="lt-badge-s" aria-hidden="true">Private</span><i class="lt-badge-dot" aria-hidden="true"></i>',
        { type: 'button', 'data-le-help': 'trust.badge', 'data-le-help-at': 'none', 'aria-haspopup': 'dialog', 'aria-label': 'Private by design: see what this page has sent', title: 'Private by design' });
      b.addEventListener('click', function () { M.need('trust').then(function () { LE.trust.open(); }, function () { if (PS.say) PS.say('That did not download. Check your connection and try again.', 5000); }); });
      acts.insertBefore(b, acts.firstChild);
    }
    var foot = $('#ps-empty .ps-empty-foot');
    if (foot && !$('.ps-start-ask')) {
      var a = node('button', 'ps-start-ask', 'Not sure where to start? <strong>What are you making?</strong>', { type: 'button', 'data-le-help': 'start.button', 'data-le-help-at': 'none' });
      a.addEventListener('click', function () { M.need('start').then(function () { LE.start.chooser(); }); });
      foot.parentNode.insertBefore(a, foot);
    }
  }
  /* Edit text (le-pdf-edittext.js): change the words already in a PDF, find and replace, add text. Loaded by the "Edit text"
     quick tool, its inspector card or ?panel=edittext; warmed when idle. */
  M.defer({ id: 'edittext', src: JS + 'le-pdf-edittext.js', css: CSS + 'pdf-edittext.css', label: 'Edit text', idle: 9, features: ['pdf.edittext'],
    when: function () { return deepPanel === 'edittext'; }, after: function () { rebuild('edittext'); M.need('editable').catch(function () {}); } });
  placeholder('edittext', 'edittext', { title: 'Edit text', icon: 'text', tone: 'violet', snap: 'half' });
  /* Make text editable (le-pdf-editable.js): the Edit text section, its page reader and the scan edits. It follows Edit text
     (small: the text reader, text styles and the office reader it uses load only when a page is read). */
  M.defer({ id: 'editable', src: JS + 'le-pdf-editable.js', css: CSS + 'pdf-editable.css', label: 'Make text editable', deps: ['edittext'], features: ['pdf.edittext'],
    when: function () { return deepPanel === 'edittext' && q('job') === 'editable'; } });
  /* "Edit this text" (Scan & read text) and other callers: Edit text on one page, read and made editable */
  if (!PS.editable) PS.editable = { __leStub: true, makePage: function (uid) {
    M.needAll(['edittext', 'editable']).then(function () { if (PS.editable && !PS.editable.__leStub) PS.editable.makePage(uid); }, function () { if (PS.say) PS.say('That did not download. Check your connection and try again.', 5000); });
  } };
  function editText(how) {
    M.need('edittext').then(function () { if (PS.editText && !PS.editText.__leStub) PS.editText[how](how === 'start'); }, function () { if (PS.say) PS.say('That did not download. Check your connection and try again.', 5000); });
  }
  if (!PS.editText) PS.editText = { __leStub: true, start: function () { editText('start'); }, toggle: function () { editText('toggle'); }, isOn: function () { return false; } };
  (function () {
    var rc = PS.renderCtx;
    if (typeof rc !== 'function') return;
    PS.renderCtx = function () {
      var r = rc.apply(this, arguments);
      var box = PS.E && PS.E.ctx, row = box && !box.classList.contains('is-sel') ? $('.ps-ctx-row', box) : null;
      if (row && !$('[data-pet-chip]', row)) {
        var on = PS.S.tool === 'edittext';
        var b = node('button', 'ps-chip' + (on ? ' is-on' : ''), STROKE + '<path d="M4 7V5h11v2M9.5 5v14M7.5 19h4"/><path d="M18 8v11M16 8h4M16 19h4"/></svg><span>Edit text</span>',
          { type: 'button', 'aria-pressed': String(on), title: 'Edit text: change the words already in the PDF', 'data-pet-chip': '', 'data-le-help': 'edittext-mode' });
        b.addEventListener('click', function () { PS.editText.toggle(); });
        var chips = row.querySelectorAll('.ps-chip');
        row.insertBefore(b, chips[2] || null);
      }
      return r;
    };
  })();
  global.addEventListener('le-load', function (e) {
    if (!e.detail || e.detail.id !== 'inspector' || e.detail.state !== 'loaded' || !PS.inspector || !PS.inspector.add) return;
    PS.inspector.add({ id: 'edit-text', cat: 'annotate', sec: 'Tools', title: 'Edit text', desc: 'Change the words already in the PDF.', icon: 'text', k: 'edit existing text typo replace change words find fix correct', run: function () { PS.editText.start(); } });
  });
  /* The quick-tools bar scrolls sideways when it is wider than the stage. Its row (.ps-ctx-row, built again on every
     selection) is what scrolls: a fade shows there is more on that side, and a More button at the end slides it on. */
  function ctxFade() {
    var c = $('#ps-ctx');
    if (!c) return;
    var next = d.createElement('button');
    next.type = 'button';
    next.className = 'ps-ctx-next';
    next.setAttribute('aria-label', 'More tools');
    next.title = 'More tools';
    next.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg><span>More</span>';
    next.addEventListener('click', function () {
      var row = c.querySelector('.ps-ctx-row');
      if (!row) return;
      var by = Math.max(120, row.clientWidth * 0.7);
      try { row.scrollBy({ left: by, behavior: 'smooth' }); } catch (e) { row.scrollLeft += by; }
    });
    var busy = false;
    var upd = function () {
      if (busy) return;
      busy = true;
      var row = c.querySelector('.ps-ctx-row');
      var max = row ? row.scrollWidth - row.clientWidth : 0;
      var right = max > 2 && row.scrollLeft < max - 2;
      c.classList.toggle('is-fade-r', right);
      c.classList.toggle('is-fade-l', !!row && row.scrollLeft > 2);
      if (next.parentNode !== c) c.appendChild(next);
      next.hidden = !right;
      busy = false;
    };
    /* scroll does not bubble; listening in the capture phase hears the row's. */
    c.addEventListener('scroll', upd, { passive: true, capture: true });
    if (global.ResizeObserver) new ResizeObserver(upd).observe(c);
    if (global.MutationObserver) new MutationObserver(function () { setTimeout(upd, 0); }).observe(c, { childList: true });
    upd();
  }
  function boot() { starts(); watchDocs(); watchInspector(); trustBits(); ctxFade(); }
  if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', function () { setTimeout(boot, 0); }); else setTimeout(boot, 0);
  /* Warm-up starts once the studio is interactive (after the load event). */
  if (d.readyState === 'complete') M.interactive(); else global.addEventListener('load', function () { M.interactive(); });
})(window);
